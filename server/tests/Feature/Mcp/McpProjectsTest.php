<?php

namespace Tests\Feature\Mcp;

use App\Enums\AgencyRole;
use App\Enums\DeliverableStatus;
use App\Mcp\McpContext;
use App\Mcp\Servers\MossoServer;
use App\Mcp\Tools\CloneProject;
use App\Mcp\Tools\GetProject;
use App\Mcp\Tools\ListProjects;
use App\Mcp\Tools\SaveDeliverable;
use App\Mcp\Tools\SaveProject;
use App\Mcp\Tools\SaveTask;
use App\Models\Agency;
use App\Models\Deliverable;
use App\Models\Project;
use App\Models\Task;
use App\Models\Template;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** An agent runs projects through the MCP server: from a brief to "in review", never past it. */
class McpProjectsTest extends TestCase
{
    use CreatesUsers, RefreshDatabase;

    private Agency $agency;

    private Workspace $aurora;

    protected function setUp(): void
    {
        parent::setUp();
        $this->agency = $this->agency(['name' => 'Northwind Studio']);
        $this->aurora = $this->workspaceIn($this->agency, ['name' => 'Aurora Coffee']);
    }

    private function agent(User $user, ?Agency $agency = null)
    {
        $token = $user->createToken('agent', McpContext::abilitiesFor($agency ?? $this->agency))->accessToken;

        return MossoServer::actingAs($user->withAccessToken($token));
    }

    private function assigned(): User
    {
        $member = $this->memberOf($this->agency, AgencyRole::Member, ['name' => 'Mia Member']);
        $this->aurora->users()->attach($member);

        return $member;
    }

    public function test_an_agent_turns_a_brief_into_a_project_with_its_deliverables(): void
    {
        $member = $this->assigned();
        $agent = $this->agent($member);

        $agent->tool(ListProjects::class, ['workspace' => 'aurora-coffee'])->assertOk()
            ->assertStructuredContentPath('projects', [])
            ->assertStructuredContentPath('people', [['id' => $member->id, 'name' => 'Mia Member']]);

        $agent->tool(SaveProject::class, [
            'workspace' => 'aurora-coffee',
            'name' => 'Welcome series',
            'code' => '2610-02',
            'brief' => "Three emails for new subscribers.\nCopy due 1 October.",
            'stage_dates' => ['copy' => '2026-10-01', 'design' => '2026-10-14'],
            'deliverables' => [
                ['name' => 'Email 1', 'kind' => 'email', 'due_on' => '2026-10-27', 'description' => 'The roastery story.'],
                ['name' => 'Survey', 'kind' => 'form', 'due_on' => '2026-11-05', 'owner_id' => $member->id],
                ['name' => 'Launch call', 'tasks' => [['title' => 'Book the call']]],
            ],
        ])->assertOk()
            ->assertStructuredContentPath('code', '2610-02')
            ->assertStructuredContentPath('progress', ['deliverables' => 3, 'deliverables_done' => 0, 'tasks' => 7, 'tasks_done' => 0])
            ->assertStructuredContentPath('deliverables.*.name', ['Email 1', 'Survey', 'Launch call'])
            // The email's checklist, each task with the date of its stage.
            ->assertStructuredContentPath('deliverables.0.tasks.*.title', ['Write the copy', 'Design the email', 'Build the email', 'QA and internal review'])
            ->assertStructuredContentPath('deliverables.0.tasks.*.due_on', ['2026-10-01', '2026-10-14', null, null])
            ->assertStructuredContentPath('deliverables.1.owner.name', 'Mia Member')
            // Its own tasks: no checklist on top.
            ->assertStructuredContentPath('deliverables.2.tasks.*.title', ['Book the call'])
            ->assertStructuredContentPath('url', fn (string $url) => str_ends_with($url, '/a/northwind-studio/w/aurora-coffee/projects/'.Project::sole()->id));

        $this->assertSame("Three emails for new subscribers.\nCopy due 1 October.", Project::sole()->brief);

        // Updating sends only what changes; deliverables are not read again.
        $agent->tool(SaveProject::class, ['workspace' => 'aurora-coffee', 'project' => Project::sole()->id, 'status' => 'on_hold', 'deliverables' => [['name' => 'Ignored']]])
            ->assertOk()->assertStructuredContentPath('status', 'on_hold')->assertStructuredContentPath('name', 'Welcome series');
        $this->assertSame(3, Deliverable::count());

        $agent->tool(SaveProject::class, ['workspace' => 'aurora-coffee'])->assertHasErrors();
        $agent->tool(SaveProject::class, ['workspace' => 'aurora-coffee', 'name' => 'X', 'owner_id' => $this->memberOf($this->agency)->id])->assertHasErrors();
        $this->assertSame(1, Project::count());
    }

    public function test_an_agent_works_a_deliverable_up_to_review_and_a_person_signs_it_off(): void
    {
        $owner = $this->ownerOf($this->agency);
        $agent = $this->agent($owner); // even an owner's agent does not sign off
        $project = Project::factory()->for($this->aurora)->create();
        $template = Template::factory()->for($this->aurora)->create(['name' => 'Welcome']);
        $args = ['workspace' => 'aurora-coffee', 'project' => $project->id];

        $agent->tool(SaveDeliverable::class, [...$args, 'name' => 'Welcome email', 'kind' => 'email', 'template_id' => $template->id, 'status' => 'in_progress'])->assertOk()
            ->assertStructuredContentPath('deliverable.status', 'in_progress')
            ->assertStructuredContentPath('deliverable.template', ['id' => $template->id, 'name' => 'Welcome'])
            ->assertStructuredContentPath('progress.tasks', 4);
        $deliverable = Deliverable::sole();

        $agent->tool(SaveTask::class, [...$args, 'title' => 'Check the links', 'deliverable_id' => $deliverable->id])->assertOk()
            ->assertStructuredContentPath('task.done', false);
        // A column by name, as the board moves it; then `done`, the older field.
        $first = Task::orderBy('id')->first();
        $agent->tool(SaveTask::class, [...$args, 'id' => $first->id, 'status' => 'in_progress'])->assertOk()
            ->assertStructuredContentPath('task.status', 'in_progress')->assertStructuredContentPath('task.done', false);
        // What it waits on: flagged as blocked, and never a loop.
        $last = Task::orderByDesc('id')->first();
        $agent->tool(SaveTask::class, [...$args, 'id' => $last->id, 'waits_on' => [$first->id]])->assertOk()
            ->assertStructuredContentPath('task.waits_on', [$first->id])->assertStructuredContentPath('task.blocked', true);
        $agent->tool(SaveTask::class, [...$args, 'id' => $first->id, 'waits_on' => [$last->id]])->assertHasErrors()->assertSee('already waits on this task');
        foreach (Task::all() as $task) {
            $agent->tool(SaveTask::class, [...$args, 'id' => $task->id, 'done' => true])->assertOk()->assertStructuredContentPath('task.done_by.id', $owner->id);
        }

        // Every task done, and the deliverable has not moved: it says so.
        $agent->tool(GetProject::class, $args)->assertOk()
            ->assertStructuredContentPath('progress', ['deliverables' => 1, 'deliverables_done' => 0, 'tasks' => 5, 'tasks_done' => 5])
            ->assertStructuredContentPath('deliverables.0.flags', ['ready_for_review']);

        $agent->tool(SaveDeliverable::class, [...$args, 'id' => $deliverable->id, 'status' => 'in_review'])->assertOk()
            ->assertStructuredContentPath('deliverable.flags', []);
        foreach (['approved', 'delivered'] as $status) {
            $agent->tool(SaveDeliverable::class, [...$args, 'id' => $deliverable->id, 'status' => $status])->assertHasErrors()->assertSee('A person signs a deliverable off');
        }
        $this->assertSame(DeliverableStatus::InReview, $deliverable->fresh()->status);

        // Signed off by a person: the agent cannot take that back either, but still edits the rest.
        $deliverable->forceFill(['status' => 'approved', 'approved_by' => $owner->id, 'approved_at' => now()])->save();
        $agent->tool(SaveDeliverable::class, [...$args, 'id' => $deliverable->id, 'status' => 'in_progress'])->assertHasErrors()->assertSee('signed off');
        $agent->tool(SaveDeliverable::class, [...$args, 'id' => $deliverable->id, 'name' => 'Welcome email v2', 'status' => 'approved'])->assertOk()
            ->assertStructuredContentPath('progress.deliverables_done', 1);
        $this->assertSame(DeliverableStatus::Approved, $deliverable->fresh()->status);
        $this->assertSame($owner->id, $deliverable->fresh()->approved_by);
    }

    public function test_clone_starts_the_next_one_with_dates_moved(): void
    {
        $project = Project::factory()->for($this->aurora)->create(['name' => 'October news', 'due_on' => '2026-10-20', 'brief' => 'October']);
        $deliverable = Deliverable::factory()->for($project)->create(['name' => 'Newsletter', 'status' => 'delivered', 'due_on' => '2026-10-20']);
        Task::factory()->for($project)->done()->create(['deliverable_id' => $deliverable->id, 'title' => 'Build', 'due_on' => '2026-10-15']);

        $this->agent($this->assigned())->tool(CloneProject::class, ['workspace' => 'aurora-coffee', 'project' => $project->id, 'name' => 'November news', 'shift_days' => 31])->assertOk()
            ->assertStructuredContentPath('name', 'November news')
            ->assertStructuredContentPath('brief', null)
            ->assertStructuredContentPath('due_on', '2026-11-20')
            ->assertStructuredContentPath('deliverables.0.status', 'planned')
            ->assertStructuredContentPath('deliverables.0.due_on', '2026-11-20')
            ->assertStructuredContentPath('deliverables.0.tasks.0.due_on', '2026-11-15')
            ->assertStructuredContentPath('progress', ['deliverables' => 1, 'deliverables_done' => 0, 'tasks' => 1, 'tasks_done' => 0]);
    }

    public function test_projects_stay_inside_the_workspace_and_a_lapsed_agency_is_read_only(): void
    {
        $lumen = $this->workspaceIn($this->agency, ['name' => 'Lumen Bank']);
        $secret = Project::factory()->for($lumen)->create(['name' => 'Secret']);
        $hidden = Deliverable::factory()->for($secret)->create(['name' => 'Hidden']);
        $mine = Project::factory()->for($this->aurora)->create(['name' => 'Mine']);
        $foreign = Template::factory()->for($lumen)->create();

        $agent = $this->agent($this->assigned());
        // A workspace the member is not in, and its ids through the one they are in.
        $agent->tool(ListProjects::class, ['workspace' => 'lumen-bank'])->assertHasErrors()->assertDontSee('Secret');
        $agent->tool(SaveProject::class, ['workspace' => 'lumen-bank', 'name' => 'X'])->assertHasErrors();
        foreach ([GetProject::class, CloneProject::class, SaveDeliverable::class, SaveTask::class] as $tool) {
            $agent->tool($tool, ['workspace' => 'aurora-coffee', 'project' => $secret->id, 'name' => 'X', 'title' => 'X'])->assertHasErrors()->assertDontSee('Secret');
        }
        $agent->tool(SaveDeliverable::class, ['workspace' => 'aurora-coffee', 'project' => $mine->id, 'id' => $hidden->id, 'name' => 'Taken'])->assertHasErrors();
        $agent->tool(SaveTask::class, ['workspace' => 'aurora-coffee', 'project' => $mine->id, 'title' => 'X', 'deliverable_id' => $hidden->id])->assertHasErrors();
        $agent->tool(SaveDeliverable::class, ['workspace' => 'aurora-coffee', 'project' => $mine->id, 'name' => 'X', 'template_id' => $foreign->id])->assertHasErrors();
        $this->assertSame('Hidden', $hidden->fresh()->name);
        $this->assertSame([2, 1, 0], [Project::count(), Deliverable::count(), Task::count()]);

        $this->agency->forceFill(['trial_ends_at' => now()->subDay()])->save();
        $agent->tool(ListProjects::class, ['workspace' => 'aurora-coffee'])->assertOk()->assertSee('Mine');
        $agent->tool(SaveProject::class, ['workspace' => 'aurora-coffee', 'name' => 'X'])->assertHasErrors();
        $agent->tool(SaveTask::class, ['workspace' => 'aurora-coffee', 'project' => $mine->id, 'title' => 'X'])->assertHasErrors();
        $this->assertSame(2, Project::count());
    }
}

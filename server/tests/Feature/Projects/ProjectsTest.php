<?php

namespace Tests\Feature\Projects;

use App\Models\Deliverable;
use App\Models\Project;
use App\Models\Task;
use App\Models\Template;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

class ProjectsTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const BASE = '/api/agencies/northwind-studio/workspaces/aurora-coffee';

    private function workspace(): Workspace
    {
        return $this->workspaceIn($this->agency(['name' => 'Northwind Studio']), ['name' => 'Aurora Coffee']);
    }

    public function test_a_project_is_created_with_its_deliverables_their_checklists_and_the_stage_dates(): void
    {
        $workspace = $this->workspace();
        $member = $this->memberOf($workspace->agency, attributes: ['name' => 'Mira']);
        $workspace->users()->attach($member);
        Sanctum::actingAs($member);

        $response = $this->postJson(self::BASE.'/projects', [
            'name' => 'Winter launch',
            'code' => 'AC-104',
            'brief' => 'Three emails and a page for the winter blend.',
            'due_on' => '2027-01-20',
            'owner_id' => $member->id,
            'stage_dates' => ['copy' => '2027-01-05', 'design' => '2027-01-08', 'build' => '2027-01-12'],
            'deliverables' => [
                // No `tasks`, no `checklist`: the kind's checklist, dated from the stages.
                ['name' => 'Launch email', 'kind' => 'email', 'owner_id' => $member->id],
                // Checklist switched off: no tasks.
                ['name' => 'Landing page', 'kind' => 'landing_page', 'checklist' => false],
                // Its own tasks instead of the checklist; a staged task without a date takes the stage's.
                ['name' => 'Sign-up form', 'kind' => 'form', 'tasks' => [
                    ['title' => 'Wire the ESP list', 'stage' => 'build', 'assignee_id' => $member->id],
                    ['title' => 'Agree the fields', 'stage' => 'copy', 'due_on' => '2027-01-02'],
                ]],
                // Both, when asked for.
                ['name' => 'Banner', 'kind' => 'graphic', 'checklist' => true, 'tasks' => [['title' => 'Export at 2x']]],
            ],
        ])->assertCreated();

        $this->assertExactKeys(
            ['id', 'name', 'code', 'brief', 'status', 'due_on', 'stage_dates', 'owner', 'workspace', 'progress', 'deliverables', 'tasks', 'created_at', 'updated_at'],
            $response,
        );
        $this->assertExactKeys(
            ['id', 'name', 'kind', 'description', 'status', 'due_on', 'owner', 'template', 'approved_by', 'approved_at', 'flags', 'tasks'],
            $response, 'deliverables.0',
        );
        $this->assertExactKeys(
            ['id', 'deliverable_id', 'title', 'status', 'stage', 'due_on', 'assignee', 'done', 'done_at', 'done_by', 'waits_on', 'blocked', 'due_before_blocker'],
            $response, 'deliverables.0.tasks.0',
        );

        $response
            ->assertJsonPath('status', 'active')
            ->assertJsonPath('stage_dates', ['copy' => '2027-01-05', 'design' => '2027-01-08', 'build' => '2027-01-12', 'review' => null])
            ->assertJsonPath('owner', ['id' => $member->id, 'name' => 'Mira'])
            ->assertJsonPath('workspace', ['slug' => 'aurora-coffee', 'name' => 'Aurora Coffee'])
            ->assertJsonPath('deliverables.*.name', ['Launch email', 'Landing page', 'Sign-up form', 'Banner'])
            ->assertJsonPath('deliverables.*.status', ['planned', 'planned', 'planned', 'planned'])
            ->assertJsonPath('deliverables.0.tasks.*.title', ['Write the copy', 'Design the email', 'Build the email', 'QA and internal review'])
            ->assertJsonPath('deliverables.0.tasks.*.due_on', ['2027-01-05', '2027-01-08', '2027-01-12', null])
            ->assertJsonPath('deliverables.1.tasks', [])
            ->assertJsonPath('deliverables.1.flags', ['no_tasks'])
            ->assertJsonPath('deliverables.2.tasks.*.title', ['Wire the ESP list', 'Agree the fields'])
            ->assertJsonPath('deliverables.2.tasks.*.due_on', ['2027-01-12', '2027-01-02'])
            ->assertJsonPath('deliverables.2.tasks.0.assignee.id', $member->id)
            ->assertJsonPath('deliverables.3.tasks.*.title', ['Design the graphic', 'Internal review', 'Export at 2x'])
            ->assertJsonPath('tasks', [])
            ->assertJsonPath('progress', ['deliverables' => 4, 'deliverables_done' => 0, 'tasks' => 9, 'tasks_done' => 0]);

        $this->assertSame(9, Task::where('project_id', $response->json('id'))->count());
    }

    public function test_a_project_is_shown_updated_and_deleted_with_everything_in_it(): void
    {
        $workspace = $this->workspace();
        $project = Project::factory()->for($workspace)->create(['name' => 'Spring', 'stage_dates' => ['copy' => '2027-03-01', 'design' => '2027-03-05']]);
        $deliverable = Deliverable::factory()->for($project)->create();
        $task = Task::factory()->for($project)->create(['deliverable_id' => $deliverable->id]);
        $loose = Task::factory()->for($project)->create(['title' => 'Kickoff call']);
        Sanctum::actingAs($this->adminOf($workspace->agency));
        $url = self::BASE."/projects/{$project->id}";

        $this->getJson($url)->assertOk()
            ->assertJsonPath('name', 'Spring')
            ->assertJsonPath('deliverables.0.tasks.*.id', [$task->id])
            ->assertJsonPath('tasks.*.title', ['Kickoff call']); // the project's own tasks only

        // stage_dates replaces the whole set; empty dates are dropped.
        $this->patchJson($url, ['name' => 'Spring sale', 'status' => 'on_hold', 'stage_dates' => ['review' => '2027-03-20', 'copy' => null]])
            ->assertOk()
            ->assertJsonPath('name', 'Spring sale')
            ->assertJsonPath('status', 'on_hold')
            ->assertJsonPath('stage_dates', ['copy' => null, 'design' => null, 'build' => null, 'review' => '2027-03-20']);
        $this->patchJson($url, ['brief' => 'Twenty per cent off.', 'stage_dates' => null])
            ->assertOk()->assertJsonPath('brief', 'Twenty per cent off.')->assertJsonPath('name', 'Spring sale')
            ->assertJsonPath('stage_dates.review', null);

        $this->deleteJson($url)->assertNoContent();
        $this->getJson($url)->assertNotFound();
        $this->assertModelMissing($deliverable);
        $this->assertModelMissing($task);
        $this->assertModelMissing($loose);
    }

    public function test_the_list_is_soonest_due_first_with_undated_last_and_filters_by_status(): void
    {
        $workspace = $this->workspace();
        $undated = Project::factory()->for($workspace)->create(['name' => 'Someday']);
        Project::factory()->for($workspace)->create(['name' => 'Later', 'due_on' => '2027-06-01']);
        $soon = Project::factory()->for($workspace)->create(['name' => 'Soon', 'due_on' => '2027-02-01', 'brief' => 'Secret brief']);
        Project::factory()->for($workspace)->create(['name' => 'Done', 'due_on' => '2027-01-01', 'status' => 'completed']);
        Project::factory()->create(['name' => 'Elsewhere']);
        $approved = Deliverable::factory()->for($soon)->create(['status' => 'approved']);
        Task::factory()->for($soon)->done()->create(['deliverable_id' => $approved->id]);
        Sanctum::actingAs($this->ownerOf($workspace->agency));

        $list = $this->getJson(self::BASE.'/projects')->assertOk()
            ->assertJsonPath('*.name', ['Done', 'Soon', 'Later', 'Someday']);
        $this->assertExactKeys(['id', 'name', 'code', 'status', 'due_on', 'owner', 'workspace', 'progress', 'deliverables', 'updated_at'], $list, '1');
        $this->assertExactKeys(['id', 'name', 'kind', 'status', 'due_on', 'flags'], $list, '1.deliverables.0');
        $list->assertJsonPath('1.progress', ['deliverables' => 1, 'deliverables_done' => 1, 'tasks' => 1, 'tasks_done' => 1])
            ->assertJsonPath('1.deliverables.0.flags', [])
            ->assertJsonPath('3.id', $undated->id);

        $this->getJson(self::BASE.'/projects?status=completed')->assertOk()->assertJsonPath('*.name', ['Done']);
        $this->getJson(self::BASE.'/projects?status=active')->assertOk()->assertJsonPath('*.name', ['Soon', 'Later', 'Someday']);
    }

    public function test_the_agency_list_holds_only_the_workspaces_you_can_open(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);
        $aurora = $this->workspaceIn($agency, ['name' => 'Aurora Coffee']);
        $lumen = $this->workspaceIn($agency, ['name' => 'Lumen Bank']);
        Project::factory()->for($aurora)->create(['name' => 'Aurora undated']);
        Project::factory()->for($aurora)->create(['name' => 'Aurora soon', 'due_on' => '2027-01-10']);
        Project::factory()->for($lumen)->create(['name' => 'Lumen', 'due_on' => '2027-02-10', 'status' => 'on_hold']);
        Project::factory()->create(['name' => 'Another agency', 'due_on' => '2027-01-01']);
        $member = $this->memberOf($agency);
        $aurora->users()->attach($member);

        Sanctum::actingAs($this->adminOf($agency));
        $this->getJson('/api/agencies/northwind-studio/projects')->assertOk()
            ->assertJsonPath('*.name', ['Aurora soon', 'Lumen', 'Aurora undated'])
            ->assertJsonPath('1.workspace', ['slug' => 'lumen-bank', 'name' => 'Lumen Bank']);
        $this->getJson('/api/agencies/northwind-studio/projects?status=on_hold')->assertOk()->assertJsonPath('*.name', ['Lumen']);

        Sanctum::actingAs($member);
        $this->getJson('/api/agencies/northwind-studio/projects')->assertOk()->assertJsonPath('*.name', ['Aurora soon', 'Aurora undated']);
        $this->getJson('/api/agencies/northwind-studio/projects?status=on_hold')->assertOk()->assertExactJson([]);

        Sanctum::actingAs($this->ownerOf($this->agency()));
        $this->getJson('/api/agencies/northwind-studio/projects')->assertNotFound();
    }

    public function test_finishing_every_task_never_signs_a_deliverable_off(): void
    {
        $workspace = $this->workspace();
        $project = Project::factory()->for($workspace)->create();
        $made = Deliverable::factory()->for($project)->create(['status' => 'in_progress']);
        $delivered = Deliverable::factory()->for($project)->create(['status' => 'delivered']);
        Deliverable::factory()->for($project)->create(['status' => 'in_review']);
        Task::factory()->for($project)->count(2)->done()->create(['deliverable_id' => $made->id]);
        Sanctum::actingAs($this->adminOf($workspace->agency));

        $this->getJson(self::BASE."/projects/{$project->id}")->assertOk()
            ->assertJsonPath('progress', ['deliverables' => 3, 'deliverables_done' => 1, 'tasks' => 2, 'tasks_done' => 2])
            ->assertJsonPath('deliverables.0.status', 'in_progress')
            ->assertJsonPath('deliverables.0.flags', ['ready_for_review'])
            ->assertJsonPath('deliverables.1.id', $delivered->id);
    }

    public function test_a_clone_keeps_the_shape_and_people_and_moves_every_date(): void
    {
        $workspace = $this->workspace();
        $admin = $this->adminOf($workspace->agency);
        $template = Template::factory()->for($workspace)->create();
        $source = Project::factory()->for($workspace)->create([
            'name' => 'December offer', 'brief' => 'Last year', 'status' => 'completed', 'owner_id' => $admin->id,
            'due_on' => '2026-12-20', 'stage_dates' => ['copy' => '2026-12-01', 'review' => '2026-12-15'],
        ]);
        $email = Deliverable::factory()->for($source)->create([
            'name' => 'Offer email', 'status' => 'delivered', 'due_on' => '2026-12-18', 'owner_id' => $admin->id,
            'template_id' => $template->id, 'approved_by' => $admin->id, 'approved_at' => now(),
        ]);
        Task::factory()->for($source)->done(by: $admin->id)->create(['deliverable_id' => $email->id, 'title' => 'Write it', 'stage' => 'copy', 'due_on' => '2026-12-01', 'assignee_id' => $admin->id]);
        Task::factory()->for($source)->create(['title' => 'Kickoff', 'due_on' => '2026-11-28']);
        Sanctum::actingAs($admin);

        $copy = $this->postJson(self::BASE."/projects/{$source->id}/clone", ['name' => 'December offer 2027', 'code' => 'AC-200', 'shift_days' => 365])
            ->assertCreated()
            ->assertJsonPath('name', 'December offer 2027')
            ->assertJsonPath('code', 'AC-200')
            ->assertJsonPath('brief', null)
            ->assertJsonPath('status', 'active')
            ->assertJsonPath('owner.id', $admin->id)
            ->assertJsonPath('due_on', '2027-12-20')
            ->assertJsonPath('stage_dates', ['copy' => '2027-12-01', 'design' => null, 'build' => null, 'review' => '2027-12-15'])
            ->assertJsonPath('deliverables.0.name', 'Offer email')
            ->assertJsonPath('deliverables.0.status', 'planned')
            ->assertJsonPath('deliverables.0.due_on', '2027-12-18')
            ->assertJsonPath('deliverables.0.owner.id', $admin->id)
            ->assertJsonPath('deliverables.0.template', null)
            ->assertJsonPath('deliverables.0.approved_by', null)
            ->assertJsonPath('deliverables.0.approved_at', null)
            ->assertJsonPath('deliverables.0.tasks.0.title', 'Write it')
            ->assertJsonPath('deliverables.0.tasks.0.stage', 'copy')
            ->assertJsonPath('deliverables.0.tasks.0.due_on', '2027-12-01')
            ->assertJsonPath('deliverables.0.tasks.0.assignee.id', $admin->id)
            ->assertJsonPath('deliverables.0.tasks.0.done', false)
            ->assertJsonPath('deliverables.0.tasks.0.done_by', null)
            ->assertJsonPath('tasks.*.title', ['Kickoff'])
            ->assertJsonPath('tasks.0.due_on', '2027-11-28')
            ->assertJsonPath('progress', ['deliverables' => 1, 'deliverables_done' => 0, 'tasks' => 2, 'tasks_done' => 0]);

        $this->assertNotSame($source->id, $copy->json('id'));
        // The source is untouched.
        $this->assertSame('delivered', $email->fresh()->status->value);
        $this->assertSame(1, Task::where('project_id', $source->id)->whereNotNull('done_at')->count());

        // Without shift_days the dates stay.
        $this->postJson(self::BASE."/projects/{$source->id}/clone", ['name' => 'Same dates'])
            ->assertCreated()->assertJsonPath('due_on', '2026-12-20')->assertJsonPath('code', null);
    }

    public function test_people_are_everyone_who_can_open_the_workspace(): void
    {
        $workspace = $this->workspace();
        $agency = $workspace->agency;
        $owner = $this->ownerOf($agency, ['name' => 'Ada']);
        $admin = $this->adminOf($agency, ['name' => 'Bea']);
        $assigned = $this->memberOf($agency, attributes: ['name' => 'Cy']);
        $workspace->users()->attach($assigned);
        $this->memberOf($agency, attributes: ['name' => 'Dee']); // not assigned
        $this->ownerOf($this->agency(), ['name' => 'Eve']);     // another agency

        Sanctum::actingAs($assigned);
        $people = $this->getJson(self::BASE.'/people')->assertOk()
            ->assertJsonPath('*.name', ['Ada', 'Bea', 'Cy'])
            ->assertJsonPath('*.id', [$owner->id, $admin->id, $assigned->id]);
        $this->assertExactKeys(['id', 'name'], $people, '0');
    }

    public function test_validation(): void
    {
        $workspace = $this->workspace();
        $agency = $workspace->agency;
        $owner = $this->ownerOf($agency);
        $unassigned = $this->memberOf($agency);
        $outsider = $this->ownerOf($this->agency());
        $project = Project::factory()->for($workspace)->create();
        Sanctum::actingAs($owner);
        $url = self::BASE.'/projects';

        $this->postJson($url, [])->assertJsonValidationErrors('name');
        $this->postJson($url, ['name' => str_repeat('a', 161)])->assertJsonValidationErrors('name');
        // People must be able to open the workspace.
        $this->postJson($url, ['name' => 'X', 'owner_id' => $unassigned->id])->assertJsonValidationErrors('owner_id');
        $this->postJson($url, ['name' => 'X', 'owner_id' => $outsider->id])->assertJsonValidationErrors('owner_id');
        $this->postJson($url, ['name' => 'X', 'due_on' => '20/01/2027'])->assertJsonValidationErrors('due_on');
        $this->postJson($url, ['name' => 'X', 'stage_dates' => ['launch' => '2027-01-01']])->assertJsonValidationErrors('stage_dates');
        $this->postJson($url, ['name' => 'X', 'stage_dates' => ['copy' => 'soon']])->assertJsonValidationErrors('stage_dates.copy');
        $this->postJson($url, ['name' => 'X', 'deliverables' => [['kind' => 'email']]])->assertJsonValidationErrors('deliverables.0.name');
        $this->postJson($url, ['name' => 'X', 'deliverables' => [['name' => 'A', 'kind' => 'video']]])->assertJsonValidationErrors('deliverables.0.kind');
        $this->postJson($url, ['name' => 'X', 'deliverables' => [['name' => 'A', 'owner_id' => $outsider->id]]])->assertJsonValidationErrors('deliverables.0.owner_id');
        $this->postJson($url, ['name' => 'X', 'deliverables' => [['name' => 'A', 'tasks' => [['stage' => 'copy']]]]])->assertJsonValidationErrors('deliverables.0.tasks.0.title');
        $this->postJson($url, ['name' => 'X', 'deliverables' => [['name' => 'A', 'tasks' => [['title' => 'T', 'stage' => 'launch', 'assignee_id' => $unassigned->id]]]]])
            ->assertJsonValidationErrors(['deliverables.0.tasks.0.stage', 'deliverables.0.tasks.0.assignee_id']);
        $this->postJson($url, ['name' => 'X', 'deliverables' => array_fill(0, 51, ['name' => 'A'])])->assertJsonValidationErrors('deliverables');
        $this->assertSame(1, Project::count());

        $this->patchJson("$url/{$project->id}", ['name' => ''])->assertJsonValidationErrors('name');
        $this->patchJson("$url/{$project->id}", ['status' => 'archived'])->assertJsonValidationErrors('status');

        $this->postJson("$url/{$project->id}/clone", [])->assertJsonValidationErrors('name');
        $this->postJson("$url/{$project->id}/clone", ['name' => 'X', 'shift_days' => 4000])->assertJsonValidationErrors('shift_days');
        $this->postJson("$url/{$project->id}/clone", ['name' => 'X', 'shift_days' => 'a week'])->assertJsonValidationErrors('shift_days');
        $this->assertSame(1, Project::count());
    }
}

<?php

namespace Tests\Feature\Projects;

use App\Models\Deliverable;
use App\Models\Project;
use App\Models\Task;
use App\Models\Template;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

class DeliverablesTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private Workspace $workspace;

    private Project $project;

    private string $base;

    protected function setUp(): void
    {
        parent::setUp();
        $this->workspace = $this->workspaceIn($this->agency(['name' => 'Northwind Studio']), ['name' => 'Aurora Coffee']);
        $this->project = Project::factory()->for($this->workspace)->create(['stage_dates' => ['build' => '2027-01-12']]);
        $this->base = "/api/agencies/northwind-studio/workspaces/aurora-coffee/projects/{$this->project->id}/deliverables";
    }

    private function assignedMember()
    {
        $member = $this->memberOf($this->workspace->agency);
        $this->workspace->users()->attach($member);

        return $member;
    }

    public function test_a_deliverable_is_added_planned_with_its_checklist_and_deleted_with_its_tasks(): void
    {
        $member = $this->assignedMember();
        $template = Template::factory()->for($this->workspace)->create(['name' => 'Welcome']);
        Sanctum::actingAs($member);

        $form = $this->postJson($this->base, [
            'name' => 'Sign-up form', 'kind' => 'form', 'description' => 'Name and email', 'due_on' => '2027-01-15',
            'owner_id' => $member->id, 'status' => 'approved', // a new deliverable always starts planned
        ])->assertCreated();
        $this->assertExactKeys(
            ['id', 'name', 'kind', 'description', 'status', 'due_on', 'owner', 'template', 'approved_by', 'approved_at', 'flags', 'tasks'],
            $form,
        );
        $form->assertJsonPath('status', 'planned')
            ->assertJsonPath('approved_by', null)
            ->assertJsonPath('owner.id', $member->id)
            ->assertJsonPath('tasks.*.title', ['Build the form', 'Test a submission'])
            ->assertJsonPath('tasks.*.due_on', ['2027-01-12', null])
            ->assertJsonPath('flags', []);

        $email = $this->postJson($this->base, ['name' => 'Welcome email', 'kind' => 'email', 'checklist' => false, 'template_id' => $template->id])
            ->assertCreated()
            ->assertJsonPath('tasks', [])
            ->assertJsonPath('flags', ['no_tasks'])
            ->assertJsonPath('template', ['id' => $template->id, 'name' => 'Welcome']);

        // Added in order, after the ones already there.
        $this->assertSame([$form->json('id'), $email->json('id')], $this->project->deliverables()->pluck('id')->all());

        $this->deleteJson("{$this->base}/{$form->json('id')}")->assertNoContent();
        $this->assertNull(Deliverable::find($form->json('id')));
        $this->assertSame(0, Task::where('project_id', $this->project->id)->count());
    }

    public function test_a_member_moves_a_deliverable_as_far_as_review_and_a_manager_signs_it_off(): void
    {
        $member = $this->assignedMember();
        $admin = $this->adminOf($this->workspace->agency, ['name' => 'Bea']);
        $deliverable = Deliverable::factory()->for($this->project)->create(['name' => 'Launch email']);
        $url = "{$this->base}/{$deliverable->id}";

        Sanctum::actingAs($member);
        $this->patchJson($url, ['status' => 'in_progress'])->assertOk()->assertJsonPath('status', 'in_progress');
        $this->patchJson($url, ['status' => 'in_review'])->assertOk()->assertJsonPath('status', 'in_review');
        $this->patchJson($url, ['status' => 'planned'])->assertOk()->assertJsonPath('status', 'planned');
        $this->patchJson($url, ['status' => 'in_review', 'name' => 'Launch email v2'])->assertOk()->assertJsonPath('name', 'Launch email v2');

        foreach (['approved', 'delivered'] as $status) {
            $this->patchJson($url, ['status' => $status])->assertForbidden()
                ->assertJsonPath('message', 'Only owners and admins of this agency sign a deliverable off. Put it in review for them.');
        }
        $this->assertSame('in_review', $deliverable->fresh()->status->value);

        Sanctum::actingAs($admin);
        $this->patchJson($url, ['status' => 'approved'])->assertOk()
            ->assertJsonPath('status', 'approved')
            ->assertJsonPath('approved_by', ['id' => $admin->id, 'name' => 'Bea'])
            ->assertJsonPath('approved_at', fn ($at) => $at !== null);

        // A member cannot take a sign-off back, but can still edit the rest.
        Sanctum::actingAs($member);
        $this->patchJson($url, ['status' => 'in_review'])->assertForbidden();
        $this->patchJson($url, ['status' => 'approved', 'description' => 'Final'])->assertOk()
            ->assertJsonPath('description', 'Final')->assertJsonPath('approved_by.id', $admin->id);

        $owner = $this->ownerOf($this->workspace->agency);
        Sanctum::actingAs($owner);
        // Approved to delivered keeps the first sign-off's stamp.
        $this->patchJson($url, ['status' => 'delivered'])->assertOk()->assertJsonPath('status', 'delivered')->assertJsonPath('approved_by.id', $admin->id);
        $this->patchJson($url, ['status' => 'in_progress'])->assertOk()
            ->assertJsonPath('status', 'in_progress')->assertJsonPath('approved_by', null)->assertJsonPath('approved_at', null);

        $this->assertSame(
            ['deliverable approved', 'deliverable delivered', 'deliverable in progress'],
            Activity::where('subject_type', $this->project->getMorphClass())->where('subject_id', $this->project->id)->whereLike('description', 'deliverable %')->orderBy('id')->pluck('description')->all(),
        );
    }

    public function test_flags_say_where_the_tasks_and_the_status_disagree(): void
    {
        $p = $this->project;
        $ready = Deliverable::factory()->for($p)->create(['status' => 'in_progress']);
        Task::factory()->for($p)->create(['deliverable_id' => $ready->id, 'done_at' => now()]);
        $inReview = Deliverable::factory()->for($p)->create(['status' => 'in_review']);
        Task::factory()->for($p)->create(['deliverable_id' => $inReview->id, 'done_at' => now()]);
        $approvedOpen = Deliverable::factory()->for($p)->create(['status' => 'approved', 'due_on' => now()->subWeek()]);
        Task::factory()->for($p)->create(['deliverable_id' => $approvedOpen->id]);
        $late = Deliverable::factory()->for($p)->create(['due_on' => now()->subDay()]);
        $dueToday = Deliverable::factory()->for($p)->create(['due_on' => now()]);
        Task::factory()->for($p)->create(['deliverable_id' => $dueToday->id]);
        Sanctum::actingAs($this->adminOf($this->workspace->agency));

        $expected = [
            [$ready->id, ['ready_for_review']],
            [$inReview->id, []],                   // already up for review
            [$approvedOpen->id, ['open_tasks']],   // signed off: never overdue
            [$late->id, ['no_tasks', 'overdue']],
            [$dueToday->id, []],
        ];
        $show = $this->getJson("/api/agencies/northwind-studio/workspaces/aurora-coffee/projects/{$p->id}")->assertOk();
        $list = $this->getJson('/api/agencies/northwind-studio/workspaces/aurora-coffee/projects')->assertOk();
        foreach ($expected as $i => [$id, $flags]) {
            $show->assertJsonPath("deliverables.$i.id", $id)->assertJsonPath("deliverables.$i.flags", $flags);
            $list->assertJsonPath("0.deliverables.$i.id", $id)->assertJsonPath("0.deliverables.$i.flags", $flags);
        }
    }

    public function test_validation(): void
    {
        $deliverable = Deliverable::factory()->for($this->project)->create();
        $foreignTemplate = Template::factory()->create();
        $unassigned = $this->memberOf($this->workspace->agency);
        Sanctum::actingAs($this->ownerOf($this->workspace->agency));
        $url = "{$this->base}/{$deliverable->id}";

        $this->postJson($this->base, [])->assertJsonValidationErrors('name');
        $this->postJson($this->base, ['name' => 'X', 'kind' => 'video', 'checklist' => 'maybe'])->assertJsonValidationErrors(['kind', 'checklist']);
        $this->postJson($this->base, ['name' => 'X', 'template_id' => $foreignTemplate->id])->assertJsonValidationErrors('template_id');
        $this->postJson($this->base, ['name' => 'X', 'owner_id' => $unassigned->id])->assertJsonValidationErrors('owner_id');
        $this->assertSame(1, Deliverable::count());

        $this->patchJson($url, ['name' => ''])->assertJsonValidationErrors('name');
        $this->patchJson($url, ['status' => 'shipped'])->assertJsonValidationErrors('status');
        $this->patchJson($url, ['due_on' => 'tomorrow'])->assertJsonValidationErrors('due_on');
        $this->patchJson($url, ['template_id' => $foreignTemplate->id])->assertJsonValidationErrors('template_id');
        $this->assertNull($deliverable->fresh()->template_id);
    }
}

<?php

namespace Tests\Feature\Projects;

use App\Models\Deliverable;
use App\Models\Project;
use App\Models\Task;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

class TasksTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private Workspace $workspace;

    private Project $project;

    private string $base;

    protected function setUp(): void
    {
        parent::setUp();
        $this->workspace = $this->workspaceIn($this->agency(['name' => 'Northwind Studio']), ['name' => 'Aurora Coffee']);
        $this->project = Project::factory()->for($this->workspace)->create();
        $this->base = "/api/agencies/northwind-studio/workspaces/aurora-coffee/projects/{$this->project->id}/tasks";
    }

    public function test_a_new_task_takes_the_date_of_its_stage_unless_it_has_its_own(): void
    {
        $this->project->update(['stage_dates' => ['copy' => '2027-02-01']]);
        Sanctum::actingAs($this->ownerOf($this->workspace->agency));

        $this->postJson($this->base, ['title' => 'Rewrite the intro', 'stage' => 'copy'])->assertCreated()->assertJsonPath('due_on', '2027-02-01');
        $this->postJson($this->base, ['title' => 'Proofread', 'stage' => 'copy', 'due_on' => '2027-02-03'])->assertCreated()->assertJsonPath('due_on', '2027-02-03');
        $this->postJson($this->base, ['title' => 'Design', 'stage' => 'design'])->assertCreated()->assertJsonPath('due_on', null);
    }

    public function test_a_member_adds_ticks_reopens_and_deletes_tasks(): void
    {
        $member = $this->memberOf($this->workspace->agency, attributes: ['name' => 'Cy']);
        $this->workspace->users()->attach($member);
        $deliverable = Deliverable::factory()->for($this->project)->create(['status' => 'in_progress']);
        Sanctum::actingAs($member);

        // A task of the project alone.
        $kickoff = $this->postJson($this->base, ['title' => 'Kickoff call', 'due_on' => '2027-01-04'])->assertCreated();
        $this->assertExactKeys(['id', 'deliverable_id', 'title', 'status', 'stage', 'due_on', 'assignee', 'done', 'done_at', 'done_by', 'waits_on', 'blocked', 'due_before_blocker'], $kickoff);
        $kickoff->assertJsonPath('deliverable_id', null)->assertJsonPath('done', false)->assertJsonPath('done_by', null);

        // A deliverable's task, done on creation.
        $build = $this->postJson($this->base, [
            'title' => 'Build the email', 'deliverable_id' => $deliverable->id, 'stage' => 'build', 'assignee_id' => $member->id, 'done' => true,
        ])->assertCreated()
            ->assertJsonPath('deliverable_id', $deliverable->id)
            ->assertJsonPath('stage', 'build')
            ->assertJsonPath('assignee', ['id' => $member->id, 'name' => 'Cy'])
            ->assertJsonPath('done', true)
            ->assertJsonPath('done_by', ['id' => $member->id, 'name' => 'Cy'])
            ->assertJsonPath('done_at', fn ($at) => $at !== null);

        // Finishing a deliverable's last task does not approve it.
        $this->assertSame('in_progress', $deliverable->fresh()->status->value);
        $this->getJson("/api/agencies/northwind-studio/workspaces/aurora-coffee/projects/{$this->project->id}")
            ->assertJsonPath('deliverables.0.status', 'in_progress')
            ->assertJsonPath('deliverables.0.flags', ['ready_for_review'])
            ->assertJsonPath('tasks.*.title', ['Kickoff call'])
            ->assertJsonPath('progress', ['deliverables' => 1, 'deliverables_done' => 0, 'tasks' => 2, 'tasks_done' => 1]);

        $url = "{$this->base}/{$build->json('id')}";
        $this->patchJson($url, ['done' => false])->assertOk()
            ->assertJsonPath('done', false)->assertJsonPath('done_at', null)->assertJsonPath('done_by', null);
        $this->patchJson($url, ['title' => 'Build and test', 'deliverable_id' => null, 'stage' => null])->assertOk()
            ->assertJsonPath('title', 'Build and test')->assertJsonPath('deliverable_id', null)->assertJsonPath('stage', null)
            ->assertJsonPath('done', false);

        // Ticking twice keeps the first tick's who and when.
        $admin = $this->adminOf($this->workspace->agency);
        $this->patchJson("{$this->base}/{$kickoff->json('id')}", ['done' => true])->assertOk();
        Sanctum::actingAs($admin);
        $this->patchJson("{$this->base}/{$kickoff->json('id')}", ['done' => true])->assertOk()->assertJsonPath('done_by.id', $member->id);

        $this->deleteJson($url)->assertNoContent();
        $this->assertNull(Task::find($build->json('id')));
        $this->assertModelExists($deliverable);
    }

    public function test_a_task_moves_between_columns(): void
    {
        $member = $this->memberOf($this->workspace->agency, attributes: ['name' => 'Cy']);
        $this->workspace->users()->attach($member);
        Sanctum::actingAs($member);

        $task = $this->postJson($this->base, ['title' => 'Write the intro'])->assertCreated()->assertJsonPath('status', 'todo');
        $url = "{$this->base}/{$task->json('id')}";

        $this->patchJson($url, ['status' => 'in_progress'])->assertOk()
            ->assertJsonPath('status', 'in_progress')->assertJsonPath('done', false)->assertJsonPath('done_at', null);
        // Reopening something that is not done leaves it where it is.
        $this->patchJson($url, ['done' => false])->assertOk()->assertJsonPath('status', 'in_progress');

        $this->patchJson($url, ['status' => 'done'])->assertOk()
            ->assertJsonPath('status', 'done')->assertJsonPath('done', true)->assertJsonPath('done_by.id', $member->id);
        $doneAt = Task::find($task->json('id'))->done_at;

        // Moved within Done (or sent again), the first tick's who and when stay.
        $this->travel(5)->minutes();
        Sanctum::actingAs($this->adminOf($this->workspace->agency));
        $this->patchJson($url, ['status' => 'done'])->assertOk()->assertJsonPath('done_by.id', $member->id);
        $this->assertEquals($doneAt, Task::find($task->json('id'))->done_at);

        // Out of Done, the stamp goes; `done: false` (the older field) reopens it to To do.
        $this->patchJson($url, ['status' => 'in_progress'])->assertOk()->assertJsonPath('done_at', null)->assertJsonPath('done_by', null);
        $this->patchJson($url, ['done' => true])->assertOk()->assertJsonPath('status', 'done');
        $this->patchJson($url, ['done' => false])->assertOk()->assertJsonPath('status', 'todo')->assertJsonPath('done', false);

        // `status` wins when both are sent; a task can be made in any column.
        $this->patchJson($url, ['status' => 'in_progress', 'done' => true])->assertOk()->assertJsonPath('status', 'in_progress');
        $this->postJson($this->base, ['title' => 'Already on it', 'status' => 'in_progress'])->assertCreated()->assertJsonPath('status', 'in_progress');
        $this->postJson($this->base, ['title' => 'Already done', 'status' => 'done'])->assertCreated()->assertJsonPath('done', true);

        $this->patchJson($url, ['status' => 'blocked'])->assertJsonValidationErrors('status');
    }

    public function test_validation(): void
    {
        $task = Task::factory()->for($this->project)->create();
        $otherProject = Project::factory()->for($this->workspace)->create();
        $foreignDeliverable = Deliverable::factory()->for($otherProject)->create();
        $unassigned = $this->memberOf($this->workspace->agency);
        Sanctum::actingAs($this->ownerOf($this->workspace->agency));
        $url = "{$this->base}/{$task->id}";

        $this->postJson($this->base, [])->assertJsonValidationErrors('title');
        $this->postJson($this->base, ['title' => str_repeat('a', 201)])->assertJsonValidationErrors('title');
        // The deliverable must be one of this project's.
        $this->postJson($this->base, ['title' => 'X', 'deliverable_id' => $foreignDeliverable->id])->assertJsonValidationErrors('deliverable_id');
        $this->postJson($this->base, ['title' => 'X', 'assignee_id' => $unassigned->id])->assertJsonValidationErrors('assignee_id');
        $this->postJson($this->base, ['title' => 'X', 'stage' => 'launch', 'done' => 'yes', 'due_on' => '2027-13-01'])
            ->assertJsonValidationErrors(['stage', 'done', 'due_on']);
        $this->assertSame(1, Task::count());

        $this->patchJson($url, ['title' => ''])->assertJsonValidationErrors('title');
        $this->patchJson($url, ['deliverable_id' => $foreignDeliverable->id])->assertJsonValidationErrors('deliverable_id');
        $this->assertNull($task->fresh()->deliverable_id);
    }
}

<?php

namespace Tests\Feature\Projects;

use App\Models\Project;
use App\Models\Task;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** A task waits on others of its project: flagged as blocked, never locked, never in a loop. */
class TaskDependenciesTest extends TestCase
{
    use CreatesUsers, RefreshDatabase;

    private Workspace $workspace;

    private Project $project;

    private string $base;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2027-03-10 12:00:00');
        $this->workspace = $this->workspaceIn($this->agency(['name' => 'Northwind Studio']), ['name' => 'Aurora Coffee']);
        $this->project = Project::factory()->for($this->workspace)->create();
        $this->base = "/api/agencies/northwind-studio/workspaces/aurora-coffee/projects/{$this->project->id}/tasks";
        Sanctum::actingAs($this->ownerOf($this->workspace->agency));
    }

    private function task(string $title, array $attributes = []): Task
    {
        return Task::factory()->for($this->project)->create(['title' => $title] + $attributes);
    }

    public function test_a_task_waits_and_is_blocked_until_what_it_waits_on_is_done(): void
    {
        $copy = $this->task('Write the copy', ['due_on' => '2027-03-12']);
        $design = $this->task('Design it', ['due_on' => '2027-03-14']);
        $build = $this->postJson($this->base, ['title' => 'Build it', 'due_on' => '2027-03-11', 'waits_on' => [$design->id, $copy->id]])->assertCreated()
            ->assertJsonPath('waits_on', [$copy->id, $design->id])
            ->assertJsonPath('blocked', true)
            // Due before what it waits on: one of the dates is wrong.
            ->assertJsonPath('due_before_blocker', true);
        $url = "{$this->base}/{$build->json('id')}";

        // Soft: a blocked task still moves.
        $this->patchJson($url, ['status' => 'in_progress'])->assertOk()->assertJsonPath('status', 'in_progress')->assertJsonPath('blocked', true);

        $this->patchJson("{$this->base}/{$copy->id}", ['done' => true])->assertOk();
        $this->patchJson("{$this->base}/{$design->id}", ['due_on' => '2027-03-10'])->assertOk();
        $this->patchJson($url, ['title' => 'Build the email'])->assertOk()
            ->assertJsonPath('blocked', true)->assertJsonPath('due_before_blocker', false);
        $this->patchJson("{$this->base}/{$design->id}", ['status' => 'done'])->assertOk();
        $this->patchJson($url, [])->assertOk()->assertJsonPath('blocked', false)->assertJsonPath('waits_on', [$copy->id, $design->id]);

        // The project shows it the same way; [] clears the list; leaving it out keeps it.
        $this->getJson("/api/agencies/northwind-studio/workspaces/aurora-coffee/projects/{$this->project->id}")
            ->assertJsonPath('tasks.2.waits_on', [$copy->id, $design->id]);
        $this->patchJson($url, ['waits_on' => [$copy->id]])->assertOk()->assertJsonPath('waits_on', [$copy->id]);
        $this->patchJson($url, ['waits_on' => []])->assertOk()->assertJsonPath('waits_on', []);

        // Deleting a task takes it off every list it was on.
        $this->patchJson($url, ['waits_on' => [$copy->id]])->assertOk();
        $this->deleteJson("{$this->base}/{$copy->id}")->assertNoContent();
        $this->assertSame([], Task::find($build->json('id'))->blockers()->pluck('id')->all());
    }

    public function test_no_loops_no_self_and_only_this_projects_tasks(): void
    {
        $a = $this->task('A');
        $b = $this->task('B');
        $c = $this->task('C');
        $this->patchJson("{$this->base}/{$b->id}", ['waits_on' => [$a->id]])->assertOk();
        $this->patchJson("{$this->base}/{$c->id}", ['waits_on' => [$b->id]])->assertOk();

        $this->patchJson("{$this->base}/{$a->id}", ['waits_on' => [$a->id]])->assertJsonValidationErrors(['waits_on' => 'A task cannot wait on itself.']);
        // Directly and through another task.
        $this->patchJson("{$this->base}/{$a->id}", ['waits_on' => [$b->id]])
            ->assertJsonValidationErrors(['waits_on' => '“B” already waits on this task, so this task cannot wait on it.']);
        $this->patchJson("{$this->base}/{$a->id}", ['waits_on' => [$c->id]])->assertJsonValidationErrors('waits_on');
        // Replacing its own list is not a loop: C waited on B, now on A only.
        $this->patchJson("{$this->base}/{$c->id}", ['waits_on' => [$a->id]])->assertOk();
        $this->assertSame([$a->id], $c->blockers()->pluck('tasks.id')->all());

        $elsewhere = Task::factory()->for(Project::factory()->for($this->workspace)->create())->create();
        $foreign = Task::factory()->for(Project::factory()->for($this->workspaceIn($this->agency()))->create())->create();
        $this->patchJson("{$this->base}/{$a->id}", ['waits_on' => [$elsewhere->id]])->assertJsonValidationErrors('waits_on.0');
        $this->patchJson("{$this->base}/{$a->id}", ['waits_on' => [$foreign->id]])->assertJsonValidationErrors('waits_on.0');
        $this->patchJson("{$this->base}/{$a->id}", ['waits_on' => [$b->id, $b->id]])->assertJsonValidationErrors('waits_on.0');
        $this->patchJson("{$this->base}/{$a->id}", ['waits_on' => 'B'])->assertJsonValidationErrors('waits_on');
        $this->patchJson("{$this->base}/{$a->id}", ['waits_on' => range(1, 21)])->assertJsonValidationErrors('waits_on');
        $this->assertSame([], $a->blockers()->pluck('tasks.id')->all());

        // A refused list changes nothing else sent with it.
        $this->patchJson("{$this->base}/{$a->id}", ['title' => 'Renamed', 'waits_on' => [$c->id]])->assertUnprocessable();
        $this->assertSame('A', $a->fresh()->title);
    }

    public function test_the_lists_say_what_a_task_waits_on_and_filter_the_blocked(): void
    {
        $copy = $this->task('Write the copy');
        $done = $this->task('Brief', ['status' => 'done', 'done_at' => now()]);
        $build = $this->task('Build it', ['due_on' => '2027-03-11']);
        $build->blockers()->sync([$copy->id, $done->id]);
        $free = $this->task('Book the call');
        $free->blockers()->sync([$done->id]);
        $finished = $this->task('Old work', ['status' => 'done', 'done_at' => now()]);
        $finished->blockers()->sync([$copy->id]);

        $list = '/api/agencies/northwind-studio/workspaces/aurora-coffee/tasks';
        $this->getJson($list)->assertOk()
            ->assertJsonPath('0.title', 'Build it')
            ->assertJsonPath('0.blocked_by', [['id' => $copy->id, 'title' => 'Write the copy']])
            ->assertJsonPath('1.blocked_by', []);
        $this->assertSame(['Build it'], array_column($this->getJson("{$list}?blocked=1")->json(), 'title'));
        $this->assertSame(['Build it'], array_column($this->getJson('/api/agencies/northwind-studio/tasks?blocked=1&status=all')->json(), 'title'));
        $this->getJson("{$list}?blocked=maybe")->assertJsonValidationErrors('blocked');
    }

    public function test_a_clone_keeps_who_waits_on_whom(): void
    {
        $copy = $this->task('Write the copy');
        $build = $this->task('Build it');
        $build->blockers()->sync([$copy->id]);

        $clone = $this->postJson("/api/agencies/northwind-studio/workspaces/aurora-coffee/projects/{$this->project->id}/clone", ['name' => 'Again'])->assertCreated();
        $tasks = collect($clone->json('tasks'))->keyBy('title');
        $this->assertSame([$tasks['Write the copy']['id']], $tasks['Build it']['waits_on']);
        $this->assertSame([], $tasks['Write the copy']['waits_on']);
    }

    public function test_a_new_deliverables_tasks_wait_on_the_stage_before(): void
    {
        $old = $this->task('Already here', ['stage' => 'copy']);
        $deliverables = "/api/agencies/northwind-studio/workspaces/aurora-coffee/projects/{$this->project->id}/deliverables";
        $waits = fn (int $deliverable) => Task::where('deliverable_id', $deliverable)->with('blockers')->orderBy('position')->get()
            ->mapWithKeys(fn (Task $t) => [$t->title => $t->blockers->pluck('title')->sort()->values()->all()])->all();

        $email = $this->postJson($deliverables, ['name' => 'Welcome', 'kind' => 'email'])->assertCreated();
        $this->assertSame([
            'Write the copy' => [],
            'Design the email' => ['Write the copy'],
            'Build the email' => ['Design the email'],
            'QA and internal review' => ['Build the email'],
        ], $waits($email->json('id')));

        // A missing stage is skipped: a form's test waits on its build, a graphic's review on its design.
        $form = $this->postJson($deliverables, ['name' => 'Sign-up', 'kind' => 'form'])->assertCreated();
        $this->assertSame(['Build the form' => [], 'Test a submission' => ['Build the form']], $waits($form->json('id')));

        // Tasks given with a new project's deliverable are wired the same way; one without a stage waits on
        // nothing and holds nothing up.
        $project = $this->postJson('/api/agencies/northwind-studio/workspaces/aurora-coffee/projects', ['name' => 'Press', 'deliverables' => [
            ['name' => 'Press kit', 'kind' => 'other', 'tasks' => [
                ['title' => 'Draft', 'stage' => 'copy'],
                ['title' => 'Facts', 'stage' => 'copy'],
                ['title' => 'Call the printer'],
                ['title' => 'Check it', 'stage' => 'review'],
            ]],
        ]])->assertCreated();
        $this->assertSame(['Draft' => [], 'Facts' => [], 'Call the printer' => [], 'Check it' => ['Draft', 'Facts']], $waits($project->json('deliverables.0.id')));

        // At most as many as a person could save, so the list stays editable.
        $many = $this->postJson('/api/agencies/northwind-studio/workspaces/aurora-coffee/projects', ['name' => 'Big', 'deliverables' => [
            ['name' => 'Long read', 'kind' => 'other', 'tasks' => [
                ...array_map(fn ($n) => ['title' => "Section {$n}", 'stage' => 'copy'], range(1, 25)),
                ['title' => 'Lay it out', 'stage' => 'design'],
            ]],
        ]])->assertCreated();
        $layout = Task::where('deliverable_id', $many->json('deliverables.0.id'))->where('title', 'Lay it out')->sole();
        $this->assertCount(20, $layout->blockers);
        $this->assertFalse($layout->blockers->contains('title', 'Section 5'));

        // Tasks already there are left alone, and a task added later waits on nothing.
        $this->assertSame([], $old->blockers()->pluck('tasks.id')->all());
        $this->postJson($this->base, ['title' => 'Late design', 'stage' => 'design', 'deliverable_id' => $email->json('id')])->assertCreated()
            ->assertJsonPath('waits_on', []);
    }
}

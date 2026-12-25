<?php

namespace Tests\Feature\Projects;

use App\Models\Deliverable;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** A client's tasks across its projects (WorkspaceTaskController). */
class WorkspaceTasksTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private Workspace $workspace;

    private string $url;

    protected function setUp(): void
    {
        parent::setUp();
        $this->workspace = $this->workspaceIn($this->agency(['name' => 'Northwind Studio']), ['name' => 'Aurora Coffee']);
        $this->url = '/api/agencies/northwind-studio/workspaces/aurora-coffee/tasks';
        $this->travelTo('2027-03-10 12:00:00');
    }

    private function task(Project $project, array $attributes = []): Task
    {
        $done = $attributes['done_at'] ?? null;
        unset($attributes['done_at']);
        $task = Task::factory()->for($project)->create($attributes + ['due_on' => null]);
        if ($done !== null) {
            $task->forceFill(['status' => 'done', 'done_at' => $done])->save();
        }

        return $task;
    }

    /** @return list<string> */
    private function titles(string $query = ''): array
    {
        return array_column($this->getJson($this->url.$query)->assertOk()->json(), 'title');
    }

    public function test_open_tasks_of_active_projects_soonest_due_first(): void
    {
        $owner = $this->ownerOf($this->workspace->agency);
        $launch = Project::factory()->for($this->workspace)->create(['name' => 'Winter launch', 'code' => 'WL']);
        $email = Deliverable::factory()->for($launch)->create(['name' => 'Welcome email']);
        $other = Project::factory()->for($this->workspace)->create(['name' => 'Spring']);
        $paused = Project::factory()->for($this->workspace)->create(['status' => 'on_hold']);
        $this->task($launch, ['title' => 'Undated']);
        $this->task($launch, ['title' => 'Build', 'deliverable_id' => $email->id, 'due_on' => '2027-03-12', 'assignee_id' => $owner->id, 'stage' => 'build']);
        $this->task($other, ['title' => 'Kickoff', 'due_on' => '2027-03-11']);
        $this->task($launch, ['title' => 'Already done', 'due_on' => '2027-03-01', 'done_at' => now()]);
        $this->task($paused, ['title' => 'Paused work', 'due_on' => '2027-03-01']);
        // Another client's project.
        $this->task(Project::factory()->for($this->workspaceIn($this->workspace->agency))->create(), ['title' => 'Elsewhere']);
        Sanctum::actingAs($owner);

        $this->assertSame(['Kickoff', 'Build', 'Undated'], $this->titles());

        $response = $this->getJson($this->url)->assertOk();
        $this->assertExactKeys(['id', 'title', 'status', 'stage', 'due_on', 'assignee', 'done', 'done_at', 'done_by', 'workspace', 'project', 'deliverable', 'blocked_by'], $response, '0');
        $response->assertJsonPath('1.project', ['id' => $launch->id, 'name' => 'Winter launch', 'code' => 'WL'])
            ->assertJsonPath('1.deliverable', ['id' => $email->id, 'name' => 'Welcome email'])
            ->assertJsonPath('1.assignee.id', $owner->id)
            ->assertJsonPath('0.deliverable', null);

        // One project, whatever its status.
        $this->assertSame(['Paused work'], $this->titles("?project={$paused->id}"));
    }

    public function test_the_filters(): void
    {
        $member = $this->memberOf($this->workspace->agency);
        $this->workspace->users()->attach($member);
        $someone = User::factory()->create();
        $project = Project::factory()->for($this->workspace)->create();
        $this->task($project, ['title' => 'Mine, late', 'assignee_id' => $member->id, 'due_on' => '2027-03-09', 'stage' => 'copy']);
        $this->task($project, ['title' => 'Mine, due today', 'assignee_id' => $member->id, 'due_on' => '2027-03-10', 'stage' => 'design']);
        $this->task($project, ['title' => 'Theirs', 'assignee_id' => $someone->id, 'due_on' => '2027-03-11']);
        $this->task($project, ['title' => 'Nobody’s', 'due_on' => '2027-03-12']);
        $this->task($project, ['title' => 'Done early', 'done_at' => now()->subDays(3)]);
        $this->task($project, ['title' => 'Done late', 'done_at' => now()->subDay()]);
        Sanctum::actingAs($member);

        $this->assertSame(['Mine, late', 'Mine, due today'], $this->titles('?assignee=me'));
        $this->assertSame(['Nobody’s', 'Done early', 'Done late'], $this->titles('?assignee=none&status=all'));
        $this->assertSame(['Theirs'], $this->titles("?assignee={$someone->id}"));
        $this->assertSame(['Mine, due today'], $this->titles('?stage=design'));
        $this->assertSame(['Mine, late'], $this->titles('?overdue=1'));
        $this->assertSame(['Done late', 'Done early'], $this->titles('?status=done'));
        $this->assertCount(6, $this->titles('?status=all'));

        $this->getJson($this->url.'?per_page=2')->assertOk()->assertJsonPath('meta.total', 4)->assertJsonCount(2, 'data');
        $this->getJson($this->url.'?status=late&assignee=you&stage=paint&per_page=500')
            ->assertJsonValidationErrors(['status', 'assignee', 'stage', 'per_page']);
    }

    public function test_only_people_who_can_open_the_client_see_its_tasks(): void
    {
        $this->task(Project::factory()->for($this->workspace)->create(), ['title' => 'Secret']);

        // A member not assigned to this client.
        Sanctum::actingAs($this->memberOf($this->workspace->agency));
        $this->getJson($this->url)->assertNotFound();

        // Another agency's owner, with or without a bad filter (a 422 would tell them the client exists).
        Sanctum::actingAs($this->ownerOf($this->agency()));
        $this->getJson($this->url)->assertNotFound();
        $this->getJson($this->url.'?status=nonsense')->assertNotFound();

        // Another agency's project, named from this client.
        $foreign = Project::factory()->for($this->workspaceIn($this->agency()))->create();
        $this->task($foreign, ['title' => 'Foreign']);
        Sanctum::actingAs($this->ownerOf($this->workspace->agency));
        $this->assertSame([], $this->titles("?project={$foreign->id}"));
    }
}

<?php

namespace Tests\Feature\Projects;

use App\Models\Agency;
use App\Models\Deliverable;
use App\Models\Project;
use App\Models\Task;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\CreatesUsers;
use Tests\Concerns\FakesBilling;
use Tests\TestCase;

/** Projects, deliverables and tasks are reached only through their own project, workspace and agency. */
class ProjectBoundaryTest extends TestCase
{
    use CreatesUsers, FakesBilling, RefreshDatabase;

    public function test_nothing_is_reachable_from_outside_the_workspace(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);
        $aurora = $this->workspaceIn($agency, ['name' => 'Aurora Coffee']);
        $lumen = $this->workspaceIn($agency, ['name' => 'Lumen Bank']);
        $other = $this->agency(['name' => 'Other']);
        $this->workspaceIn($other, ['name' => 'Their Client']);

        $project = Project::factory()->for($aurora)->create(['name' => 'Secret']);
        $deliverable = Deliverable::factory()->for($project)->create(['name' => 'Secret']);
        $task = Task::factory()->for($project)->create(['deliverable_id' => $deliverable->id, 'title' => 'Secret']);

        $member = $this->memberOf($agency);
        $lumen->users()->attach($member);
        $admin = $this->adminOf($agency);

        $attempts = [
            // Another agency's owner, on our slugs and on their own.
            [$this->ownerOf($other), '/api/agencies/northwind-studio/workspaces/aurora-coffee'],
            [$this->ownerOf($other), '/api/agencies/other/workspaces/their-client'],
            // A member of this agency not assigned to the workspace, directly and through the one they have.
            [$member, '/api/agencies/northwind-studio/workspaces/aurora-coffee'],
            [$member, '/api/agencies/northwind-studio/workspaces/lumen-bank'],
            // A manager who can open everything, through the wrong workspace.
            [$admin, '/api/agencies/northwind-studio/workspaces/lumen-bank'],
            [$admin, '/api/agencies/other/workspaces/their-client'],
        ];

        foreach ($attempts as [$user, $prefix]) {
            Sanctum::actingAs($user);
            $p = "$prefix/projects/{$project->id}";
            $this->getJson($p)->assertNotFound();
            $this->patchJson($p, ['name' => 'Taken'])->assertNotFound();
            $this->postJson("$p/clone", ['name' => 'Taken'])->assertNotFound();
            $this->postJson("$p/deliverables", ['name' => 'Taken'])->assertNotFound();
            $this->postJson("$p/tasks", ['title' => 'Taken'])->assertNotFound();
            $this->patchJson("$p/deliverables/{$deliverable->id}", ['name' => 'Taken'])->assertNotFound();
            $this->patchJson("$p/tasks/{$task->id}", ['title' => 'Taken'])->assertNotFound();
            $this->deleteJson("$p/deliverables/{$deliverable->id}")->assertNotFound();
            $this->deleteJson("$p/tasks/{$task->id}")->assertNotFound();
            $this->deleteJson($p)->assertNotFound();
        }

        // Lists, people and creates in a workspace you cannot open are 404 too.
        Sanctum::actingAs($member);
        $this->getJson('/api/agencies/northwind-studio/workspaces/aurora-coffee/projects')->assertNotFound();
        $this->getJson('/api/agencies/northwind-studio/workspaces/aurora-coffee/people')->assertNotFound();
        $this->postJson('/api/agencies/northwind-studio/workspaces/aurora-coffee/projects', ['name' => 'X'])->assertNotFound();
        $this->getJson('/api/agencies/northwind-studio/workspaces/lumen-bank/projects')->assertOk()->assertExactJson([]);

        $this->assertSame('Secret', $project->fresh()->name);
        $this->assertSame('Secret', $deliverable->fresh()->name);
        $this->assertSame('Secret', $task->fresh()->title);
        $this->assertSame(1, Project::count());
        $this->assertSame(1, Deliverable::count());
        $this->assertSame(1, Task::count());
    }

    public function test_a_deliverable_or_task_is_reached_only_through_its_own_project(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);
        $aurora = $this->workspaceIn($agency, ['name' => 'Aurora Coffee']);
        $mine = Project::factory()->for($aurora)->create();
        $sibling = Project::factory()->for($aurora)->create();
        $deliverable = Deliverable::factory()->for($sibling)->create(['name' => 'Secret']);
        $task = Task::factory()->for($sibling)->create(['title' => 'Secret']);
        Sanctum::actingAs($this->ownerOf($agency));
        $p = "/api/agencies/northwind-studio/workspaces/aurora-coffee/projects/{$mine->id}";

        $this->patchJson("$p/deliverables/{$deliverable->id}", ['name' => 'Taken'])->assertNotFound();
        $this->patchJson("$p/deliverables/{$deliverable->id}", ['status' => 'approved'])->assertNotFound();
        $this->deleteJson("$p/deliverables/{$deliverable->id}")->assertNotFound();
        $this->patchJson("$p/tasks/{$task->id}", ['done' => true])->assertNotFound();
        $this->deleteJson("$p/tasks/{$task->id}")->assertNotFound();

        $this->assertSame('Secret', $deliverable->fresh()->name);
        $this->assertSame('planned', $deliverable->fresh()->status->value);
        $this->assertNull($task->fresh()->done_at);
        $this->assertModelExists($task);
    }

    public function test_project_routes_need_a_token(): void
    {
        $workspace = $this->workspaceIn($this->agency(['name' => 'Northwind Studio']), ['name' => 'Aurora Coffee']);
        $project = Project::factory()->for($workspace)->create();
        $base = '/api/agencies/northwind-studio/workspaces/aurora-coffee';

        $this->getJson('/api/agencies/northwind-studio/projects')->assertUnauthorized();
        $this->getJson("$base/people")->assertUnauthorized();
        $this->getJson("$base/projects")->assertUnauthorized();
        $this->postJson("$base/projects", ['name' => 'X'])->assertUnauthorized();
        $this->getJson("$base/projects/{$project->id}")->assertUnauthorized();
        $this->postJson("$base/projects/{$project->id}/tasks", ['title' => 'X'])->assertUnauthorized();
    }

    public function test_a_lapsed_agency_reads_and_deletes_projects_but_does_not_change_them(): void
    {
        $this->fakeBilling();
        $agency = Agency::factory()->lapsed()->create(['name' => 'Northwind Studio']);
        $workspace = $this->workspaceIn($agency, ['name' => 'Aurora Coffee']);
        $project = Project::factory()->for($workspace)->create();
        $deliverable = Deliverable::factory()->for($project)->create();
        $task = Task::factory()->for($project)->create(['deliverable_id' => $deliverable->id]);
        Sanctum::actingAs($this->ownerOf($agency));
        $p = "/api/agencies/northwind-studio/workspaces/aurora-coffee/projects/{$project->id}";

        $this->getJson('/api/agencies/northwind-studio/projects')->assertOk();
        $this->getJson($p)->assertOk();

        $writes = [
            ['post', '/api/agencies/northwind-studio/workspaces/aurora-coffee/projects', ['name' => 'X']],
            ['patch', $p, ['name' => 'X']],
            ['post', "$p/clone", ['name' => 'X']],
            ['post', "$p/deliverables", ['name' => 'X']],
            ['patch', "$p/deliverables/{$deliverable->id}", ['status' => 'approved']],
            ['post', "$p/tasks", ['title' => 'X']],
            ['patch', "$p/tasks/{$task->id}", ['done' => true]],
        ];
        foreach ($writes as [$method, $url, $body]) {
            $this->json($method, $url, $body)->assertStatus(402)->assertJsonPath('code', 'read_only');
        }
        $this->assertSame(1, Project::count());
        $this->assertNull($task->fresh()->done_at);

        $this->deleteJson("$p/tasks/{$task->id}")->assertNoContent();
        $this->deleteJson("$p/deliverables/{$deliverable->id}")->assertNoContent();
        $this->deleteJson($p)->assertNoContent();
        $this->assertModelMissing($project);
    }
}

<?php

namespace Tests\Feature\Projects;

use App\Models\Project;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** POST/GET/PATCH/DELETE /projects — the example resource. */
class ProjectCrudTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const KEYS = ['id', 'name', 'description', 'status', 'owner', 'created_at', 'updated_at'];

    public function test_create_returns_201_with_the_resource_owned_by_the_caller(): void
    {
        $user = $this->memberUser(['name' => 'Ana']);
        Sanctum::actingAs($user);

        $response = $this->postJson('/api/projects', ['name' => 'Launch', 'description' => 'The big one'])
            ->assertCreated()
            ->assertJsonPath('name', 'Launch')
            ->assertJsonPath('description', 'The big one')
            ->assertJsonPath('status', 'draft')
            ->assertJsonPath('owner', ['id' => $user->id, 'name' => 'Ana']);

        $this->assertExactKeys(self::KEYS, $response);
        $this->assertDatabaseHas('projects', ['id' => $response->json('id'), 'user_id' => $user->id, 'status' => 'draft']);
    }

    public function test_create_accepts_a_status_and_validates(): void
    {
        Sanctum::actingAs($this->memberUser());

        $this->postJson('/api/projects', ['name' => 'Live one', 'status' => 'active'])
            ->assertCreated()
            ->assertJsonPath('status', 'active')
            ->assertJsonPath('description', null);

        $this->postJson('/api/projects', ['status' => 'nope'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'status']);
    }

    public function test_show_returns_the_project(): void
    {
        $user = $this->memberUser();
        $project = Project::factory()->for($user, 'owner')->create();
        Sanctum::actingAs($user);

        $response = $this->getJson("/api/projects/{$project->id}")
            ->assertOk()
            ->assertJsonPath('id', $project->id)
            ->assertJsonPath('status', $project->status->value);

        $this->assertExactKeys(self::KEYS, $response);
    }

    public function test_update_changes_only_the_fields_sent(): void
    {
        $user = $this->memberUser();
        $project = Project::factory()->for($user, 'owner')->create(['name' => 'Old', 'description' => 'Keep me', 'status' => 'draft']);
        Sanctum::actingAs($user);

        $this->patchJson("/api/projects/{$project->id}", ['status' => 'archived'])
            ->assertOk()
            ->assertJsonPath('name', 'Old')
            ->assertJsonPath('description', 'Keep me')
            ->assertJsonPath('status', 'archived');

        $this->patchJson("/api/projects/{$project->id}", ['description' => null])
            ->assertOk()
            ->assertJsonPath('description', null);

        $this->patchJson("/api/projects/{$project->id}", ['name' => ''])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('name');
    }

    public function test_delete_returns_204(): void
    {
        $user = $this->memberUser();
        $project = Project::factory()->for($user, 'owner')->create();
        Sanctum::actingAs($user);

        $this->deleteJson("/api/projects/{$project->id}")->assertNoContent();

        $this->assertModelMissing($project);
        $this->getJson("/api/projects/{$project->id}")->assertNotFound();
    }

    public function test_the_project_routes_need_a_token(): void
    {
        $project = Project::factory()->create();

        $this->getJson('/api/projects')->assertUnauthorized();
        $this->postJson('/api/projects', ['name' => 'X'])->assertUnauthorized();
        $this->getJson("/api/projects/{$project->id}")->assertUnauthorized();
        $this->patchJson("/api/projects/{$project->id}", ['name' => 'X'])->assertUnauthorized();
        $this->deleteJson("/api/projects/{$project->id}")->assertUnauthorized();
        $this->getJson("/api/projects/{$project->id}/activity")->assertUnauthorized();
    }
}

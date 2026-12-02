<?php

namespace Tests\Feature\Projects;

use App\Models\Project;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** Owner sees and changes their own; an admin sees and changes all; nobody else. */
class ProjectVisibilityTest extends TestCase
{
    use CreatesUsers, RefreshDatabase;

    public function test_a_member_lists_only_their_own_projects(): void
    {
        $ana = $this->memberUser();
        $bo = $this->memberUser();
        $mine = Project::factory()->for($ana, 'owner')->count(2)->create();
        Project::factory()->for($bo, 'owner')->create();
        Sanctum::actingAs($ana);

        $this->getJson('/api/projects')
            ->assertOk()
            ->assertJsonCount(2)
            ->assertJsonPath('*.id', $mine->sortByDesc('id')->pluck('id')->values()->all());
    }

    public function test_an_admin_lists_every_project(): void
    {
        Project::factory()->for($this->memberUser(), 'owner')->create();
        Project::factory()->for($this->memberUser(), 'owner')->create();
        Sanctum::actingAs($this->adminUser());

        $this->getJson('/api/projects')->assertOk()->assertJsonCount(2);
    }

    public function test_another_member_cannot_see_or_change_a_project(): void
    {
        $project = Project::factory()->for($this->memberUser(), 'owner')->create();
        Sanctum::actingAs($this->memberUser());

        $this->getJson("/api/projects/{$project->id}")->assertForbidden();
        $this->patchJson("/api/projects/{$project->id}", ['name' => 'Mine now'])->assertForbidden();
        $this->deleteJson("/api/projects/{$project->id}")->assertForbidden();
        $this->getJson("/api/projects/{$project->id}/activity")->assertForbidden();

        $this->assertModelExists($project);
        $this->assertNotSame('Mine now', $project->fresh()->name);
    }

    public function test_an_admin_can_see_change_and_delete_anyones_project(): void
    {
        $project = Project::factory()->for($this->memberUser(), 'owner')->create();
        Sanctum::actingAs($this->adminUser());

        $this->getJson("/api/projects/{$project->id}")->assertOk();
        $this->patchJson("/api/projects/{$project->id}", ['name' => 'Renamed'])->assertOk()->assertJsonPath('name', 'Renamed');
        $this->getJson("/api/projects/{$project->id}/activity")->assertOk();
        $this->deleteJson("/api/projects/{$project->id}")->assertNoContent();
    }

    public function test_being_staff_grants_no_project_access(): void
    {
        $project = Project::factory()->for($this->memberUser(), 'owner')->create();
        Sanctum::actingAs($this->staffUser());

        $this->getJson('/api/projects')->assertOk()->assertJsonCount(0);
        $this->getJson("/api/projects/{$project->id}")->assertForbidden();
    }
}

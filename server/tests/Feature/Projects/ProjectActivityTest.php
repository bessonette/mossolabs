<?php

namespace Tests\Feature\Projects;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** LogsActivity on Project + GET /projects/{project}/activity. */
class ProjectActivityTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    public function test_create_and_update_are_logged_newest_first(): void
    {
        $user = $this->memberUser(['name' => 'Ana']);
        Sanctum::actingAs($user);

        $id = $this->postJson('/api/projects', ['name' => 'Launch'])->assertCreated()->json('id');
        $this->patchJson("/api/projects/{$id}", ['name' => 'Launch v2', 'status' => 'active'])->assertOk();

        $response = $this->getJson("/api/projects/{$id}/activity")
            ->assertOk()
            ->assertJsonCount(2)
            ->assertJsonPath('0.event', 'updated')
            ->assertJsonPath('0.description', 'updated')
            ->assertJsonPath('0.causer', ['id' => $user->id, 'name' => 'Ana'])
            ->assertJsonPath('0.changes.attributes', ['name' => 'Launch v2', 'status' => 'active'])
            ->assertJsonPath('0.changes.old', ['name' => 'Launch', 'status' => 'draft'])
            ->assertJsonPath('1.event', 'created')
            ->assertJsonPath('1.changes.attributes.name', 'Launch');

        $this->assertExactKeys(['id', 'event', 'description', 'causer', 'changes', 'created_at'], $response, '0');
    }

    public function test_an_update_that_changes_nothing_logs_nothing(): void
    {
        Sanctum::actingAs($this->memberUser());

        $id = $this->postJson('/api/projects', ['name' => 'Launch'])->json('id');
        $this->patchJson("/api/projects/{$id}", ['name' => 'Launch'])->assertOk();

        $this->getJson("/api/projects/{$id}/activity")->assertOk()->assertJsonCount(1);
    }
}

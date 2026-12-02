<?php

namespace Tests\Feature\Staff;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** GET /staff/agencies. */
class StaffAgenciesTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    public function test_agencies_are_listed_newest_first_with_owners_and_sizes(): void
    {
        $old = $this->agency(['name' => 'Old Guard', 'created_at' => now()->subDay()]);
        $new = $this->agency(['name' => 'Northwind Studio']);
        $owner = $this->ownerOf($new, ['name' => 'Olu', 'email' => 'olu@example.test']);
        $this->memberOf($new);
        $this->workspaceIn($new);
        Sanctum::actingAs($this->staffUser());

        $response = $this->getJson('/api/staff/agencies')
            ->assertOk()
            ->assertJsonPath('*.id', [$new->id, $old->id])
            ->assertJsonPath('0.slug', 'northwind-studio')
            ->assertJsonPath('0.owners', [['id' => $owner->id, 'name' => 'Olu', 'email' => 'olu@example.test']])
            ->assertJsonPath('0.members_count', 2)
            ->assertJsonPath('0.workspaces_count', 1)
            ->assertJsonPath('1.owners', []);

        $this->assertExactKeys(['id', 'name', 'slug', 'owners', 'members_count', 'workspaces_count', 'billing', 'created_at'], $response, '0');
    }

    public function test_q_matches_the_name_case_insensitively(): void
    {
        $match = $this->agency(['name' => 'Northwind Studio']);
        $this->agency(['name' => 'Brightside']);
        Sanctum::actingAs($this->staffUser());

        $this->getJson('/api/staff/agencies?q=NORTH')->assertOk()->assertJsonPath('*.id', [$match->id]);
    }

    public function test_being_staff_opens_no_agency(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);
        $this->workspaceIn($agency, ['name' => 'Aurora Coffee']);
        Sanctum::actingAs($this->staffUser());

        $this->getJson('/api/agencies')->assertOk()->assertExactJson([]);
        $this->getJson('/api/agencies/northwind-studio/workspaces/aurora-coffee')->assertNotFound();
    }
}

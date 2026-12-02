<?php

namespace Tests\Feature\Staff;

use App\Models\Invite;
use App\Models\Project;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** GET /staff/overview. */
class StaffOverviewTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    public function test_overview_counts_the_installation(): void
    {
        $staff = $this->staffUser();
        $this->staffUser();
        Project::factory()->for($this->memberUser(), 'owner')->count(3)->create(); // + 1 user
        Invite::factory()->count(2)->create();
        Invite::factory()->expired()->create();
        Invite::factory()->revoked()->create();
        Invite::factory()->usedUp()->create();
        Sanctum::actingAs($staff);

        $response = $this->getJson('/api/staff/overview')
            ->assertOk()
            ->assertExactJson(['users' => 3, 'staff' => 2, 'pending_invites' => 2, 'projects' => 3]);

        $this->assertExactKeys(['users', 'staff', 'pending_invites', 'projects'], $response);
    }
}

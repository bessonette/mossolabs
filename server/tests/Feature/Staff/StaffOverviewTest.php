<?php

namespace Tests\Feature\Staff;

use App\Models\Invite;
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
        $agency = $this->agency();
        $this->agency();
        $this->ownerOf($agency); // + 1 user
        Invite::factory()->count(2)->create();
        Invite::factory()->forAgency($agency)->create(); // an agency's own invite is not a staff invite
        Invite::factory()->expired()->create();
        Invite::factory()->revoked()->create();
        Invite::factory()->usedUp()->create();
        Sanctum::actingAs($staff);

        $response = $this->getJson('/api/staff/overview')
            ->assertOk()
            ->assertExactJson(['users' => 3, 'staff' => 2, 'pending_invites' => 2, 'agencies' => 2]);

        $this->assertExactKeys(['users', 'staff', 'pending_invites', 'agencies'], $response);
    }
}

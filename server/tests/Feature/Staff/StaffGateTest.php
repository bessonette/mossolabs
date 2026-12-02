<?php

namespace Tests\Feature\Staff;

use App\Models\Invite;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** Every /staff route: 401 without a token, 403 "Staff only." for anyone not staff. */
class StaffGateTest extends TestCase
{
    use CreatesUsers, RefreshDatabase;

    /** @return list<array{0: string, 1: string}> */
    private function routes(User $user, Invite $invite): array
    {
        return [
            ['GET', '/api/staff/overview'],
            ['GET', '/api/staff/users'],
            ['PATCH', "/api/staff/users/{$user->id}"],
            ['GET', '/api/staff/agencies'],
            ['GET', '/api/staff/invites'],
            ['POST', '/api/staff/invites'],
            ['DELETE', "/api/staff/invites/{$invite->id}"],
        ];
    }

    public function test_staff_routes_need_a_token(): void
    {
        $user = User::factory()->create();
        $invite = Invite::factory()->create();

        foreach ($this->routes($user, $invite) as [$method, $uri]) {
            $this->json($method, $uri)->assertUnauthorized();
        }
    }

    public function test_non_staff_get_403_even_as_an_agency_owner(): void
    {
        $admin = $this->ownerOf($this->agency());
        $invite = Invite::factory()->create();
        Sanctum::actingAs($admin);

        foreach ($this->routes($admin, $invite) as [$method, $uri]) {
            $this->json($method, $uri, ['is_staff' => true])
                ->assertForbidden()
                ->assertExactJson(['message' => 'Staff only.']);
        }

        $this->assertFalse($admin->fresh()->is_staff);
        $this->assertNull($invite->fresh()->revoked_at);
        $this->assertDatabaseCount('invites', 1);
    }
}

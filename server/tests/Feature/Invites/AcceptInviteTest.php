<?php

namespace Tests\Feature\Invites;

use App\Enums\AgencyRole;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\InviteController;
use App\Models\Agency;
use App\Models\Invite;
use App\Models\User;
use App\Rules\UsableInviteToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** POST /invites/{token}/accept: someone who already has an account uses an invite. */
class AcceptInviteTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    public function test_accepting_an_agency_invite_joins_it_with_the_invites_role(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);
        $invite = Invite::factory()->forAgency($agency, AgencyRole::Admin)->create();
        $user = $this->ownerOf($this->agency()); // already in another agency
        Sanctum::actingAs($user);

        $response = $this->postJson("/api/invites/{$invite->token}/accept")
            ->assertOk()
            ->assertJsonPath('slug', 'northwind-studio')
            ->assertJsonPath('role', 'admin')
            ->assertJsonPath('members_count', 1);

        $this->assertExactKeys(['id', 'name', 'slug', 'role', 'members_count', 'workspaces_count', 'billing', 'created_at'], $response);
        $this->assertSame(AgencyRole::Admin, $agency->roleOf($user));
        $this->assertSame(1, $invite->fresh()->uses);
        $this->assertSame(1, Activity::query()->forSubject($agency)->where('event', 'member_joined')->count());
        $this->getJson('/api/agencies')->assertJsonCount(2);
    }

    public function test_accepting_needs_a_token(): void
    {
        $invite = Invite::factory()->forAgency($this->agency())->create();

        $this->postJson("/api/invites/{$invite->token}/accept")->assertUnauthorized();
        $this->assertSame(0, $invite->fresh()->uses);
    }

    public function test_someone_already_in_the_agency_cannot_accept_and_keeps_their_role(): void
    {
        $agency = $this->agency();
        $owner = $this->ownerOf($agency);
        $invite = Invite::factory()->forAgency($agency, AgencyRole::Member)->create();
        Sanctum::actingAs($owner);

        $this->postJson("/api/invites/{$invite->token}/accept")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['invite_token' => InviteController::ALREADY_MEMBER_MESSAGE]);

        $this->assertSame(AgencyRole::Owner, $agency->roleOf($owner));
        $this->assertSame(0, $invite->fresh()->uses);
    }

    public function test_an_unusable_invite_is_a_422(): void
    {
        $agency = $this->agency();
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        foreach ([
            Invite::factory()->forAgency($agency)->expired()->create(),
            Invite::factory()->forAgency($agency)->revoked()->create(),
            Invite::factory()->forAgency($agency)->usedUp()->create(),
        ] as $invite) {
            $this->postJson("/api/invites/{$invite->token}/accept")
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['invite_token' => UsableInviteToken::MESSAGE]);
        }

        $this->postJson('/api/invites/not-a-real-token/accept')->assertNotFound();
        $this->assertNull($agency->roleOf($user));
    }

    public function test_an_invite_for_another_email_is_a_422_on_email(): void
    {
        $agency = $this->agency();
        $invite = Invite::factory()->forAgency($agency)->create(['email' => 'Invited@Example.test']);

        Sanctum::actingAs($other = User::factory()->create(['email' => 'other@example.test']));
        $this->postJson("/api/invites/{$invite->token}/accept")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email' => AuthController::INVITE_EMAIL_MISMATCH_MESSAGE]);
        $this->assertNull($agency->roleOf($other));

        Sanctum::actingAs(User::factory()->create(['email' => 'invited@example.test']));
        $this->postJson("/api/invites/{$invite->token}/accept")->assertOk();
    }

    public function test_a_staff_invite_lets_an_existing_user_found_another_agency(): void
    {
        $user = $this->ownerOf($this->agency(['name' => 'First']));
        $invite = Invite::factory()->create();
        Sanctum::actingAs($user);

        $this->postJson("/api/invites/{$invite->token}/accept")
            ->assertUnprocessable()
            ->assertJsonValidationErrors('agency_name');

        $this->postJson("/api/invites/{$invite->token}/accept", ['agency_name' => 'Second Studio'])
            ->assertOk()
            ->assertJsonPath('slug', 'second-studio')
            ->assertJsonPath('role', 'owner');

        $this->assertSame(2, Agency::count());
        $this->assertSame(1, $invite->fresh()->uses);
    }
}

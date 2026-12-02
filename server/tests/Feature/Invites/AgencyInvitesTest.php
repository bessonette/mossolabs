<?php

namespace Tests\Feature\Invites;

use App\Enums\AgencyRole;
use App\Http\Requests\Agencies\StoreAgencyInviteRequest;
use App\Models\Agency;
use App\Models\Invite;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** GET|POST /agencies/{agency}/invites, DELETE /agencies/{agency}/invites/{invite}. */
class AgencyInvitesTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const URL = '/api/agencies/northwind-studio/invites';

    private Agency $agency;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->agency = $this->agency(['name' => 'Northwind Studio']);
        $this->admin = $this->adminOf($this->agency, ['name' => 'Ada']);
        Sanctum::actingAs($this->admin);
    }

    public function test_an_admin_creates_an_invite_to_the_agency_and_it_is_logged(): void
    {
        $this->freezeSecond();

        $response = $this->postJson(self::URL, ['role' => 'member'])
            ->assertCreated()
            ->assertJsonPath('role', 'member')
            ->assertJsonPath('email', null)
            ->assertJsonPath('max_uses', 1)
            ->assertJsonPath('status', 'pending')
            ->assertJsonPath('created_by', ['id' => $this->admin->id, 'name' => 'Ada']);

        $this->assertExactKeys(['id', 'url', 'email', 'role', 'max_uses', 'uses', 'expires_at', 'revoked_at', 'status', 'created_by', 'created_at'], $response);

        $invite = Invite::findOrFail($response->json('id'));
        $this->assertSame($this->agency->id, $invite->agency_id);
        $this->assertSame("https://app.mossolabs.test/invites/{$invite->token}", $response->json('url'));
        $this->assertTrue($invite->expires_at->equalTo(now()->addDays(14)));
        $this->assertSame(1, Activity::query()->forSubject($this->agency)->where('event', 'invite_created')->count());
    }

    public function test_create_validates(): void
    {
        $this->memberOf($this->agency, attributes: ['email' => 'Already@Example.test']);

        $this->postJson(self::URL, [])->assertUnprocessable()->assertJsonValidationErrors('role');
        // Ownership is never handed over by link.
        $this->postJson(self::URL, ['role' => 'owner'])->assertUnprocessable()->assertJsonValidationErrors('role');
        $this->postJson(self::URL, ['role' => 'member', 'email' => 'already@example.test'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email' => StoreAgencyInviteRequest::ALREADY_MEMBER_MESSAGE]);
        $this->postJson(self::URL, ['role' => 'member', 'expires_in_days' => 91])->assertUnprocessable()->assertJsonValidationErrors('expires_in_days');
        $this->postJson(self::URL, ['role' => 'member', 'max_uses' => 0])->assertUnprocessable()->assertJsonValidationErrors('max_uses');

        $this->assertDatabaseCount('invites', 0);
    }

    public function test_an_email_with_an_account_elsewhere_can_be_invited(): void
    {
        User::factory()->create(['email' => 'freelancer@example.test']);

        $this->postJson(self::URL, ['role' => 'member', 'email' => 'freelancer@example.test'])->assertCreated();
    }

    public function test_the_list_is_this_agencys_invites_only_newest_first(): void
    {
        $old = Invite::factory()->forAgency($this->agency)->create(['created_at' => now()->subHour()]);
        $new = Invite::factory()->forAgency($this->agency, AgencyRole::Admin)->revoked()->create();
        Invite::factory()->forAgency($this->agency())->create();
        Invite::factory()->create(); // a staff invite

        $this->getJson(self::URL)
            ->assertOk()
            ->assertJsonPath('*.id', [$new->id, $old->id])
            ->assertJsonPath('*.status', ['revoked', 'pending'])
            ->assertJsonPath('0.role', 'admin');
    }

    public function test_revoke_stops_the_link_and_is_logged_once(): void
    {
        $invite = Invite::factory()->forAgency($this->agency)->create();

        $this->deleteJson(self::URL."/{$invite->id}")->assertOk()->assertJsonPath('status', 'revoked');
        $this->deleteJson(self::URL."/{$invite->id}")->assertOk()->assertJsonPath('status', 'revoked');

        $this->assertSame(1, Activity::query()->forSubject($this->agency)->where('event', 'invite_revoked')->count());
        $this->getJson("/api/invites/{$invite->token}")->assertOk()->assertJsonPath('valid', false);
    }

    public function test_another_agencys_invite_and_a_staff_invite_are_404_here(): void
    {
        $theirs = Invite::factory()->forAgency($this->agency())->create();
        $staff = Invite::factory()->create();

        $this->deleteJson(self::URL."/{$theirs->id}")->assertNotFound();
        $this->deleteJson(self::URL."/{$staff->id}")->assertNotFound();

        $this->assertNull($theirs->fresh()->revoked_at);
        $this->assertNull($staff->fresh()->revoked_at);
    }

    public function test_a_member_cannot_list_create_or_revoke_invites(): void
    {
        $invite = Invite::factory()->forAgency($this->agency)->create();
        Sanctum::actingAs($this->memberOf($this->agency));

        $this->getJson(self::URL)->assertForbidden();
        $this->postJson(self::URL, ['role' => 'member'])->assertForbidden();
        $this->deleteJson(self::URL."/{$invite->id}")->assertForbidden();

        $this->assertDatabaseCount('invites', 1);
        $this->assertNull($invite->fresh()->revoked_at);
    }
}

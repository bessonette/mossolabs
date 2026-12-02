<?php

namespace Tests\Feature\Invites;

use App\Models\Invite;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** GET|POST /staff/invites, DELETE /staff/invites/{invite}. */
class StaffInvitesTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const KEYS = ['id', 'url', 'email', 'role', 'max_uses', 'uses', 'expires_at', 'revoked_at', 'status', 'created_by', 'created_at'];

    private User $staff;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedRoles();
        $this->staff = $this->staffUser(['name' => 'Sam']);
        Sanctum::actingAs($this->staff);
    }

    public function test_create_defaults_to_one_use_for_14_days_and_is_logged(): void
    {
        $this->freezeSecond();

        $response = $this->postJson('/api/staff/invites', ['role' => 'member'])
            ->assertCreated()
            ->assertJsonPath('role', 'member')
            ->assertJsonPath('email', null)
            ->assertJsonPath('max_uses', 1)
            ->assertJsonPath('uses', 0)
            ->assertJsonPath('status', 'pending')
            ->assertJsonPath('revoked_at', null)
            ->assertJsonPath('created_by', ['id' => $this->staff->id, 'name' => 'Sam']);

        $this->assertExactKeys(self::KEYS, $response);

        $invite = Invite::findOrFail($response->json('id'));
        $this->assertSame("https://app.acme.test/invites/{$invite->token}", $response->json('url'));
        $this->assertTrue($invite->expires_at->equalTo(now()->addDays(14)));

        $entry = Activity::query()->forSubject($invite)->where('event', 'invite_created')->sole();
        $this->assertSame($this->staff->id, $entry->causer_id);
    }

    public function test_create_takes_email_max_uses_and_expiry(): void
    {
        $this->freezeSecond();

        $this->postJson('/api/staff/invites', ['role' => 'admin', 'email' => 'ana@example.test', 'max_uses' => 5, 'expires_in_days' => 3])
            ->assertCreated()
            ->assertJsonPath('role', 'admin')
            ->assertJsonPath('email', 'ana@example.test')
            ->assertJsonPath('max_uses', 5)
            ->assertJsonPath('expires_at', now()->addDays(3)->toJSON());
    }

    public function test_create_validates(): void
    {
        User::factory()->create(['email' => 'taken@example.test']);

        $this->postJson('/api/staff/invites', [])->assertUnprocessable()->assertJsonValidationErrors('role');
        $this->postJson('/api/staff/invites', ['role' => 'owner'])->assertUnprocessable()->assertJsonValidationErrors('role');
        $this->postJson('/api/staff/invites', ['role' => 'member', 'email' => 'taken@example.test'])->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->postJson('/api/staff/invites', ['role' => 'member', 'expires_in_days' => 91])->assertUnprocessable()->assertJsonValidationErrors('expires_in_days');
        $this->postJson('/api/staff/invites', ['role' => 'member', 'max_uses' => 0])->assertUnprocessable()->assertJsonValidationErrors('max_uses');

        $this->assertDatabaseCount('invites', 0);
    }

    public function test_list_shows_every_invite_with_its_status_newest_first(): void
    {
        $pending = Invite::factory()->create(['created_at' => now()->subMinutes(4)]);
        $used = Invite::factory()->usedUp()->create(['created_at' => now()->subMinutes(3)]);
        $expired = Invite::factory()->expired()->create(['created_at' => now()->subMinutes(2)]);
        $revoked = Invite::factory()->revoked()->create(['created_at' => now()->subMinute()]);

        $this->getJson('/api/staff/invites')
            ->assertOk()
            ->assertJsonPath('*.id', [$revoked->id, $expired->id, $used->id, $pending->id])
            ->assertJsonPath('*.status', ['revoked', 'expired', 'used', 'pending']);
    }

    public function test_revoke_stops_the_link_and_is_logged_once(): void
    {
        $invite = Invite::factory()->create();

        $this->deleteJson("/api/staff/invites/{$invite->id}")
            ->assertOk()
            ->assertJsonPath('status', 'revoked')
            ->assertJsonPath('revoked_at', fn ($v) => is_string($v));

        // Idempotent: a second revoke changes nothing and logs nothing.
        $this->deleteJson("/api/staff/invites/{$invite->id}")->assertOk()->assertJsonPath('status', 'revoked');

        $this->assertSame(1, Activity::query()->forSubject($invite)->where('event', 'invite_revoked')->count());
        $this->getJson("/api/invites/{$invite->token}")->assertOk()->assertJsonPath('valid', false);

        $this->postJson('/api/register', [
            'invite_token' => $invite->token,
            'name' => 'Late',
            'email' => 'late@example.test',
            'password' => 'a-good-password',
            'password_confirmation' => 'a-good-password',
        ])->assertUnprocessable()->assertJsonValidationErrors('invite_token');
    }

    public function test_an_invite_created_here_registers_a_user_with_its_role(): void
    {
        $url = $this->postJson('/api/staff/invites', ['role' => 'admin'])->assertCreated()->json('url');
        $token = basename($url);

        $this->postJson('/api/register', [
            'invite_token' => $token,
            'name' => 'New Admin',
            'email' => 'new.admin@example.test',
            'password' => 'a-good-password',
            'password_confirmation' => 'a-good-password',
        ])->assertCreated()->assertJsonPath('user.roles', ['admin']);

        $this->getJson('/api/staff/invites')->assertJsonPath('0.status', 'used')->assertJsonPath('0.uses', 1);
    }
}

<?php

namespace Tests\Feature\Auth;

use App\Enums\AgencyRole;
use App\Http\Controllers\Api\AuthController;
use App\Http\Requests\Auth\RegisterRequest;
use App\Models\Agency;
use App\Models\Invite;
use App\Models\User;
use App\Rules\UsableInviteToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** POST /register: by staff invite (found an agency), by agency invite (join one), or open sign-up. */
class RegisterTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const PASSWORD = 'a-good-password';

    private function body(array $overrides = []): array
    {
        return array_merge([
            'name' => 'New Person',
            'email' => 'new@example.test',
            'password' => self::PASSWORD,
            'password_confirmation' => self::PASSWORD,
            'agency_name' => 'Brightside Creative',
        ], $overrides);
    }

    public function test_a_staff_invite_founds_a_new_agency_owned_by_the_new_user(): void
    {
        $invite = Invite::factory()->create();

        $response = $this->postJson('/api/register', $this->body(['invite_token' => $invite->token]))
            ->assertCreated()
            ->assertJsonPath('token_type', 'Bearer')
            ->assertJsonPath('user.email', 'new@example.test')
            ->assertJsonPath('user.is_staff', false);

        $this->assertExactKeys(['access_token', 'token_type', 'user'], $response);

        $user = User::where('email', 'new@example.test')->firstOrFail();
        $agency = Agency::sole();
        $this->assertSame('Brightside Creative', $agency->name);
        $this->assertSame('brightside-creative', $agency->slug);
        $this->assertSame(AgencyRole::Owner, $agency->roleOf($user));
        $this->assertSame(1, $invite->fresh()->uses);

        $this->withToken($response->json('access_token'))->getJson('/api/agencies')
            ->assertOk()
            ->assertJsonPath('0.slug', 'brightside-creative')
            ->assertJsonPath('0.role', 'owner');
    }

    public function test_a_staff_invite_needs_an_agency_name(): void
    {
        $invite = Invite::factory()->create();

        $this->postJson('/api/register', $this->body(['invite_token' => $invite->token, 'agency_name' => '']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('agency_name');

        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseCount('agencies', 0);
    }

    public function test_an_agency_invite_joins_that_agency_with_its_role_and_founds_nothing(): void
    {
        $agency = $this->agency();
        $invite = Invite::factory()->forAgency($agency, AgencyRole::Admin)->create();

        // `agency_name` is neither needed nor used.
        $this->postJson('/api/register', $this->body(['invite_token' => $invite->token, 'agency_name' => null]))
            ->assertCreated();

        $user = User::where('email', 'new@example.test')->firstOrFail();
        $this->assertSame(AgencyRole::Admin, $agency->roleOf($user));
        $this->assertDatabaseCount('agencies', 1);
        $this->assertSame(1, $invite->fresh()->uses);
    }

    public function test_two_agencies_with_the_same_name_get_different_slugs(): void
    {
        $this->agency(['name' => 'Brightside Creative']);
        $invite = Invite::factory()->create();

        $this->postJson('/api/register', $this->body(['invite_token' => $invite->token]))->assertCreated();

        $this->assertEqualsCanonicalizing(['brightside-creative', 'brightside-creative-2'], Agency::pluck('slug')->all());
    }

    public function test_open_sign_up_founds_an_agency_without_an_invite(): void
    {
        config(['app.registration_open' => true]);

        $this->postJson('/api/register', $this->body())->assertCreated();

        $this->assertSame(AgencyRole::Owner, Agency::sole()->roleOf(User::sole()));

        $this->postJson('/api/register', $this->body(['email' => 'second@example.test', 'agency_name' => '']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('agency_name');
    }

    public function test_without_an_invite_token_registration_is_forbidden(): void
    {
        $this->postJson('/api/register', $this->body())
            ->assertForbidden()
            ->assertExactJson(['message' => RegisterRequest::NO_INVITE_MESSAGE]);

        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseCount('agencies', 0);
    }

    public function test_an_unusable_invite_is_a_422_on_invite_token(): void
    {
        $cases = [
            'unknown' => 'not-a-real-token',
            'expired' => Invite::factory()->expired()->create()->token,
            'revoked' => Invite::factory()->revoked()->create()->token,
            'used up' => Invite::factory()->usedUp()->create()->token,
        ];

        foreach ($cases as $token) {
            $this->postJson('/api/register', $this->body(['invite_token' => $token]))
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['invite_token' => UsableInviteToken::MESSAGE]);
        }

        $this->assertDatabaseCount('users', 0);
    }

    public function test_a_single_use_invite_works_once(): void
    {
        $invite = Invite::factory()->create();

        $this->postJson('/api/register', $this->body(['invite_token' => $invite->token]))->assertCreated();
        $this->postJson('/api/register', $this->body(['invite_token' => $invite->token, 'email' => 'second@example.test']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('invite_token');

        $this->assertSame(1, $invite->fresh()->uses);
    }

    public function test_a_multi_use_invite_counts_each_use(): void
    {
        $invite = Invite::factory()->create(['max_uses' => 2]);

        $this->postJson('/api/register', $this->body(['invite_token' => $invite->token]))->assertCreated();
        $this->postJson('/api/register', $this->body(['invite_token' => $invite->token, 'email' => 'second@example.test']))->assertCreated();

        $this->assertSame(2, $invite->fresh()->uses);
        $this->assertSame('used', $invite->fresh()->status()->value);
    }

    public function test_an_existing_email_is_a_422_on_email(): void
    {
        User::factory()->create(['email' => 'new@example.test']);
        $invite = Invite::factory()->create();

        $this->postJson('/api/register', $this->body(['invite_token' => $invite->token]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email' => RegisterRequest::EMAIL_TAKEN_MESSAGE]);

        $this->assertSame(0, $invite->fresh()->uses);
    }

    public function test_an_invite_for_an_email_only_accepts_that_email(): void
    {
        $invite = Invite::factory()->create(['email' => 'Invited@Example.test']);

        $this->postJson('/api/register', $this->body(['invite_token' => $invite->token, 'email' => 'other@example.test']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email' => AuthController::INVITE_EMAIL_MISMATCH_MESSAGE]);

        $this->postJson('/api/register', $this->body(['invite_token' => $invite->token, 'email' => 'invited@example.test']))
            ->assertCreated();
    }

    public function test_the_password_needs_ten_characters_and_a_confirmation(): void
    {
        $invite = Invite::factory()->create();

        $this->postJson('/api/register', $this->body(['invite_token' => $invite->token, 'password' => 'short', 'password_confirmation' => 'short']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('password');

        $this->postJson('/api/register', $this->body(['invite_token' => $invite->token, 'password_confirmation' => 'something-else']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('password');

        $this->assertSame(0, $invite->fresh()->uses);
    }
}

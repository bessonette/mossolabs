<?php

namespace Tests\Feature\Auth;

use App\Enums\Role;
use App\Http\Controllers\Api\AuthController;
use App\Http\Requests\Auth\RegisterRequest;
use App\Models\Invite;
use App\Models\User;
use App\Rules\UsableInviteToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** POST /register: invite-only sign-up. */
class RegisterTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const PASSWORD = 'a-good-password';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedRoles();
    }

    private function body(array $overrides = []): array
    {
        return array_merge([
            'name' => 'New Person',
            'email' => 'new@example.test',
            'password' => self::PASSWORD,
            'password_confirmation' => self::PASSWORD,
        ], $overrides);
    }

    public function test_registering_with_an_invite_creates_the_user_with_its_role(): void
    {
        $invite = Invite::factory()->role(Role::Admin)->create();

        $response = $this->postJson('/api/register', $this->body(['invite_token' => $invite->token]))
            ->assertCreated()
            ->assertJsonPath('token_type', 'Bearer')
            ->assertJsonPath('user.email', 'new@example.test')
            ->assertJsonPath('user.roles', ['admin'])
            ->assertJsonPath('user.is_staff', false);

        $this->assertExactKeys(['access_token', 'token_type', 'user'], $response);

        $user = User::where('email', 'new@example.test')->firstOrFail();
        $this->assertTrue($user->hasRole('admin'));
        $this->assertSame(1, $invite->fresh()->uses);

        $this->withToken($response->json('access_token'))->getJson('/api/user')->assertOk();
    }

    public function test_without_an_invite_token_registration_is_forbidden(): void
    {
        $this->postJson('/api/register', $this->body())
            ->assertForbidden()
            ->assertExactJson(['message' => RegisterRequest::NO_INVITE_MESSAGE]);

        $this->assertDatabaseCount('users', 0);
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

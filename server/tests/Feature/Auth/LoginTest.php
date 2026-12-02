<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Database\Factories\UserFactory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** POST /login, POST /logout. */
class LoginTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    public function test_login_returns_a_bearer_token_and_the_user(): void
    {
        $user = $this->adminUser(['email' => 'ana@example.test']);

        $response = $this->postJson('/api/login', ['email' => 'ana@example.test', 'password' => UserFactory::PASSWORD])
            ->assertOk()
            ->assertJsonPath('token_type', 'Bearer')
            ->assertJsonPath('user.id', $user->id)
            ->assertJsonPath('user.is_staff', false)
            ->assertJsonPath('user.roles', ['admin']);

        $this->assertExactKeys(['access_token', 'token_type', 'user'], $response);
        $this->assertExactKeys(['id', 'name', 'email', 'is_staff', 'roles', 'created_at'], $response, 'user');
        $this->assertSame(1, $user->tokens()->count());

        $this->withToken($response->json('access_token'))
            ->getJson('/api/user')
            ->assertOk()
            ->assertJsonPath('email', 'ana@example.test');
    }

    public function test_wrong_credentials_are_a_422_on_email(): void
    {
        User::factory()->create(['email' => 'ana@example.test']);

        $this->postJson('/api/login', ['email' => 'ana@example.test', 'password' => 'wrong-password'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email' => 'The provided credentials are incorrect.']);

        $this->postJson('/api/login', ['email' => 'nobody@example.test', 'password' => UserFactory::PASSWORD])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email');
    }

    public function test_login_validates_its_input(): void
    {
        $this->postJson('/api/login', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email', 'password']);
    }

    public function test_login_drops_the_users_expired_tokens(): void
    {
        $user = User::factory()->create();
        $old = $user->createToken('auth_token')->accessToken;
        $old->forceFill(['created_at' => now()->subMinutes(config('sanctum.expiration') + 1)])->save();

        $this->postJson('/api/login', ['email' => $user->email, 'password' => UserFactory::PASSWORD])->assertOk();

        $this->assertModelMissing($old);
        $this->assertSame(1, $user->tokens()->count());
    }

    public function test_login_is_rate_limited_per_ip(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->postJson('/api/login', ['email' => 'x@example.test', 'password' => 'nope'])->assertUnprocessable();
        }

        $this->postJson('/api/login', ['email' => 'x@example.test', 'password' => 'nope'])->assertTooManyRequests();
    }

    public function test_logout_revokes_only_the_token_used(): void
    {
        $user = User::factory()->create();
        $token = $this->tokenFor($user);
        $other = $this->tokenFor($user);

        $this->withToken($token)->postJson('/api/logout')
            ->assertOk()
            ->assertExactJson(['message' => 'Logged out.']);

        $this->forgetAuth();
        $this->withToken($token)->getJson('/api/user')->assertUnauthorized();

        $this->forgetAuth();
        $this->withToken($other)->getJson('/api/user')->assertOk();
    }

    public function test_logout_needs_a_token(): void
    {
        $this->postJson('/api/logout')->assertUnauthorized();
    }
}

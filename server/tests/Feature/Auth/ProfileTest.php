<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Database\Factories\UserFactory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** GET|PUT /user, PUT /user/password. */
class ProfileTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const NEW_PASSWORD = 'a-new-password';

    public function test_get_user_returns_the_caller(): void
    {
        $user = $this->memberUser(['name' => 'Ana']);
        Sanctum::actingAs($user);

        $response = $this->getJson('/api/user')
            ->assertOk()
            ->assertJsonPath('id', $user->id)
            ->assertJsonPath('name', 'Ana')
            ->assertJsonPath('is_staff', false)
            ->assertJsonPath('roles', ['member']);

        $this->assertExactKeys(['id', 'name', 'email', 'is_staff', 'roles', 'created_at'], $response);
    }

    public function test_staff_see_their_flag(): void
    {
        Sanctum::actingAs($this->staffUser());

        $this->getJson('/api/user')->assertOk()->assertJsonPath('is_staff', true)->assertJsonPath('roles', []);
    }

    public function test_the_account_endpoints_need_a_token(): void
    {
        $this->getJson('/api/user')->assertUnauthorized();
        $this->putJson('/api/user', ['name' => 'X', 'email' => 'x@example.test'])->assertUnauthorized();
        $this->putJson('/api/user/password', [])->assertUnauthorized();
    }

    public function test_update_changes_name_and_email_and_is_logged(): void
    {
        $user = User::factory()->create(['name' => 'Ana', 'email' => 'ana@example.test']);
        Sanctum::actingAs($user);

        $this->putJson('/api/user', ['name' => 'Ana Lima', 'email' => 'ana.lima@example.test'])
            ->assertOk()
            ->assertJsonPath('name', 'Ana Lima')
            ->assertJsonPath('email', 'ana.lima@example.test');

        $entry = Activity::query()->forSubject($user)->where('event', 'updated')->sole();
        $this->assertSame(['name' => 'Ana Lima', 'email' => 'ana.lima@example.test'], $entry->attribute_changes['attributes']);
        $this->assertSame($user->id, $entry->causer_id);
    }

    public function test_update_keeps_emails_unique_but_allows_your_own(): void
    {
        User::factory()->create(['email' => 'taken@example.test']);
        $user = User::factory()->create(['email' => 'ana@example.test']);
        Sanctum::actingAs($user);

        $this->putJson('/api/user', ['name' => 'Ana', 'email' => 'taken@example.test'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email');

        $this->putJson('/api/user', ['name' => 'Ana', 'email' => 'ana@example.test'])->assertOk();
    }

    public function test_password_change_needs_the_current_password(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $this->putJson('/api/user/password', [
            'current_password' => 'not-my-password',
            'password' => self::NEW_PASSWORD,
            'password_confirmation' => self::NEW_PASSWORD,
        ])->assertUnprocessable()->assertJsonValidationErrors('current_password');

        $this->assertTrue(Hash::check(UserFactory::PASSWORD, $user->fresh()->password));
    }

    public function test_password_change_keeps_this_token_and_revokes_the_others(): void
    {
        $user = User::factory()->create();
        $current = $this->tokenFor($user);
        $other = $this->tokenFor($user);

        $this->withToken($current)->putJson('/api/user/password', [
            'current_password' => UserFactory::PASSWORD,
            'password' => self::NEW_PASSWORD,
            'password_confirmation' => self::NEW_PASSWORD,
        ])->assertOk()->assertJsonStructure(['message']);

        $this->assertTrue(Hash::check(self::NEW_PASSWORD, $user->fresh()->password));
        $this->assertSame(1, $user->tokens()->count());

        $this->forgetAuth();
        $this->withToken($current)->getJson('/api/user')->assertOk();
        $this->forgetAuth();
        $this->withToken($other)->getJson('/api/user')->assertUnauthorized();
    }

    public function test_password_change_validates_the_new_password(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->putJson('/api/user/password', [
            'current_password' => UserFactory::PASSWORD,
            'password' => 'short',
            'password_confirmation' => 'short',
        ])->assertUnprocessable()->assertJsonValidationErrors('password');

        $this->putJson('/api/user/password', [
            'current_password' => UserFactory::PASSWORD,
            'password' => UserFactory::PASSWORD,
            'password_confirmation' => UserFactory::PASSWORD,
        ])->assertUnprocessable()->assertJsonValidationErrors('password');
    }
}

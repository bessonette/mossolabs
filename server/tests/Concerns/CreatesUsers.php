<?php

namespace Tests\Concerns;

use App\Models\User;
use Database\Seeders\RolesSeeder;

/**
 * Users in each of the app's shapes. Factory users' password is
 * UserFactory::PASSWORD. For a request as a user use Sanctum::actingAs($user), or
 * withToken($this->tokenFor($user)) when the test needs a real token row.
 */
trait CreatesUsers
{
    protected function seedRoles(): void
    {
        $this->seed(RolesSeeder::class);
    }

    protected function staffUser(array $attributes = []): User
    {
        return User::factory()->staff()->create($attributes);
    }

    protected function adminUser(array $attributes = []): User
    {
        return User::factory()->admin()->create($attributes);
    }

    protected function memberUser(array $attributes = []): User
    {
        return User::factory()->member()->create($attributes);
    }

    protected function tokenFor(User $user): string
    {
        return $user->createToken('test')->plainTextToken;
    }

    /** Forget the resolved guard user so the next request authenticates from scratch. */
    protected function forgetAuth(): void
    {
        $this->app['auth']->forgetGuards();
    }
}

<?php

namespace Tests\Concerns;

use App\Enums\AgencyRole;
use App\Models\Agency;
use App\Models\User;
use App\Models\Workspace;

/**
 * Users, agencies and memberships in each of the app's shapes. Factory users' password is
 * UserFactory::PASSWORD. Builder records come straight from their factories:
 * Template::factory()->for($workspace)->create(). For a request as a user use Sanctum::actingAs($user), or
 * withToken($this->tokenFor($user)) when the test needs a real token row.
 */
trait CreatesUsers
{
    protected function staffUser(array $attributes = []): User
    {
        return User::factory()->staff()->create($attributes);
    }

    protected function agency(array $attributes = []): Agency
    {
        return Agency::factory()->create($attributes);
    }

    /** A new user who belongs to $agency with $role. */
    protected function memberOf(Agency $agency, AgencyRole $role = AgencyRole::Member, array $attributes = []): User
    {
        $user = User::factory()->create($attributes);
        $agency->addMember($user, $role);

        return $user;
    }

    protected function ownerOf(Agency $agency, array $attributes = []): User
    {
        return $this->memberOf($agency, AgencyRole::Owner, $attributes);
    }

    protected function adminOf(Agency $agency, array $attributes = []): User
    {
        return $this->memberOf($agency, AgencyRole::Admin, $attributes);
    }

    protected function workspaceIn(Agency $agency, array $attributes = []): Workspace
    {
        return Workspace::factory()->for($agency)->create($attributes);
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

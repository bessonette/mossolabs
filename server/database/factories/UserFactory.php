<?php

namespace Database\Factories;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Role as RoleModel;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    /** Every factory user's password (the login form wants 10+ characters). */
    public const PASSWORD = 'passwordpassword';

    /**
     * The current password being used by the factory.
     */
    protected static ?string $password;

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'email_verified_at' => now(),
            'password' => static::$password ??= Hash::make(self::PASSWORD),
            'remember_token' => Str::random(10),
            'is_staff' => false,
        ];
    }

    /** A staff user (global `is_staff`; no role needed). */
    public function staff(): static
    {
        return $this->state(fn (array $attributes) => ['is_staff' => true]);
    }

    /** Grant $role after creating (creates the role row if RolesSeeder hasn't run). */
    public function withRole(Role $role): static
    {
        return $this->afterCreating(fn (User $user) => $user->assignRole(RoleModel::findOrCreate($role->value, 'web')));
    }

    public function admin(): static
    {
        return $this->withRole(Role::Admin);
    }

    public function member(): static
    {
        return $this->withRole(Role::Member);
    }

    /**
     * Indicate that the model's email address should be unverified.
     */
    public function unverified(): static
    {
        return $this->state(fn (array $attributes) => [
            'email_verified_at' => null,
        ]);
    }
}

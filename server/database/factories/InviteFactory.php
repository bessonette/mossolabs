<?php

namespace Database\Factories;

use App\Enums\Role;
use App\Models\Invite;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Invite>
 */
class InviteFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'email' => null,
            'role' => Role::Member->value,
            'max_uses' => 1,
            'expires_at' => now()->addDays(Invite::DEFAULT_DAYS),
        ];
    }

    public function role(Role $role): static
    {
        return $this->state(fn (array $attributes) => ['role' => $role->value]);
    }

    public function expired(): static
    {
        return $this->state(fn (array $attributes) => ['expires_at' => now()->subMinute()]);
    }

    public function revoked(): static
    {
        return $this->afterCreating(fn (Invite $invite) => $invite->forceFill(['revoked_at' => now()])->save());
    }

    public function usedUp(): static
    {
        return $this->afterCreating(fn (Invite $invite) => $invite->forceFill(['uses' => $invite->max_uses])->save());
    }
}

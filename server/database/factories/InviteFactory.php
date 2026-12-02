<?php

namespace Database\Factories;

use App\Enums\AgencyRole;
use App\Models\Agency;
use App\Models\Invite;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * A staff invite by default (no agency: whoever uses it founds one).
 *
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
            'agency_id' => null,
            'role' => null,
            'max_uses' => 1,
            'expires_at' => now()->addDays(Invite::DEFAULT_DAYS),
        ];
    }

    /** An invite to join $agency (the default is a staff invite, which founds a new agency). */
    public function forAgency(Agency $agency, AgencyRole $role = AgencyRole::Member): static
    {
        return $this->state(fn (array $attributes) => ['agency_id' => $agency->id, 'role' => $role]);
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

<?php

namespace Database\Factories;

use App\Models\Agency;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * An agency with no members. Add people with `$agency->addMember($user, AgencyRole::Owner)`
 * (tests: CreatesUsers::memberOf()).
 *
 * @extends Factory<Agency>
 */
class AgencyFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->unique()->company(),
            // In its trial, like a newly founded agency. `lapsed()` for one whose trial is over.
            'trial_ends_at' => now()->addDays(14),
        ];
    }

    public function lapsed(): static
    {
        return $this->state(['trial_ends_at' => now()->subDay()]);
    }
}

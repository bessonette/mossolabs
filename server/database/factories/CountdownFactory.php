<?php

namespace Database\Factories;

use App\Enums\CountdownAfter;
use App\Enums\CountdownMode;
use App\Models\Countdown;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * A deadline a week away; `->evergreen()` for 15 minutes from each visitor's first view.
 *
 * @extends Factory<Countdown>
 */
class CountdownFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'workspace_id' => Workspace::factory(),
            'name' => ucfirst(fake()->unique()->words(2, true)),
            'mode' => CountdownMode::Deadline,
            'ends_at' => now()->addWeek()->startOfHour(),
            'timezone' => 'UTC',
            'after' => CountdownAfter::Zero,
        ];
    }

    public function evergreen(int $seconds = 900): static
    {
        return $this->state(['mode' => CountdownMode::Evergreen, 'ends_at' => null, 'duration' => $seconds]);
    }
}

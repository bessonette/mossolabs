<?php

namespace Database\Factories;

use App\Enums\GoalFormat;
use App\Models\Goal;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Goal>
 */
class GoalFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'workspace_id' => Workspace::factory(),
            'name' => ucfirst(fake()->unique()->words(2, true)),
            'current' => 1240,
            'target' => 5000,
            'format' => GoalFormat::Number,
        ];
    }
}

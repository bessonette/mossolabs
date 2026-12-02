<?php

namespace Database\Factories;

use App\Enums\ProjectStatus;
use App\Models\Project;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Project>
 */
class ProjectFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'name' => ucfirst(fake()->words(3, true)),
            'description' => fake()->optional(0.7)->sentence(12),
            'status' => fake()->randomElement(ProjectStatus::cases()),
        ];
    }

    public function status(ProjectStatus $status): static
    {
        return $this->state(fn (array $attributes) => ['status' => $status]);
    }
}

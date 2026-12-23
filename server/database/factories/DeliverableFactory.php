<?php

namespace Database\Factories;

use App\Models\Deliverable;
use App\Models\Project;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * `Deliverable::factory()->for($project)->create()`.
 *
 * @extends Factory<Deliverable>
 */
class DeliverableFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'project_id' => Project::factory(),
            'name' => ucfirst(fake()->unique()->words(2, true)),
            'kind' => 'email',
        ];
    }
}

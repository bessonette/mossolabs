<?php

namespace Database\Factories;

use App\Models\Agency;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * `Workspace::factory()->for($agency)->create()`; without `for()` it gets a new agency.
 *
 * @extends Factory<Workspace>
 */
class WorkspaceFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'agency_id' => Agency::factory(),
            'name' => fake()->unique()->company(),
        ];
    }
}

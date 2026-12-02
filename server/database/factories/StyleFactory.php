<?php

namespace Database\Factories;

use App\Models\Style;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * An overlay: `Style::factory()->for($workspace)->create()`. The brand style is
 * `$workspace->brand()`.
 *
 * @extends Factory<Style>
 */
class StyleFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'workspace_id' => Workspace::factory(),
            'name' => ucfirst(fake()->unique()->words(2, true)),
            'settings' => [],
        ];
    }
}

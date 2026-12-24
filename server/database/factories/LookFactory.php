<?php

namespace Database\Factories;

use App\Enums\LookKind;
use App\Models\Look;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * `Look::factory()->for($workspace)->create()`: a countdown look with tiles.
 *
 * @extends Factory<Look>
 */
class LookFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'workspace_id' => Workspace::factory(),
            'kind' => LookKind::Countdown,
            'name' => ucfirst(fake()->unique()->words(2, true)),
            'settings' => ['layout' => 'digits', 'background' => '#ffffff', 'color' => '#c8102e', 'split' => true, 'radius' => 4],
        ];
    }
}

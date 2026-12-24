<?php

namespace Database\Factories;

use App\Models\Doc;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * `Doc::factory()->for($workspace)->create()`.
 *
 * @extends Factory<Doc>
 */
class DocFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'workspace_id' => Workspace::factory(),
            'title' => ucfirst(fake()->unique()->words(3, true)),
            'body' => "## Notes\n\n".fake()->paragraph(),
        ];
    }
}

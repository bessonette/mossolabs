<?php

namespace Database\Factories;

use App\Models\Block;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * `Block::factory()->for($workspace)->create()`; the slug comes from the name.
 *
 * @extends Factory<Block>
 */
class BlockFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'workspace_id' => Workspace::factory(),
            'name' => ucfirst(fake()->unique()->words(2, true)),
            'mjml' => '<mj-section><mj-column><mj-text>Block</mj-text></mj-column></mj-section>',
        ];
    }
}

<?php

namespace Database\Factories;

use App\Models\Asset;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * A row only (no files): `Asset::factory()->for($workspace)->create(['name' => 'hero.png'])`.
 * Tests that need the files upload through the API.
 *
 * @extends Factory<Asset>
 */
class AssetFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'workspace_id' => Workspace::factory(),
            'name' => fake()->unique()->slug(2).'.png',
            'public_id' => Str::random(40),
            'mime' => 'image/png',
            'size' => 1024,
            'width' => 600,
            'height' => 300,
        ];
    }
}

<?php

namespace Database\Factories;

use App\Models\Font;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * `Font::factory()->for($workspace)->create()`: a font record. Its file is the caller's to put
 * on the disk (`Font::disk()->put($font->path(), …)`), as FontStore does.
 *
 * @extends Factory<Font>
 */
class FontFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'workspace_id' => Workspace::factory(),
            'name' => 'Brand Display',
            'weight' => 400,
            'format' => 'ttf',
            'size' => 61400,
            'licence_confirmed_at' => now(),
        ];
    }
}

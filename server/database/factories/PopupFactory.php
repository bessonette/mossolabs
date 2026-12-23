<?php

namespace Database\Factories;

use App\Enums\PopupKind;
use App\Models\Popup;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * `Popup::factory()->for($workspace)->create()`.
 *
 * @extends Factory<Popup>
 */
class PopupFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'workspace_id' => Workspace::factory(),
            'name' => ucfirst(fake()->unique()->words(3, true)),
            'kind' => PopupKind::Modal,
            'data' => [
                'root' => ['props' => []],
                'content' => [['type' => 'Heading', 'props' => ['id' => 'Heading-1', 'text' => 'Hello', 'level' => 'h2']]],
            ],
        ];
    }
}

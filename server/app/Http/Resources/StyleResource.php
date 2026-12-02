<?php

namespace App\Http\Resources;

use App\Models\Style;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A workspace's brand style (`is_base`) or one of its overlays. `settings` holds only the
 * keys that are set; sizes are in px. `css` is hand-written CSS added after the generated
 * rules.
 *
 * @mixin Style
 */
class StyleResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   is_base: bool,
     *   settings: array{
     *     colors?: array{background?: string, surface?: string, text?: string, muted?: string, primary?: string, on_primary?: string, link?: string},
     *     fonts?: array{body?: string, heading?: string, web?: array<array{name: string, url: string}>},
     *     type?: array{base_size?: int, line_height?: float, h1?: int, h2?: int, h3?: int},
     *     button?: array{radius?: int},
     *     layout?: array{width?: int, gutter?: int},
     *     custom?: array<array{name: string, value: string}>,
     *   },
     *   css: string,
     *   created_at: string,
     *   updated_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'is_base' => $this->is_base,
            // An object even when empty ({} not []).
            'settings' => (object) $this->settings,
            'css' => $this->css ?? '',
            'created_at' => $this->created_at?->toJSON(),
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}

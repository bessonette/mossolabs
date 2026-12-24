<?php

namespace App\Http\Resources;

use App\Models\Font;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A client's font: `family` is how a pop-up's CSS names it (`Mosso F{id}`), `key` how an email
 * image's look does (`u:{id}`), `url` where sites load it from (public, as any web font is: its
 * WOFF2 copy once made, of `web_size` bytes, else the original),
 * `used_by` what deleting it changes (each falls back to its next font).
 *
 * @mixin Font
 */
class FontResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   weight: int,
     *   format: 'ttf'|'otf',
     *   size: int,
     *   web_size: ?int,
     *   family: string,
     *   key: string,
     *   url: string,
     *   licence_confirmed_by: array{id: int, name: string}|null,
     *   licence_confirmed_at: string,
     *   used_by: array{popups: array<array{id: int, name: string, live: bool}>, countdowns: array<array{id: int, name: string}>, goals: array<array{id: int, name: string}>},
     *   created_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'weight' => $this->weight,
            'format' => $this->format,
            'size' => $this->size,
            'web_size' => $this->web_size,
            'family' => $this->resource->family(),
            'key' => $this->resource->key(),
            'url' => $this->resource->url(),
            'licence_confirmed_by' => $this->confirmedBy ? ['id' => $this->confirmedBy->id, 'name' => $this->confirmedBy->name] : null,
            'licence_confirmed_at' => $this->licence_confirmed_at->toJSON(),
            'used_by' => $this->resource->usedBy,
            'created_at' => $this->created_at?->toJSON(),
        ];
    }
}

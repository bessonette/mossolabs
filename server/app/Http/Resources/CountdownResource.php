<?php

namespace App\Http\Resources;

use App\Enums\CountdownAfter;
use App\Enums\CountdownMode;
use App\Models\Countdown;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A countdown, with the pop-ups that use it (`used_by`; `live` when a live pop-up shows it,
 * which makes changing its timing a manager's) and its email image: `gif` (the whole look),
 * `gif_url` (what an exported email loads; counted), `preview_gif_url` (banded, not counted:
 * the editor's preview, a test send), both null for an evergreen countdown, which an email
 * cannot show. `opens_30d`: opens in emails in the last 30 days (managers' edits once above 0).
 *
 * @mixin Countdown
 */
class CountdownResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   mode: CountdownMode,
     *   ends_at: ?string,
     *   timezone: string,
     *   duration: ?int,
     *   after: CountdownAfter,
     *   ended_text: ?string,
     *   slug: string,
     *   gif: array{width: int, font: 'sans'|'serif'|'mono'|'lato'|'lato-black'|'archivo-black'|'anton'|'bebas-neue'|'fjalla-one'|'alfa-slab-one'|'abril-fatface'|'space-mono', units: 'dhms'|'dhm'|'hms'|'ms', background: string, color: string, label_color: string, labels: array{d: string, h: string, m: string, s: string}|null, layout: 'plain'|'units'|'digits', tile: string, split: bool, radius: int, border: ?string, shadow: bool, separator: 'colon'|'none', gap: ?int, digit_gap: int},
     *   gif_url: ?string,
     *   preview_gif_url: ?string,
     *   opens_30d: int,
     *   used_by: array<array{id: int, name: string, live: bool}>,
     *   created_at: string,
     *   updated_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        $deadline = $this->mode === CountdownMode::Deadline;

        return [
            'id' => $this->id,
            'name' => $this->name,
            'mode' => $this->mode,
            'ends_at' => $this->ends_at?->toJSON(),
            'timezone' => $this->timezone,
            'duration' => $this->duration,
            'after' => $this->after,
            'ended_text' => $this->ended_text,
            'slug' => $this->slug,
            'gif' => Countdown::gifLook($this->gif),
            'gif_url' => $deadline ? route('countdown.image', $this->public_id) : null,
            'preview_gif_url' => $deadline ? route('countdown.image', [$this->public_id, 'preview' => 1]) : null,
            'opens_30d' => (int) ($this->opens_30d ?? 0),
            'used_by' => $this->resource->usedBy,
            'created_at' => $this->created_at?->toJSON(),
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}

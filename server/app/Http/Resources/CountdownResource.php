<?php

namespace App\Http\Resources;

use App\Enums\CountdownAfter;
use App\Enums\CountdownMode;
use App\Models\Countdown;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A countdown, with the pop-ups that use it (`used_by`; `live` when a live pop-up shows it,
 * which makes changing its timing a manager's).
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
     *   used_by: array<array{id: int, name: string, live: bool}>,
     *   created_at: string,
     *   updated_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'mode' => $this->mode,
            'ends_at' => $this->ends_at?->toJSON(),
            'timezone' => $this->timezone,
            'duration' => $this->duration,
            'after' => $this->after,
            'ended_text' => $this->ended_text,
            'used_by' => $this->resource->usedBy,
            'created_at' => $this->created_at?->toJSON(),
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}

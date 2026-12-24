<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A pop-up's numbers over a range of days (PopupStats::series). */
class PopupStatsResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   days: int,
     *   from: string,
     *   to: string,
     *   totals: array{views: int, clicks: int, closes: int, submits: int},
     *   daily: array<array{day: string, views: int, clicks: int, closes: int, submits: int}>,
     * }
     */
    public function toArray(Request $request): array
    {
        return $this->resource;
    }
}

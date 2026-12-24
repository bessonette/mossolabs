<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** How many sign-ups a delete removed. */
class SubmissionsDeletedResource extends JsonResource
{
    /**
     * @scramble-return array{deleted: int}
     */
    public function toArray(Request $request): array
    {
        return $this->resource;
    }
}

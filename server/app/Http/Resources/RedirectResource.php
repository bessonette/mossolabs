<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Somewhere to send the browser (a Stripe page). */
class RedirectResource extends JsonResource
{
    /**
     * @scramble-return array{url: string}
     */
    public function toArray(Request $request): array
    {
        return ['url' => $this->resource];
    }
}

<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A client's sign-ups in numbers: `visible` (what the list shows), `held` (kept, but over the
 * plan's limit for their month, shown once the plan covers them), and the agency's month so
 * far against its `submissions` limit (null: unlimited).
 */
class SubmissionsOverviewResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   visible: int,
     *   held: int,
     *   month: array{used: int, limit: ?int},
     *   plan_name: ?string,
     * }
     */
    public function toArray(Request $request): array
    {
        return $this->resource;
    }
}

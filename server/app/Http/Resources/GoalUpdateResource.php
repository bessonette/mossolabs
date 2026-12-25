<?php

namespace App\Http\Resources;

use App\Models\GoalUpdate;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A change to a goal's numbers: through a client's link (`via: link`, `by` the link's name, kept
 * after it is turned off) or a restore in the app (`via: app`, `by` the person).
 *
 * @mixin GoalUpdate
 */
class GoalUpdateResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   via: 'link'|'app',
     *   by: ?string,
     *   current_before: int,
     *   current_after: int,
     *   supporters_before: ?int,
     *   supporters_after: ?int,
     *   created_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        $viaLink = $this->link_name !== null;

        return [
            'id' => $this->id,
            'via' => $viaLink ? 'link' : 'app',
            'by' => $viaLink ? $this->link_name : $this->user?->name,
            'current_before' => $this->current_before,
            'current_after' => $this->current_after,
            'supporters_before' => $this->supporters_before,
            'supporters_after' => $this->supporters_after,
            'created_at' => $this->created_at->toJSON(),
        ];
    }
}

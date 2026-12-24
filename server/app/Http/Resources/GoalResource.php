<?php

namespace App\Http\Resources;

use App\Enums\GoalFormat;
use App\Models\Goal;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A goal, with the pop-ups that use it (`used_by`; `live` when a live pop-up shows it): where it
 * is (`current`), where the bar starts (`start`) and runs to (`target`, then each `stretch`
 * target), its `milestones` by amount and its `supporters` (null: not counted).
 *
 * @mixin Goal
 */
class GoalResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   current: int,
     *   target: int,
     *   format: GoalFormat,
     *   currency: ?string,
     *   start: int,
     *   supporters: ?int,
     *   milestones: array<array{amount: int, label: string}>,
     *   stretch: list<int>,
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
            'current' => $this->current,
            'target' => $this->target,
            'format' => $this->format,
            'currency' => $this->currency,
            'start' => $this->start,
            'supporters' => $this->supporters,
            'milestones' => $this->milestones ?? [],
            'stretch' => $this->stretch ?? [],
            'used_by' => $this->resource->usedBy,
            'created_at' => $this->created_at?->toJSON(),
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}

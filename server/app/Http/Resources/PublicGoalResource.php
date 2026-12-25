<?php

namespace App\Http\Resources;

use App\Enums\GoalFormat;
use App\Models\GoalLink;
use App\Models\GoalUpdate;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * What a client's update link shows: the goal's numbers, whose it is, and the last changes (each
 * by a link's name, or by the agency for a restore). Nothing else about the agency or the client.
 *
 * @mixin GoalLink
 */
class PublicGoalResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   agency: string,
     *   client: string,
     *   link: array{name: string, expires_at: ?string},
     *   goal: array{name: string, current: int, target: int, start: int, stretch: list<int>, supporters: ?int, format: GoalFormat, currency: ?string},
     *   updates: array<array{by: string, current_before: int, current_after: int, supporters_before: ?int, supporters_after: ?int, created_at: string}>,
     * }
     */
    public function toArray(Request $request): array
    {
        $goal = $this->goal;
        $agency = $goal->workspace->agency->name;

        return [
            'agency' => $agency,
            'client' => $goal->workspace->name,
            'link' => ['name' => $this->name, 'expires_at' => $this->expires_at?->toJSON()],
            'goal' => [
                'name' => $goal->name,
                'current' => $goal->current,
                'target' => $goal->target,
                // So "of" follows the next stretch target past the first, as the site's does.
                'start' => $goal->start,
                'stretch' => $goal->stretch ?? [],
                'supporters' => $goal->supporters,
                'format' => $goal->format,
                'currency' => $goal->currency,
            ],
            'updates' => $goal->updates()->latest('id')->limit(10)->get()->map(fn (GoalUpdate $u) => [
                'by' => $u->link_name ?? $agency,
                'current_before' => $u->current_before,
                'current_after' => $u->current_after,
                'supporters_before' => $u->supporters_before,
                'supporters_after' => $u->supporters_after,
                'created_at' => $u->created_at->toJSON(),
            ])->all(),
        ];
    }
}

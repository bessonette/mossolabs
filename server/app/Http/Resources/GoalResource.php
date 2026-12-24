<?php

namespace App\Http\Resources;

use App\Enums\GoalFormat;
use App\Models\Goal;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A goal, with the pop-ups that use it (`used_by`; `live` when a live pop-up shows it): where it
 * is (`current`), where the bar starts (`start`) and runs to (`target`, then each `stretch`
 * target), its `milestones` by amount and its `supporters` (null: not counted). Its email image:
 * `slug` (MJML's `goal:slug`), `image` (the whole look), `image_url` (what an exported email
 * loads; counted), `preview_image_url` (banded, not counted: the editor's preview, a test send)
 * and `opens_30d` (opens in emails in the last 30 days; changing the look is a manager's once above 0).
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
     *   slug: string,
     *   image: array{width: int, shape: 'bar'|'segments'|'thermometer'|'ring', font: 'sans'|'serif'|'mono'|'lato'|'lato-black'|'archivo-black'|'anton'|'bebas-neue'|'fjalla-one'|'alfa-slab-one'|'abril-fatface'|'space-mono', background: string, fill: string, track: string, color: string, label_color: string, text: string, supporters_text: string, milestones: bool, height: int, radius: int, segments: int, length: int, size: int},
     *   image_url: string,
     *   preview_image_url: string,
     *   opens_30d: int,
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
            'slug' => $this->slug,
            'image' => Goal::imageLook($this->image),
            'image_url' => route('goal.image', $this->public_id),
            'preview_image_url' => route('goal.image', [$this->public_id, 'preview' => 1]),
            'opens_30d' => (int) ($this->opens_30d ?? 0),
            'used_by' => $this->resource->usedBy,
            'created_at' => $this->created_at?->toJSON(),
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}

<?php

namespace App\Http\Resources;

use App\Models\GoalLink;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A client's update link for a goal. `url` is the link itself and is present only in the answer
 * to its creation: only a hash of its secret is kept, so it cannot be read again.
 *
 * @mixin GoalLink
 */
class GoalLinkResource extends JsonResource
{
    private ?string $url = null;

    /** Only for the answer to a creation. */
    public function withUrl(string $url): static
    {
        $this->url = $url;

        return $this;
    }

    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   url: ?string,
     *   created_by: array{id: int, name: string}|null,
     *   expires_at: ?string,
     *   expired: bool,
     *   last_used_at: ?string,
     *   created_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'url' => $this->url,
            'created_by' => $this->creator ? ['id' => $this->creator->id, 'name' => $this->creator->name] : null,
            'expires_at' => $this->expires_at?->toJSON(),
            'expired' => $this->resource->hasExpired(),
            'last_used_at' => $this->last_used_at?->toJSON(),
            'created_at' => $this->created_at?->toJSON(),
        ];
    }
}

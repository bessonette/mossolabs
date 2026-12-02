<?php

namespace App\Http\Resources;

use App\Enums\ProjectStatus;
use App\Models\Project;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The example resource's response shape. Load `owner`.
 *
 * @mixin Project
 */
class ProjectResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   description: ?string,
     *   status: ProjectStatus,
     *   owner: array{id: int, name: string},
     *   created_at: string,
     *   updated_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'description' => $this->description,
            'status' => $this->status->value,
            'owner' => ['id' => $this->owner->id, 'name' => $this->owner->name],
            'created_at' => $this->created_at?->toJSON(),
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}

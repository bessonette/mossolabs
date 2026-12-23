<?php

namespace App\Http\Resources;

use App\Models\Workspace;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A client workspace. `slug` is what the URLs use. `member_ids` are the user ids of the
 * `member`-role people assigned to it (owners and admins see it without being listed).
 * `preview_data` are sample values for ESP tags, shown in the editor's previews only.
 * Load `users`.
 *
 * @mixin Workspace
 */
class WorkspaceResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   slug: string,
     *   member_ids: list<int>,
     *   image_base_url: ?string,
     *   preview_data: array<array{tag: string, value: string}>,
     *   created_at: string,
     *   updated_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'member_ids' => $this->users->modelKeys(),
            'image_base_url' => $this->image_base_url,
            'preview_data' => $this->preview_data,
            'created_at' => $this->created_at?->toJSON(),
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}

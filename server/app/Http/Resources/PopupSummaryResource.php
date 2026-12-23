<?php

namespace App\Http\Resources;

use App\Enums\PopupKind;
use App\Enums\PopupStatus;
use App\Models\Popup;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A pop-up in a list: everything but its document.
 *
 * @mixin Popup
 */
class PopupSummaryResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   kind: PopupKind,
     *   status: PopupStatus,
     *   version: int,
     *   published_at: ?string,
     *   created_at: string,
     *   updated_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'kind' => $this->kind,
            'status' => $this->status,
            'version' => $this->version,
            'published_at' => $this->published_at?->toJSON(),
            'created_at' => $this->created_at?->toJSON(),
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}

<?php

namespace App\Http\Resources;

use App\Enums\PopupKind;
use App\Enums\PopupStatus;
use App\Models\Popup;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A pop-up with its Puck document (`data`: `{root: {props}, content: [{type, props}]}`).
 *
 * @mixin Popup
 */
class PopupResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   kind: PopupKind,
     *   status: PopupStatus,
     *   data: array<string, mixed>,
     *   created_at: string,
     *   updated_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        // PHP decodes `{}` to `[]`: keep the root's props an object, as Puck expects.
        $data = $this->data;
        $data['root']['props'] = (object) ($data['root']['props'] ?? []);

        return [
            'id' => $this->id,
            'name' => $this->name,
            'kind' => $this->kind,
            'status' => $this->status,
            'data' => $data,
            'created_at' => $this->created_at?->toJSON(),
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}

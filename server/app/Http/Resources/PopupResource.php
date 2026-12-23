<?php

namespace App\Http\Resources;

use App\Enums\PopupDevices;
use App\Enums\PopupFrequency;
use App\Enums\PopupKind;
use App\Enums\PopupPages;
use App\Enums\PopupStatus;
use App\Enums\PopupTrigger;
use App\Models\Popup;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A pop-up with its Puck document (`data`: `{root: {props}, content: [{type, props}]}`) and
 * display rules. `version` counts publishes; `has_unpublished_changes` says the draft differs
 * from what is live (or paused).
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
     *   rules: array{trigger: PopupTrigger, delay: int, scroll: int, pages: PopupPages, paths: list<string>, devices: PopupDevices, frequency: PopupFrequency, frequency_days: int, starts_at: ?string, ends_at: ?string},
     *   version: int,
     *   published_at: ?string,
     *   published_by: array{id: int, name: string}|null,
     *   has_unpublished_changes: bool,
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
            'rules' => $this->rules,
            'version' => $this->version,
            'published_at' => $this->published_at?->toJSON(),
            'published_by' => $this->publisher ? ['id' => $this->publisher->id, 'name' => $this->publisher->name] : null,
            'has_unpublished_changes' => $this->hasUnpublishedChanges(),
            'created_at' => $this->created_at?->toJSON(),
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}

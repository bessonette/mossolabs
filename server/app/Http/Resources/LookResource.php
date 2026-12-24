<?php

namespace App\Http\Resources;

use App\Enums\LookKind;
use App\Models\Look;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A saved look: its kind and its settings, set keys only, in lib/looks' schema (the client fills
 * and guards the rest with `countdownStyle`).
 *
 * @mixin Look
 */
class LookResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   kind: LookKind,
     *   name: string,
     *   settings: array<string, mixed>,
     *   created_at: string,
     *   updated_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'kind' => $this->kind,
            'name' => $this->name,
            'settings' => (object) $this->settings,
            'created_at' => $this->created_at?->toJSON(),
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}

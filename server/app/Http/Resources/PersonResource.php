<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Someone work can be given to: a name and the id to send. No email, no role.
 *
 * @mixin User
 */
class PersonResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return ['id' => $this->id, 'name' => $this->name];
    }
}

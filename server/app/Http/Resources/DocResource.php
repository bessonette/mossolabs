<?php

namespace App\Http\Resources;

use App\Models\Doc;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A doc of a client's knowledge, with its Markdown `body`. Load `author` and `editor`.
 *
 * @mixin Doc
 */
class DocResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   title: string,
     *   body: string,
     *   created_at: string,
     *   created_by: array{id: int, name: string}|null,
     *   updated_at: string,
     *   updated_by: array{id: int, name: string}|null,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'body' => $this->body,
            'created_at' => $this->created_at?->toJSON(),
            'created_by' => $this->author?->only(['id', 'name']),
            'updated_at' => $this->updated_at?->toJSON(),
            'updated_by' => $this->editor?->only(['id', 'name']),
        ];
    }
}

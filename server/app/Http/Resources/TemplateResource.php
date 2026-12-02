<?php

namespace App\Http\Resources;

use App\Models\Template;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An email template with its MJML source, as written (blocks not resolved, styles not
 * applied). `style_id` is the overlay it wears on top of the brand style, if any.
 *
 * @mixin Template
 */
class TemplateResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   subject: ?string,
     *   preheader: ?string,
     *   style_id: ?int,
     *   mjml: string,
     *   created_at: string,
     *   updated_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'subject' => $this->subject,
            'preheader' => $this->preheader,
            'style_id' => $this->style_id,
            'mjml' => $this->mjml,
            'created_at' => $this->created_at?->toJSON(),
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}

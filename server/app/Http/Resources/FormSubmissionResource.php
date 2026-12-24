<?php

namespace App\Http\Resources;

use App\Models\FormSubmission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A sign-up from a pop-up's form. `fields` are the answers as they were asked (`type` is
 * `email`, `text`, `select`, `checkbox` or `consent`); `popup` is null once the pop-up is
 * deleted, and `popup_name` its name when the sign-up came in. `consent_text` is the
 * wording agreed to, when the form asked.
 *
 * @mixin FormSubmission
 */
class FormSubmissionResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   popup_id: ?int,
     *   popup_name: string,
     *   email: string,
     *   fields: array<array{id: string, type: string, label: string, value: string|bool}>,
     *   consent_text: ?string,
     *   consented_at: ?string,
     *   page: ?string,
     *   created_at: string,
     *   updated_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'popup_id' => $this->popup_id,
            'popup_name' => $this->popup_name,
            'email' => $this->email,
            'fields' => $this->fields,
            'consent_text' => $this->consent_text,
            'consented_at' => $this->consented_at?->toJSON(),
            'page' => $this->page,
            'created_at' => $this->created_at?->toJSON(),
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}

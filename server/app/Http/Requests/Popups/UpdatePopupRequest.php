<?php

namespace App\Http\Requests\Popups;

use App\Enums\PopupKind;
use App\Rules\PuckDocument;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** PATCH …/popups/{popup}. Send only what changes. */
class UpdatePopupRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // WorkspacePolicy::build, in the controller
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'kind' => ['sometimes', 'required', Rule::enum(PopupKind::class)],
            // The whole document, replaced.
            'data' => ['sometimes', 'required', 'array', new PuckDocument],
            ...PopupRules::display(),
        ];
    }
}

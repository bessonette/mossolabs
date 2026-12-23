<?php

namespace App\Http\Requests\Popups;

use App\Enums\PopupKind;
use App\Rules\PuckDocument;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** POST …/workspaces/{workspace}/popups. */
class StorePopupRequest extends FormRequest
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
            'name' => ['required', 'string', 'max:120'],
            'kind' => ['required', Rule::enum(PopupKind::class)],
            // A Puck document ({root, content}); none sent is an empty pop-up.
            'data' => ['nullable', 'array', new PuckDocument],
            ...PopupRules::display(),
        ];
    }
}

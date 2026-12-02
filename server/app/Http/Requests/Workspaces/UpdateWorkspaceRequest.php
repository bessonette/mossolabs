<?php

namespace App\Http\Requests\Workspaces;

use Illuminate\Foundation\Http\FormRequest;

/** PATCH /agencies/{agency}/workspaces/{workspace}. The slug never changes. */
class UpdateWorkspaceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // WorkspacePolicy::update, in the controller
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            // Where the client really hosts its images: exports turn `asset:hero.png` into
            // `{image_base_url}/hero.png`. Null to unset.
            'image_base_url' => ['sometimes', 'nullable', 'string', 'max:500', 'url:https', 'regex:/^[^<>"\'\s]*$/'],
        ];
    }
}

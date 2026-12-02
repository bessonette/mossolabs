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
            'name' => ['required', 'string', 'max:120'],
        ];
    }
}

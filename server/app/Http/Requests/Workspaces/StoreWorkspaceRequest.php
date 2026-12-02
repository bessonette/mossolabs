<?php

namespace App\Http\Requests\Workspaces;

use Illuminate\Foundation\Http\FormRequest;

/** POST /agencies/{agency}/workspaces. */
class StoreWorkspaceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // WorkspacePolicy::create, in the controller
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

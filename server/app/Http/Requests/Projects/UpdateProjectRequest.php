<?php

namespace App\Http\Requests\Projects;

use Illuminate\Foundation\Http\FormRequest;

/** PATCH …/projects/{project}. Send only what changes. */
class UpdateProjectRequest extends FormRequest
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
            'name' => ['sometimes', 'required', 'string', 'max:160'],
            ...ProjectRules::project($this->route('workspace')),
            ...ProjectRules::projectStatus(),
        ];
    }
}

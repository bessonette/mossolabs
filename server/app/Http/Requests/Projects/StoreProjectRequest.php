<?php

namespace App\Http\Requests\Projects;

use Illuminate\Foundation\Http\FormRequest;

/** POST …/workspaces/{workspace}/projects. The project with its deliverables and their tasks, in one go. */
class StoreProjectRequest extends FormRequest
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
            'name' => ['required', 'string', 'max:160'],
            ...ProjectRules::project($this->route('workspace')),
            ...ProjectRules::deliverables($this->route('workspace')),
        ];
    }
}

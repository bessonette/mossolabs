<?php

namespace App\Http\Requests\Projects;

use Illuminate\Foundation\Http\FormRequest;

/** POST …/projects/{project}/deliverables. */
class StoreDeliverableRequest extends FormRequest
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
            // The kind's default tasks; on unless false.
            'checklist' => ['sometimes', 'boolean'],
            ...ProjectRules::deliverable($this->route('workspace')),
        ];
    }
}

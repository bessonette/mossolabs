<?php

namespace App\Http\Requests\Projects;

use Illuminate\Foundation\Http\FormRequest;

/** PATCH …/deliverables/{deliverable}. Send only what changes. */
class UpdateDeliverableRequest extends FormRequest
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
            ...ProjectRules::deliverable($this->route('workspace')),
        ];
    }
}

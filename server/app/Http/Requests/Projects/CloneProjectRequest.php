<?php

namespace App\Http\Requests\Projects;

use Illuminate\Foundation\Http\FormRequest;

/** POST …/projects/{project}/clone. */
class CloneProjectRequest extends FormRequest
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
            'code' => ['sometimes', 'nullable', 'string', 'max:40'],
            // Every date of the copy is the original's moved by this many days.
            'shift_days' => ['sometimes', 'integer', 'between:-3660,3660'],
        ];
    }
}

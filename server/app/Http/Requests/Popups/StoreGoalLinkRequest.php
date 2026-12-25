<?php

namespace App\Http\Requests\Popups;

use Illuminate\Foundation\Http\FormRequest;

/** POST …/goals/{goal}/links: who the link is for, and when it ends (none: until turned off). */
class StoreGoalLinkRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // the controller authorizes against the workspace
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:80'],
            'expires_at' => ['nullable', 'date', 'after:now'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return ['expires_at.after' => 'Choose an end date in the future.'];
    }
}

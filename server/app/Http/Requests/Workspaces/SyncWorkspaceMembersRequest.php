<?php

namespace App\Http\Requests\Workspaces;

use App\Models\Agency;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** PUT /agencies/{agency}/workspaces/{workspace}/members. */
class SyncWorkspaceMembersRequest extends FormRequest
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
        /** @var Agency $agency */
        $agency = $this->route('agency');

        return [
            'user_ids' => ['present', 'array', 'max:1000'],
            // Only people who belong to THIS agency can be assigned.
            'user_ids.*' => ['integer', 'distinct', Rule::exists('agency_user', 'user_id')->where('agency_id', $agency->id)],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'user_ids.*.exists' => 'Only members of this agency can be assigned to a workspace.',
        ];
    }
}

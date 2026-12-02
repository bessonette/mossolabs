<?php

namespace App\Http\Requests\Agencies;

use App\Enums\AgencyRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** PATCH /agencies/{agency}/members/{user}. */
class UpdateMemberRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // AgencyPolicy::manageMembers + the owner rules, in the controller
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'role' => ['required', Rule::enum(AgencyRole::class)],
        ];
    }
}

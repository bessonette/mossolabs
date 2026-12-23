<?php

namespace App\Http\Requests\Billing;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** POST /staff/agencies/{agency}/grants. */
class StoreGrantRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // the `staff` middleware
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            // A plan to put the agency on (any plan, Scale included), or null to only raise limits.
            'plan' => ['nullable', 'string', Rule::in(array_keys(config('billing.plans'))), 'required_without:limits'],
            // Raise limits above the plan's.
            'limits' => ['nullable', 'array:workspaces,members,views', 'required_without:plan'],
            'limits.workspaces' => ['nullable', 'integer', 'between:1,10000'],
            'limits.members' => ['nullable', 'integer', 'between:1,10000'],
            // Views a month (metered; see config/billing.php `meters`).
            'limits.views' => ['nullable', 'integer', 'between:1,1000000000'],
            // Why: a comp, a custom deal, a longer trial. Shown to other staff.
            'note' => ['required', 'string', 'max:255'],
            // When it stops by itself. Null = until revoked.
            'ends_at' => ['nullable', 'date', 'after:now'],
        ];
    }
}

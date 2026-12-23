<?php

namespace App\Http\Requests\Billing;

use App\Enums\UsageInvoiceStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StaffUsageInvoiceIndexRequest extends FormRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            // Only these; default: held and failed, the ones waiting for staff.
            'status' => ['sometimes', Rule::enum(UsageInvoiceStatus::class)],
        ];
    }
}

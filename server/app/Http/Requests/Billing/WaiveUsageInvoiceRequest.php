<?php

namespace App\Http\Requests\Billing;

use Illuminate\Foundation\Http\FormRequest;

class WaiveUsageInvoiceRequest extends FormRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            // Why it is not charged, for the record.
            'note' => ['required', 'string', 'max:500'],
        ];
    }
}

<?php

namespace App\Http\Requests\Billing;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** POST /agencies/{agency}/billing/checkout. */
class CheckoutRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // AgencyPolicy::manageBilling, in the controller
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $purchasable = array_keys(array_filter(config('billing.plans'), fn ($plan) => $plan['prices'] !== []));

        return [
            'plan' => ['required', 'string', Rule::in($purchasable)],
            'interval' => ['required', 'string', Rule::in(['month', 'year'])],
        ];
    }
}

<?php

namespace App\Http\Requests\Tokens;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** POST /user/tokens. */
class StoreApiTokenRequest extends FormRequest
{
    public const LIFETIMES = [30, 90, 365];

    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:80'],
            // The slug of an agency you belong to: the token works there and nowhere else.
            'agency' => ['required', 'string', Rule::exists('agencies', 'slug')->whereIn('id', $this->user()->agencies()->pluck('agencies.id'))],
            'expires_in_days' => ['nullable', 'integer', Rule::in(self::LIFETIMES)],
        ];
    }

    public function messages(): array
    {
        return ['agency.exists' => 'Choose an agency you belong to.'];
    }
}

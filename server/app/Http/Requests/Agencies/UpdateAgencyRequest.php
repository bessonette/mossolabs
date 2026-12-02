<?php

namespace App\Http\Requests\Agencies;

use Illuminate\Foundation\Http\FormRequest;

/** PATCH /agencies/{agency}. The slug never changes. */
class UpdateAgencyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // AgencyPolicy::update, in the controller
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
        ];
    }
}

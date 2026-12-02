<?php

namespace App\Http\Requests\Staff;

use Illuminate\Foundation\Http\FormRequest;

/** GET /staff/users. The `staff` middleware already checked the caller. */
class StaffUserIndexRequest extends FormRequest
{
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
            // Case-insensitive match on the name or email.
            'q' => ['nullable', 'string', 'max:255'],
        ];
    }
}

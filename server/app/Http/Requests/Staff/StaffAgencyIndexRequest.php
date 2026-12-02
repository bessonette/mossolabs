<?php

namespace App\Http\Requests\Staff;

use Illuminate\Foundation\Http\FormRequest;

/** GET /staff/agencies. The `staff` middleware already checked the caller. */
class StaffAgencyIndexRequest extends FormRequest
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
            // Case-insensitive match on the agency name.
            'q' => ['nullable', 'string', 'max:255'],
        ];
    }
}

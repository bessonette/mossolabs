<?php

namespace App\Http\Requests\Popups;

use Illuminate\Foundation\Http\FormRequest;

/**
 * PUT /goal-link: the numbers a client sets through their link. Only the total and the supporter
 * count; the target, stretch targets and look stay the agency's.
 */
class GoalLinkUpdateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // the link in the Authorization header is checked by the controller
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'current' => ['required_without:supporters', 'integer', 'between:0,'.StoreGoalRequest::MAX],
            'supporters' => ['sometimes', 'nullable', 'integer', 'between:0,'.StoreGoalRequest::MAX],
        ];
    }

    /** @return array{current?: int, supporters?: int|null} */
    public function numbers(): array
    {
        return $this->safe()->only(['current', 'supporters']);
    }
}

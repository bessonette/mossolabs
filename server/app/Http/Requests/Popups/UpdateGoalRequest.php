<?php

namespace App\Http\Requests\Popups;

use App\Enums\GoalFormat;
use Illuminate\Validation\Rule;

/** PATCH …/goals/{goal}: send only what changes, often just `current`. The slug is fixed. */
class UpdateGoalRequest extends StoreGoalRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'current' => ['sometimes', 'required', 'integer', 'between:0,'.self::MAX],
            'target' => ['sometimes', 'required', 'integer', 'between:1,'.self::MAX],
            'format' => ['sometimes', 'required', Rule::enum(GoalFormat::class)],
            'currency' => ['sometimes', 'nullable', 'required_if:format,currency', 'string', 'regex:/^[A-Z]{3}$/'],
            'slug' => ['prohibited'],
            ...self::campaignRules(),
            ...self::imageRules($this->route('workspace')->id),
        ];
    }
}

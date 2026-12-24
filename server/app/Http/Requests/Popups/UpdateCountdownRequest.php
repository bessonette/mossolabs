<?php

namespace App\Http\Requests\Popups;

use App\Enums\CountdownAfter;
use App\Enums\CountdownMode;
use Illuminate\Validation\Rule;

/** PATCH …/countdowns/{countdown}: send only what changes (the rest is filled in from the countdown). The slug is fixed. */
class UpdateCountdownRequest extends StoreCountdownRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'mode' => ['sometimes', 'required', Rule::enum(CountdownMode::class)],
            'ends_at' => ['sometimes', 'nullable', 'required_if:mode,deadline', 'date'],
            'timezone' => ['sometimes', 'string', 'timezone:all_with_bc'],
            'duration' => ['sometimes', 'nullable', 'required_if:mode,evergreen', 'integer', 'between:60,'.self::MAX_DURATION],
            'after' => ['sometimes', 'required', Rule::enum(CountdownAfter::class)],
            'ended_text' => ['sometimes', 'nullable', 'required_if:after,text', 'string', 'max:120'],
            'slug' => ['prohibited'],
            ...self::gifRules($this->route('workspace')->id),
        ];
    }
}

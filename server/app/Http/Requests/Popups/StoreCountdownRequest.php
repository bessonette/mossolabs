<?php

namespace App\Http\Requests\Popups;

use App\Enums\CountdownAfter;
use App\Enums\CountdownMode;
use App\Models\Countdown;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * POST …/countdowns (and, through UpdateCountdownRequest, PATCH …/countdowns/{countdown}). A PATCH sends only what changes; it is
 * checked as the countdown would be after it (a deadline needs `ends_at`, an evergreen one a
 * `duration`, `after: text` an `ended_text`).
 */
class StoreCountdownRequest extends FormRequest
{
    /** Evergreen lengths: a minute to thirty days. */
    public const MAX_DURATION = 30 * 24 * 3600;

    public function authorize(): bool
    {
        return true; // WorkspacePolicy::build (and ::publish for a live one), in the controller
    }

    protected function prepareForValidation(): void
    {
        $countdown = $this->route('countdown');
        if ($countdown instanceof Countdown) {
            $current = [
                'name' => $countdown->name,
                'mode' => $countdown->mode->value,
                'ends_at' => $countdown->ends_at?->toJSON(),
                'timezone' => $countdown->timezone,
                'duration' => $countdown->duration,
                'after' => $countdown->after->value,
                'ended_text' => $countdown->ended_text,
            ];
            $this->merge([...$current, ...$this->only(array_keys($current))]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'mode' => ['required', Rule::enum(CountdownMode::class)],
            // When a deadline ends: ISO 8601 with a time zone.
            'ends_at' => ['nullable', 'required_if:mode,deadline', 'date'],
            // The zone the deadline was entered in, to show it back the same way.
            'timezone' => ['sometimes', 'string', 'timezone:all_with_bc'],
            // Evergreen: seconds from each visitor's first view, a minute to thirty days.
            'duration' => ['nullable', 'required_if:mode,evergreen', 'integer', 'between:60,'.self::MAX_DURATION],
            'after' => ['required', Rule::enum(CountdownAfter::class)],
            // Shown in place of the numbers when `after` is `text`.
            'ended_text' => ['nullable', 'required_if:after,text', 'string', 'max:120'],
        ];
    }

    /** Names in error messages. */
    public function attributes(): array
    {
        return ['ends_at' => 'end', 'ended_text' => 'text after the end'];
    }

    /**
     * What to save: only the fields of its mode (a deadline keeps no duration, and the reverse).
     *
     * @return array<string, mixed>
     */
    public function countdown(): array
    {
        $data = $this->validated();
        $deadline = $data['mode'] === CountdownMode::Deadline->value;

        return [
            ...$data,
            // In UTC: the datetime cast would keep the wall time and drop the offset.
            'ends_at' => $deadline ? CarbonImmutable::parse($data['ends_at'])->utc() : null,
            'duration' => $deadline ? null : $data['duration'],
            'ended_text' => $data['after'] === CountdownAfter::Text->value ? $data['ended_text'] : null,
        ];
    }
}

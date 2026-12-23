<?php

namespace App\Http\Requests\Popups;

use App\Enums\GoalFormat;
use App\Models\Goal;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * POST …/goals (and, through UpdateGoalRequest, PATCH …/goals/{goal}). A PATCH sends only what changes (often just
 * `current`); it is checked as the goal would be after it.
 */
class StoreGoalRequest extends FormRequest
{
    public const MAX = 1_000_000_000_000;

    public function authorize(): bool
    {
        return true; // WorkspacePolicy::build, in the controller
    }

    protected function prepareForValidation(): void
    {
        $goal = $this->route('goal');
        if ($goal instanceof Goal) {
            $current = ['name' => $goal->name, 'current' => $goal->current, 'target' => $goal->target, 'format' => $goal->format->value, 'currency' => $goal->currency];
            $this->merge([...$current, ...$this->only(array_keys($current))]);
        }
        if (is_string($this->input('currency'))) {
            $this->merge(['currency' => strtoupper($this->input('currency'))]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            // Whole numbers. `current` may pass `target`: the bar stops full.
            'current' => ['required', 'integer', 'between:0,'.self::MAX],
            'target' => ['required', 'integer', 'between:1,'.self::MAX],
            'format' => ['required', Rule::enum(GoalFormat::class)],
            // ISO 4217 (USD, EUR), for `currency`.
            'currency' => ['nullable', 'required_if:format,currency', 'string', 'regex:/^[A-Z]{3}$/'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function goal(): array
    {
        $data = $this->validated();

        return [...$data, 'currency' => $data['format'] === GoalFormat::Currency->value ? $data['currency'] : null];
    }
}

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
            $current = ['name' => $goal->name, 'current' => $goal->current, 'target' => $goal->target, 'format' => $goal->format->value, 'currency' => $goal->currency,
                'start' => $goal->start, 'supporters' => $goal->supporters, 'milestones' => $goal->milestones, 'stretch' => $goal->stretch];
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
            ...self::campaignRules(),
        ];
    }

    /**
     * Where the thermometer starts, the supporters, the milestones and the stretch targets: all
     * optional. A milestone outside the range shown is not drawn.
     *
     * @return array<string, mixed>
     */
    public static function campaignRules(): array
    {
        return [
            // The amount the bar starts from (an appeal that begins at 40,000): below the target.
            'start' => ['sometimes', 'integer', 'between:0,'.self::MAX, 'lt:target'],
            // How many have given: shown with the element's `{supporters}`.
            'supporters' => ['sometimes', 'nullable', 'integer', 'between:0,'.self::MAX],
            'milestones' => ['sometimes', 'nullable', 'array', 'max:'.Goal::MAX_MILESTONES],
            'milestones.*' => ['array:amount,label'],
            'milestones.*.amount' => ['required', 'integer', 'between:1,'.self::MAX],
            'milestones.*.label' => ['nullable', 'string', 'max:60'],
            // Targets after the first, each above it: once one is passed, the bar runs to the next.
            'stretch' => ['sometimes', 'nullable', 'array', 'max:'.Goal::MAX_STRETCH],
            'stretch.*' => ['integer', 'distinct', 'gt:target', 'max:'.self::MAX],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'start.lt' => 'Start the bar below the target.',
            'stretch.*.gt' => 'Set each stretch target above the first target.',
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function goal(): array
    {
        $data = $this->validated();
        if (array_key_exists('milestones', $data)) {
            // By amount, each label trimmed ('' for none); none at all is null.
            $milestones = collect($data['milestones'] ?? [])
                ->map(fn ($m) => ['amount' => (int) $m['amount'], 'label' => trim((string) ($m['label'] ?? ''))])
                ->sortBy('amount')->values()->all();
            $data['milestones'] = $milestones ?: null;
        }
        if (array_key_exists('stretch', $data)) {
            $stretch = collect($data['stretch'] ?? [])->map(fn ($t) => (int) $t)->sort()->values()->all();
            $data['stretch'] = $stretch ?: null;
        }

        return [...$data, 'currency' => $data['format'] === GoalFormat::Currency->value ? $data['currency'] : null];
    }
}

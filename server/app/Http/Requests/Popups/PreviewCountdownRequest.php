<?php

namespace App\Http\Requests\Popups;

use App\Models\Countdown;

/**
 * POST …/countdowns/preview: a countdown as the dialog has it now, saved or not. The timing and
 * the look are checked as for a save; the name and the slug are not needed.
 */
class PreviewCountdownRequest extends StoreCountdownRequest
{
    protected function prepareForValidation(): void {}

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $rules = parent::rules();
        unset($rules['name'], $rules['slug']);

        return $rules;
    }

    /** An unsaved countdown with the draft's timing and look. */
    public function draft(): Countdown
    {
        $countdown = new Countdown;
        $countdown->forceFill(collect($this->countdown())->only(['mode', 'ends_at', 'duration', 'after', 'ended_text', 'gif'])->all());

        $countdown->workspace_id = $this->route('workspace')->id;

        return $countdown;
    }
}

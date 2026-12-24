<?php

namespace App\Http\Requests\Popups;

use App\Models\Goal;

/**
 * POST …/goals/preview: a goal's email image as the dialog has it now, saved or not. The numbers
 * and the look are checked as for a save; the name and the slug are not needed.
 */
class PreviewGoalRequest extends StoreGoalRequest
{
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('currency'))) {
            $this->merge(['currency' => strtoupper($this->input('currency'))]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $rules = parent::rules();
        unset($rules['name'], $rules['slug']);

        return $rules;
    }

    /** An unsaved goal with the draft's numbers and look. */
    public function draft(): Goal
    {
        $goal = new Goal;
        $goal->forceFill(collect($this->goal())->except(['name', 'slug'])->all());

        $goal->workspace_id = $this->route('workspace')->id;

        return $goal;
    }
}

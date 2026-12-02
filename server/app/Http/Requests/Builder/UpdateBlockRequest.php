<?php

namespace App\Http\Requests\Builder;

use Illuminate\Foundation\Http\FormRequest;

/** PATCH …/blocks/{block}. Send only what changes; the slug is fixed. */
class UpdateBlockRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // WorkspacePolicy::build, in the controller
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'slug' => ['prohibited'],
            'description' => ['nullable', 'string', 'max:255'],
            'mjml' => ['nullable', 'string', 'max:'.TemplateRules::MAX_MJML],
        ];
    }
}

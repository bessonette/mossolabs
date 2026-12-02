<?php

namespace App\Http\Requests\Builder;

use App\Models\Block;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** POST …/workspaces/{workspace}/blocks. */
class StoreBlockRequest extends FormRequest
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
            'name' => ['required', 'string', 'max:120'],
            'slug' => [
                'sometimes', 'required', 'string', 'max:80', 'regex:'.Block::SLUG_PATTERN,
                Rule::unique('blocks', 'slug')->where('workspace_id', $this->route('workspace')->id),
            ],
            'description' => ['nullable', 'string', 'max:255'],
            'mjml' => ['nullable', 'string', 'max:'.TemplateRules::MAX_MJML],
        ];
    }
}

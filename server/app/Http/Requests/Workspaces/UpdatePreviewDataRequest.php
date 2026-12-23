<?php

namespace App\Http\Requests\Workspaces;

use Illuminate\Foundation\Http\FormRequest;

/** PUT /agencies/{agency}/workspaces/{workspace}/preview-data. Replaces the whole list. */
class UpdatePreviewDataRequest extends FormRequest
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
            'preview_data' => ['present', 'nullable', 'array', 'list', 'max:50'],
            'preview_data.*' => ['array:tag,value'],
            // The tag as the ESP writes it. Plain text: the client escapes the value it shows.
            'preview_data.*.tag' => ['required', 'string', 'max:120', 'distinct'],
            'preview_data.*.value' => ['present', 'nullable', 'string', 'max:500'],
        ];
    }
}

<?php

namespace App\Http\Requests\Builder;

use App\Models\Asset;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\File;

/** POST …/workspaces/{workspace}/assets (multipart). */
class StoreAssetRequest extends FormRequest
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
            // JPEG, PNG, GIF or WebP, by content (not by extension). No SVG.
            'file' => [
                'required',
                File::types(array_values(Asset::TYPES))->max(config('builder.asset_max_kb')),
                'dimensions:max_width=4000,max_height=4000',
            ],
            // What MJML will call it (`asset:{name}`). Defaults to the file's own name. The
            // extension always follows the real type.
            'name' => ['nullable', 'string', 'max:100'],
            // Overwrite the image that already has this name (its public URL changes).
            'replace' => ['nullable', 'boolean'],
        ];
    }

    public function messages(): array
    {
        $mb = round(config('builder.asset_max_kb') / 1024, 1);

        return [
            'file.max' => "The image is too large. Keep it under $mb MB.",
            'file.mimes' => 'Upload a JPEG, PNG, GIF or WebP image.',
            'file.dimensions' => 'The image is too large. Keep it within 4000 × 4000 px.',
        ];
    }
}

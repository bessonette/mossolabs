<?php

namespace App\Http\Requests\Fonts;

use App\Models\Font;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** POST /agencies/{agency}/workspaces/{workspace}/fonts (multipart): a font file of the client's. */
class StoreFontRequest extends FormRequest
{
    /**
     * Before the file is checked: someone who cannot open the client gets its 404; a member who
     * builds there, a 403 (a manager confirms the agency holds the licence).
     */
    public function authorize(): bool
    {
        Gate::authorize('build', $this->route('workspace'));
        abort_if(Gate::denies('publish', $this->route('workspace')), 403, 'Only owners and admins add a client’s fonts: they confirm the agency holds the licence.');

        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            // A TrueType or OpenType file (FontStore reads it to be sure), up to 2 MB.
            'file' => ['required', 'file', 'max:'.Font::MAX_KB, 'extensions:ttf,otf'],
            // What people choose it by. Letters, digits, spaces and hyphens, so a site's CSS can name it.
            'name' => ['required', 'string', 'max:80', 'regex:/^[A-Za-z0-9][A-Za-z0-9 -]*$/',
                Rule::unique('fonts')->where('workspace_id', $this->route('workspace')->id)->where('weight', $this->integer('weight', 400))],
            'weight' => ['sometimes', 'integer', Rule::in([100, 200, 300, 400, 500, 600, 700, 800, 900])],
            // The person uploading confirms the agency holds a licence for the client's website and emails.
            'licence' => ['accepted'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.unique' => 'This client already has a font by that name at that weight.',
            'name.regex' => 'Use letters, digits, spaces and hyphens.',
            'licence.accepted' => 'Confirm the agency holds a licence for this font.',
            'file.extensions' => 'Upload a TTF or OTF file.',
        ];
    }
}

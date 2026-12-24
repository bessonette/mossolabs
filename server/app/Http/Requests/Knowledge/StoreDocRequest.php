<?php

namespace App\Http\Requests\Knowledge;

use App\Models\Doc;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

/** POST /agencies/{agency}/workspaces/{workspace}/docs */
class StoreDocRequest extends FormRequest
{
    /** Before the body is checked: someone who cannot open the client gets its 404 whatever they send. */
    public function authorize(): bool
    {
        Gate::authorize('build', $this->route('workspace'));

        return true;
    }

    /** The title is trimmed here: these routes skip TrimStrings, so the body keeps its spaces. */
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('title'))) {
            $this->merge(['title' => trim($this->input('title'))]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:200'],
            // Markdown. Left out or empty: an empty page.
            'body' => ['sometimes', 'nullable', 'string', 'max:'.Doc::MAX_BODY],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['body.max' => 'Keep a doc under 100,000 characters. Split it into two.'];
    }
}

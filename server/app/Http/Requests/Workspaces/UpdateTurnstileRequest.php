<?php

namespace App\Http\Requests\Workspaces;

use Illuminate\Foundation\Http\FormRequest;

/** PUT /agencies/{agency}/workspaces/{workspace}/turnstile: the client's own Turnstile widget's keys. */
class UpdateTurnstileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // WorkspacePolicy::update, in the controller
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            // Public: it goes to the client's page. Cloudflare's keys are letters, digits, - and _.
            'site_key' => ['required', 'string', 'max:100', 'regex:/^[A-Za-z0-9_-]+$/'],
            // Kept encrypted, never returned. Checked with Cloudflare before it is saved.
            'secret' => ['required', 'string', 'max:200', 'regex:/^[A-Za-z0-9_-]+$/'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'site_key.regex' => 'That is not a site key. Copy it again from the widget in Cloudflare.',
            'secret.regex' => 'That is not a secret key. Copy it again from the widget in Cloudflare.',
        ];
    }
}

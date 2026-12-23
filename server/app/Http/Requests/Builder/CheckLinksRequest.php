<?php

namespace App\Http\Requests\Builder;

use App\Services\LinkChecker;
use Illuminate\Foundation\Http\FormRequest;

/** POST …/workspaces/{workspace}/link-checks. */
class CheckLinksRequest extends FormRequest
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
            'urls' => ['required', 'array', 'list', 'max:'.LinkChecker::MAX_URLS],
            // http(s) only; LinkChecker decides whether the host is one the server may call.
            'urls.*' => ['required', 'string', 'max:2000', 'distinct', 'regex:/^https?:\/\/\S+$/i'],
        ];
    }
}

<?php

namespace App\Http\Requests\Looks;

use App\Enums\LookKind;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** POST /agencies/{agency}/workspaces/{workspace}/looks */
class StoreLookRequest extends FormRequest
{
    /** Before the body is checked: someone who cannot open the client gets its 404 whatever they send. */
    public function authorize(): bool
    {
        Gate::authorize('build', $this->route('workspace'));

        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $kind = LookKind::tryFrom((string) $this->input('kind'));

        return [
            'kind' => ['required', Rule::enum(LookKind::class)],
            'name' => ['required', 'string', 'max:80',
                Rule::unique('looks', 'name')->where('workspace_id', $this->route('workspace')->id)->where('kind', $kind?->value)],
            ...($kind ? LookRules::settings($kind, required: true) : ['settings' => ['required', 'array']]),
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['name.unique' => 'This client already has a look by that name.'];
    }
}

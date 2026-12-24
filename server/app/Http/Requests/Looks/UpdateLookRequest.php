<?php

namespace App\Http\Requests\Looks;

use App\Models\Look;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** PATCH /agencies/{agency}/workspaces/{workspace}/looks/{look}: its name and/or its settings (whole). */
class UpdateLookRequest extends FormRequest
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
        /** @var Look $look */
        $look = $this->route('look');

        return [
            'kind' => ['prohibited'],
            'name' => ['sometimes', 'required', 'string', 'max:80',
                Rule::unique('looks', 'name')->where('workspace_id', $look->workspace_id)->where('kind', $look->kind->value)->ignore($look->id)],
            ...LookRules::settings($look->kind, required: false),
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

<?php

namespace App\Http\Requests\Agencies;

use App\Models\Invite;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** POST /invites/{token}/accept: a signed-in user uses an invite. */
class AcceptInviteRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            // A staff invite founds a new agency, so it needs a name; an agency invite takes none.
            'agency_name' => [Rule::requiredIf(fn () => ! $this->invite()?->joinsAgency()), 'nullable', 'string', 'max:120'],
        ];
    }

    private function invite(): ?Invite
    {
        $invite = $this->route('invite');

        return $invite instanceof Invite ? $invite : null;
    }
}

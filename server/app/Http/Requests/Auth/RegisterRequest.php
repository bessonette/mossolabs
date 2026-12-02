<?php

namespace App\Http\Requests\Auth;

use App\Models\Invite;
use App\Rules\UsableInviteToken;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Validation\Rule;

/**
 * POST /register. With an `invite_token`: an agency invite joins that agency, a staff
 * invite founds a new one (`agency_name`). Without a token: only when sign-up is open
 * (`app.registration_open`), and it founds a new agency.
 */
class RegisterRequest extends FormRequest
{
    public const NO_INVITE_MESSAGE = 'Accounts are by invitation. Ask for an invite link.';

    public const EMAIL_TAKEN_MESSAGE = 'An account with this email already exists. Log in instead.';

    /**
     * No invite token while sign-up is closed → 403 before any validation.
     */
    public function authorize(): bool
    {
        return filled($this->input('invite_token')) || config('app.registration_open');
    }

    protected function failedAuthorization(): void
    {
        throw new HttpResponseException(response()->json(['message' => self::NO_INVITE_MESSAGE], 403));
    }

    /** The invite joins an existing agency, so the new user names none. */
    public function joinsAgency(): bool
    {
        $token = $this->input('invite_token');

        return is_string($token) && Invite::where('token', $token)->whereNotNull('agency_id')->exists();
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'invite_token' => ['nullable', 'string', 'max:255', new UsableInviteToken],
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:10', 'confirmed'],
            // The agency this person founds. Not needed (and ignored) when the invite joins one.
            'agency_name' => [Rule::requiredIf(fn () => ! $this->joinsAgency()), 'nullable', 'string', 'max:120'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'email.unique' => self::EMAIL_TAKEN_MESSAGE,
        ];
    }
}

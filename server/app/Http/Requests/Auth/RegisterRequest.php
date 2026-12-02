<?php

namespace App\Http\Requests\Auth;

use App\Rules\UsableInviteToken;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;

/**
 * POST /register: accounts are by invitation only. The body carries an Invite token;
 * the new user gets that invite's role.
 */
class RegisterRequest extends FormRequest
{
    public const NO_INVITE_MESSAGE = 'Accounts are by invitation. Ask for an invite link.';

    public const EMAIL_TAKEN_MESSAGE = 'An account with this email already exists. Log in instead.';

    /**
     * No invite token at all → 403 before any validation (registration is closed).
     */
    public function authorize(): bool
    {
        return filled($this->input('invite_token'));
    }

    protected function failedAuthorization(): void
    {
        throw new HttpResponseException(response()->json(['message' => self::NO_INVITE_MESSAGE], 403));
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'invite_token' => ['required', 'string', 'max:255', new UsableInviteToken],
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:10', 'confirmed'],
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

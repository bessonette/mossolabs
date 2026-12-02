<?php

namespace App\Http\Requests\Staff;

use App\Models\Invite;
use Illuminate\Foundation\Http\FormRequest;

/** POST /staff/invites: an invite to sign up and found a new agency. */
class StoreInviteRequest extends FormRequest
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
            // Optional: when set, only this address can sign up with the invite.
            'email' => ['nullable', 'string', 'email', 'max:255', 'unique:users,email'],
            'max_uses' => ['nullable', 'integer', 'min:1', 'max:1000'],
            'expires_in_days' => ['nullable', 'integer', 'min:1', 'max:90'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'email.unique' => 'Someone already has an account with this email.',
        ];
    }

    public function expiresInDays(): int
    {
        return (int) ($this->validated('expires_in_days') ?? Invite::DEFAULT_DAYS);
    }
}

<?php

namespace App\Http\Requests\Agencies;

use App\Enums\AgencyRole;
use App\Models\Agency;
use App\Models\Invite;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** POST /agencies/{agency}/invites. */
class StoreAgencyInviteRequest extends FormRequest
{
    public const ALREADY_MEMBER_MESSAGE = 'This person is already a member of the agency.';

    public function authorize(): bool
    {
        return true; // AgencyPolicy::manageInvites, in the controller
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        /** @var Agency $agency */
        $agency = $this->route('agency');

        return [
            // Optional: when set, only this address can use the invite. It may already have an
            // account (they accept instead of signing up) but must not already be a member.
            'email' => ['nullable', 'string', 'email', 'max:255', function (string $attribute, mixed $value, \Closure $fail) use ($agency) {
                if ($agency->users()->whereRaw('lower(email) = ?', [mb_strtolower((string) $value)])->exists()) {
                    $fail(self::ALREADY_MEMBER_MESSAGE);
                }
            }],
            // Ownership is handed over on the members page, never by link.
            'role' => ['required', Rule::enum(AgencyRole::class)->except(AgencyRole::Owner)],
            'max_uses' => ['nullable', 'integer', 'min:1', 'max:1000'],
            'expires_in_days' => ['nullable', 'integer', 'min:1', 'max:90'],
        ];
    }

    public function expiresInDays(): int
    {
        return (int) ($this->validated('expires_in_days') ?? Invite::DEFAULT_DAYS);
    }
}

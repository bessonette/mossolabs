<?php

namespace App\Rules;

use App\Models\Invite;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/** An Invite token that exists and can still be used (Invite::isValid()). */
class UsableInviteToken implements ValidationRule
{
    public const MESSAGE = 'This invite link is no longer valid. Ask for a new one.';

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        $invite = is_string($value) ? Invite::where('token', $value)->first() : null;

        if (! $invite?->isValid()) {
            $fail(self::MESSAGE);
        }
    }
}

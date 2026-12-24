<?php

namespace App\Services\Forms;

use App\Models\Popup;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * The token a pop-up's form sends with a sign-up: fetched by the embed script when the
 * pop-up shows, signed with the app key, good for one sign-up between `forms.token_min_age`
 * seconds and `forms.token_ttl` after it was issued. Nothing is stored until it is used:
 * then its nonce is kept (in the cache) until it would have expired anyway.
 *
 * It does not prove a person: anyone can fetch one. It makes a flood cost a request and a
 * wait per sign-up, and stops a recorded request from being replayed.
 */
class FormTokens
{
    public function issue(Popup $popup): string
    {
        $payload = $this->encode(json_encode(['p' => $popup->id, 't' => now()->getTimestamp(), 'n' => Str::random(20)]));

        return $payload.'.'.$this->sign($payload);
    }

    /**
     * Checks a token for this pop-up and, with `$use`, uses it up. Returns null when it is
     * good, otherwise why not: `invalid` (not ours, or for another pop-up), `early`, `expired`
     * or `used`. Check first and use it only once the sign-up is accepted, so a sign-up sent
     * back for a missing answer can be sent again with the same token.
     */
    public function check(mixed $token, Popup $popup, bool $use = false): ?string
    {
        if (! is_string($token) || strlen($token) > 300 || substr_count($token, '.') !== 1) {
            return 'invalid';
        }
        [$payload, $signature] = explode('.', $token);
        if (! hash_equals($this->sign($payload), $signature)) {
            return 'invalid';
        }
        $data = json_decode((string) $this->decode($payload), true);
        if (! is_array($data) || ($data['p'] ?? null) !== $popup->id || ! is_int($data['t'] ?? null) || ! is_string($data['n'] ?? null)) {
            return 'invalid';
        }

        $age = now()->getTimestamp() - $data['t'];
        $ttl = (int) config('forms.token_ttl');
        if ($age < (int) config('forms.token_min_age')) {
            return 'early';
        }
        if ($age > $ttl) {
            return 'expired';
        }

        $key = 'forms:used:'.$data['n'];
        if (! $use) {
            return Cache::has($key) ? 'used' : null;
        }

        // Atomic: of two sign-ups with one token, one gets it.
        return Cache::add($key, 1, now()->addSeconds($ttl - $age + 60)) ? null : 'used';
    }

    private function sign(string $payload): string
    {
        return $this->encode(hash_hmac('sha256', 'form-token|'.$payload, (string) config('app.key'), true));
    }

    private function encode(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
    }

    private function decode(string $text): string|false
    {
        return base64_decode(strtr($text, '-_', '+/'), true);
    }
}

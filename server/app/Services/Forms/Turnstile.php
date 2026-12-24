<?php

namespace App\Services\Forms;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/**
 * Cloudflare Turnstile, with the client's own widget (its keys are in the client's Settings).
 * The embed script shows the widget in the form and sends its token with the sign-up; this
 * asks Cloudflare whether the token is good (siteverify, `config('forms.turnstile_url')`).
 *
 * A token Cloudflare turns down is refused. When Cloudflare cannot answer (down, slow, or the
 * secret no longer works), the sign-up goes through and the problem is reported: a client's
 * customer is never turned away for something on our side or Cloudflare's.
 */
class Turnstile
{
    public const PASSED = 'passed';

    public const REFUSED = 'refused';

    public const UNAVAILABLE = 'unavailable';

    /** Cloudflare's longest token. */
    private const MAX_TOKEN = 2048;

    /** Errors that are about the secret or Cloudflare, not the visitor. */
    private const NOT_THE_VISITOR = ['missing-input-secret', 'invalid-input-secret', 'internal-error'];

    /** @return self::PASSED|self::REFUSED|self::UNAVAILABLE */
    public function verify(string $secret, mixed $token, ?string $ip): string
    {
        if (! is_string($token) || $token === '' || strlen($token) > self::MAX_TOKEN) {
            return self::REFUSED;
        }

        $answer = $this->ask($secret, $token, $ip);
        if ($answer === null) {
            return self::UNAVAILABLE;
        }
        if (($answer['success'] ?? false) === true) {
            return self::PASSED;
        }
        $errors = is_array($answer['error-codes'] ?? null) ? $answer['error-codes'] : [];
        if (array_intersect($errors, self::NOT_THE_VISITOR) !== []) {
            report(new \RuntimeException('Turnstile could not check a sign-up: '.implode(', ', $errors).'.'));

            return self::UNAVAILABLE;
        }

        return self::REFUSED;
    }

    /**
     * Whether Cloudflare knows this secret: true, false, or null when it cannot be reached.
     * It is asked about a token that cannot be good, and says whether the secret or the token
     * was wrong.
     */
    public function secretWorks(string $secret): ?bool
    {
        $answer = $this->ask($secret, 'mosso-key-check', null);
        if ($answer === null) {
            return null;
        }
        $errors = is_array($answer['error-codes'] ?? null) ? $answer['error-codes'] : [];

        return array_intersect($errors, ['missing-input-secret', 'invalid-input-secret']) === [];
    }

    /** @return array<string, mixed>|null  Cloudflare's verdict, or null when there is none to go by. */
    private function ask(string $secret, string $token, ?string $ip): ?array
    {
        try {
            $response = Http::asForm()->connectTimeout(3)->timeout(5)->post(config('forms.turnstile_url'), array_filter([
                'secret' => $secret,
                'response' => $token,
                'remoteip' => $ip,
            ]));
        } catch (ConnectionException $e) {
            report($e);

            return null;
        }

        // Cloudflare's errors come with a body too (a bad secret is a 400): decide on that whenever
        // it is there, so a refusal never passes for an outage.
        $answer = $response->json();
        if (! is_array($answer) || ! is_bool($answer['success'] ?? null)) {
            report(new \RuntimeException("Turnstile answered {$response->status()} without a verdict."));

            return null;
        }

        return $answer;
    }
}

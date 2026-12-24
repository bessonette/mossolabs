<?php

namespace App\Http\Controllers;

use App\Models\Popup;
use App\Models\Workspace;
use App\Services\Forms\FormIntake;
use App\Services\Forms\FormRefused;
use App\Services\Forms\FormTokens;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Sign-up forms in live pop-ups, on the client's site (routes/embed.php, under /e, public).
 * Like the config: the embed key picks the workspace, the Origin must be on its domains, and
 * only a pop-up the config would serve now (live, not ended, the agency on a plan) with a form
 * takes sign-ups. Answers carry CORS for that origin only, never credentials, never cached.
 * The shapes are in client/src/lib/embed/contract.ts.
 */
class EmbedFormController extends Controller
{
    /** The largest sign-up body taken, in bytes: ten fields of 500 characters and a Turnstile token fit. */
    public const MAX_BODY = 16_384;

    /**
     * A form token
     *
     * `{token, turnstile}`: fetched when the pop-up shows, sent with its sign-up (FormTokens).
     * `turnstile` is the client's Turnstile site key when it turned the check on, else null.
     */
    public function token(Request $request, string $key, int $popup, FormTokens $tokens): JsonResponse
    {
        [$popup, $origin, $refused] = $this->popup($request, $key, $popup);
        if ($refused !== null) {
            return $refused;
        }
        $workspace = $popup->workspace;

        return $this->answer([
            'token' => $tokens->issue($popup),
            'turnstile' => $workspace->hasTurnstile() ? $workspace->turnstile_site_key : null,
        ], 200, $origin);
    }

    /**
     * Send a sign-up
     *
     * `{"token", "fields": {"field id": value}, "hp", "page", "turnstile"}` as text/plain JSON
     * (a simple request, no preflight); `turnstile` is the widget's token when the check is on. 200 `{ok: true}` when it is taken; otherwise `{message}`, with
     * `errors` by field id for a 422.
     */
    public function submit(Request $request, string $key, int $popup, FormIntake $intake): JsonResponse
    {
        [$popup, $origin, $refused] = $this->popup($request, $key, $popup);
        if ($refused !== null) {
            return $refused;
        }

        $raw = $request->getContent();
        $body = strlen($raw) <= self::MAX_BODY ? json_decode($raw, true) : null;
        if (! is_array($body) || array_is_list($body)) {
            return $this->answer(['message' => 'Send {"token", "fields": {…}} as JSON.'], 400, $origin);
        }

        try {
            $intake->accept($popup, $body, $popup->workspace->agency->entitlements(), $request->ip());
        } catch (FormRefused $e) {
            return $this->answer(['message' => $e->getMessage(), ...($e->errors !== [] ? ['errors' => $e->errors] : [])], $e->status, $origin);
        }

        return $this->answer(['ok' => true], 200, $origin);
    }

    /**
     * The pop-up, if this page may use its form: [popup, origin, null], or [null, null, the refusal].
     *
     * @return array{0: Popup, 1: string, 2: null}|array{0: null, 1: null, 2: JsonResponse}
     */
    private function popup(Request $request, string $key, int $id): array
    {
        $workspace = Workspace::where('embed_key', $key)->first();
        abort_if($workspace === null, 404);

        $origin = $request->headers->get('Origin');
        if (! $workspace->allowsOrigin($origin)) {
            return [null, null, response()->json(['message' => 'This site is not allowed to send sign-ups here.'], 403)];
        }

        $popup = $workspace->agency->entitlements()->canRun()
            ? $workspace->popups()->servable()->whereKey($id)->whereNotNull('published_form')->first()?->setRelation('workspace', $workspace)
            : null;
        if ($popup === null || $popup->hasEnded()) {
            return [null, null, $this->answer(['message' => 'This form is no longer on the site.'], 404, $origin)];
        }

        return [$popup, $origin, null];
    }

    /** @param  array<string, mixed>  $data */
    private function answer(array $data, int $status, string $origin): JsonResponse
    {
        return response()->json($data, $status, [
            'Access-Control-Allow-Origin' => $origin,
            'Vary' => 'Origin',
            'Cache-Control' => 'no-store',
            'X-Content-Type-Options' => 'nosniff',
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
}

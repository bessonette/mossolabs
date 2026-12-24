<?php

namespace App\Http\Controllers;

use App\Models\Countdown;
use App\Services\Countdowns\CountdownGif;
use App\Services\Countdowns\CountdownOpens;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;

/**
 * The countdown image in emails (prefix /c, outside /api, public): `GET /c/{public_id}.gif`,
 * drawn at each request, so whoever opens the email sees the time left then.
 *
 * Never cached (a mail client or its proxy that keeps a copy shows an old time), and loadable
 * from any page or mail client. `?preview=1` is a preview (the app, a test send): it carries
 * the "preview" band and is not counted, so it is no use in a real email. An agency not on a
 * plan (the trial, or lapsed) gets the band too, and nothing is counted. Any other query
 * parameter (an ESP's cache buster) is ignored.
 */
class CountdownImageController extends Controller
{
    /**
     * Countdown image
     *
     * An animated GIF: the time left, then a frame a second for a minute.
     */
    public function show(Request $request, string $publicId, CountdownGif $gif, CountdownOpens $opens): Response
    {
        $countdown = Countdown::with('workspace.agency')->where('public_id', $publicId)->first();
        if ($countdown === null) {
            return $this->image(self::BLANK, 404);
        }

        $terms = $countdown->workspace->agency->entitlements();
        $preview = $request->boolean('preview');
        $banded = $preview || ! $terms->canRun();
        // Readers in the same second get the same image: drawn once, kept a few seconds. Keyed by
        // the seconds left (what the image shows), so a flood costs one drawing a second.
        $now = now();
        $left = $gif->secondsLeft($countdown, $now) ?? 'none';
        $key = "countdown-gif:{$countdown->id}:{$countdown->updated_at?->getTimestampMs()}:".(int) $banded.":$left";
        $bytes = base64_decode(Cache::remember($key, $left === 0 || $left === 'none' ? 60 : 5,
            fn () => base64_encode($gif->render($countdown, $now, $banded))));
        if (! $banded) {
            $opens->record($countdown, $terms, $request->ip());
        }

        return $this->image($bytes);
    }

    /** A 1x1 transparent GIF: an email shows nothing rather than a broken image. */
    private const BLANK = "GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xFF\xFF\xFF\x21\xF9\x04\x01\x00\x00\x00\x00\x2C\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02\x44\x01\x00\x3B";

    private function image(string $bytes, int $status = 200): Response
    {
        return response($bytes, $status, [
            'Content-Type' => 'image/gif',
            'Cache-Control' => 'no-store, no-cache, must-revalidate, max-age=0',
            'Pragma' => 'no-cache',
            'Expires' => '0',
            'Cross-Origin-Resource-Policy' => 'cross-origin',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}

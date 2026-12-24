<?php

namespace App\Http\Controllers;

use App\Models\Countdown;
use App\Services\Countdowns\CountdownGif;
use App\Services\Countdowns\CountdownOpens;
use App\Support\DrawOnce;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * The countdown image in emails (prefix /c, outside /api, public): `GET /c/{public_id}.gif`, the
 * time left as of the current window (`countdowns.gif_window`, a minute): one drawing serves every
 * open in it, drawn by one request while the others wait (DrawOnce). A save clears it.
 *
 * Never cached by the reader (a mail client or its proxy that keeps a copy shows an old time), and loadable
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
        // Every open in the window gets the GIF of its start: a flood costs one drawing a window.
        $start = CountdownGif::windowStart(now());
        $bytes = DrawOnce::remember(CountdownGif::cacheKey($countdown, $banded, $start), (int) config('countdowns.gif_window') + 5,
            fn () => $gif->render($countdown, $start, $banded));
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

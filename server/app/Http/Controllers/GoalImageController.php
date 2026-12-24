<?php

namespace App\Http\Controllers;

use App\Models\Goal;
use App\Services\Goals\GoalImage;
use App\Services\Goals\GoalOpens;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;

/**
 * The goal image in emails (prefix /g, outside /api, public): `GET /g/{public_id}.png`, drawn
 * at each request, so whoever opens the email sees the numbers as they are then.
 *
 * As CountdownImageController: never cached by a mail client, loadable from anywhere, and
 * `?preview=1` (the app, a test send) or an agency not on a plan gets the "preview" band and
 * counts nothing. Any other query parameter is ignored.
 */
class GoalImageController extends Controller
{
    /**
     * Goal image
     *
     * A PNG: the goal as it is now.
     */
    public function show(Request $request, string $publicId, GoalImage $image, GoalOpens $opens): Response
    {
        $goal = Goal::with('workspace.agency')->where('public_id', $publicId)->first();
        if ($goal === null) {
            return $this->image(base64_decode(self::BLANK), 404);
        }

        $terms = $goal->workspace->agency->entitlements();
        $banded = $request->boolean('preview') || ! $terms->canRun();
        // Drawn once while the goal is unchanged (any change moves updated_at), kept a minute.
        $key = "goal-png:{$goal->id}:{$goal->updated_at?->getTimestampMs()}:".(int) $banded;
        $bytes = base64_decode(Cache::remember($key, 60, fn () => base64_encode($image->render($goal, $banded))));
        if (! $banded) {
            $opens->record($goal, $terms, $request->ip());
        }

        return $this->image($bytes);
    }

    /** A 1x1 transparent PNG (base64): an email shows nothing rather than a broken image. */
    private const BLANK = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAA7EAAAOxAGVKw4bAAAAC0lEQVQI12NgAAIAAAUAAeImBZsAAAAASUVORK5CYII=';

    private function image(string $bytes, int $status = 200): Response
    {
        return response($bytes, $status, [
            'Content-Type' => 'image/png',
            'Cache-Control' => 'no-store, no-cache, must-revalidate, max-age=0',
            'Pragma' => 'no-cache',
            'Expires' => '0',
            'Cross-Origin-Resource-Policy' => 'cross-origin',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}

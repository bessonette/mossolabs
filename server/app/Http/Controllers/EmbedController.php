<?php

namespace App\Http\Controllers;

use App\Enums\PopupEvent;
use App\Models\Countdown;
use App\Models\Font;
use App\Models\Goal;
use App\Models\Popup;
use App\Models\Workspace;
use App\Services\PopupStats;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * The public side of pop-ups: what a client's website loads. No token: the embed key in the
 * snippet says which workspace, and the page's Origin must be one of its `embed_domains`.
 *
 * These routes are outside /api (routes/embed.php, under /e), so the app's CORS settings,
 * which name only our own front end, do not apply: they answer the requesting origin when it
 * is allowed and never allow credentials. They serve only what a manager published, plus the
 * current values of the countdowns and goals it shows (which change without a publish).
 * The JSON shape is client/src/lib/embed/contract.ts.
 */
class EmbedController extends Controller
{
    /** How long a browser (or a CDN) may keep the config: a publish reaches visitors within this. */
    public const CONFIG_MAX_AGE = 60;

    /**
     * The embed script
     *
     * Built from client/src/embed/loader.ts (`npm run build:render`).
     */
    public function loader(): Response
    {
        return response(file_get_contents(resource_path('embed/loader.js')), 200, [
            'Content-Type' => 'text/javascript; charset=utf-8',
            // Short: a new script reaches every site within five minutes.
            'Cache-Control' => 'public, max-age=300',
            'Cross-Origin-Resource-Policy' => 'cross-origin',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * A site's live pop-ups
     *
     * 404 for an unknown key; 403 when the page is not on one of the workspace's domains.
     */
    public function config(Request $request, string $key): JsonResponse|Response
    {
        $workspace = Workspace::where('embed_key', $key)->first();
        abort_if($workspace === null, 404);

        $origin = $request->headers->get('Origin');
        if (! $workspace->allowsOrigin($origin)) {
            return response()->json(['message' => 'This site is not allowed to load these pop-ups.'], 403);
        }

        $popups = collect();
        // Live pop-ups run on a plan, never on the trial or with none (they come back with one).
        if ($workspace->agency->entitlements()->canRun()) {
            $popups = $workspace->popups()->servable()->orderBy('id')->get()->reject(fn (Popup $p) => $p->hasEnded())->values();
        }
        $refs = fn (string $key) => $popups->flatMap(fn (Popup $p) => $p->published_refs[$key] ?? [])->unique()->values()->all();
        // A client's upload is sent at its address now (its WOFF2 copy, once made after publishing),
        // not the one the snapshot kept; the family and weight are the snapshot's.
        $uploads = Font::where('workspace_id', $workspace->id)
            ->whereIn('id', $popups->flatMap(fn (Popup $p) => collect($p->published_fonts ?? [])
                ->map(fn (array $f) => preg_match('/^Mosso F(\d+)$/', $f['family'], $m) ? (int) $m[1] : null)->filter())->unique()->values())
            ->get()->keyBy('id');
        $fonts = fn (Popup $p) => collect($p->published_fonts ?? [])->map(function (array $f) use ($uploads) {
            $upload = preg_match('/^Mosso F(\d+)$/', $f['family'], $m) ? $uploads->get((int) $m[1]) : null;

            return $upload ? [...$f, 'url' => $upload->url()] : $f;
        })->all();

        $response = response()->json([
            'popups' => $popups->map(fn (Popup $p) => [
                'id' => $p->id,
                'version' => $p->version,
                'kind' => $p->published_kind?->value,
                'html' => $p->published_html,
                'css' => $p->published_css,
                'rules' => $p->published_rules,
                'refs' => ['countdowns' => $p->published_refs['countdowns'] ?? [], 'goals' => $p->published_refs['goals'] ?? []],
                // The fonts of ours it uses: the script loads them into the page (a site's policy may refuse them; the stack falls back).
                'fonts' => $fonts($p),
            ])->all(),
            // Live elements as they are now: the snapshot holds only their place.
            'countdowns' => $workspace->countdowns()->whereIn('id', $refs('countdowns'))->orderBy('id')->get()->map(fn (Countdown $c) => [
                'id' => $c->id,
                'mode' => $c->mode->value,
                'ends_at' => $c->ends_at?->toJSON(),
                'duration' => $c->duration,
                'after' => $c->after->value,
                'ended_text' => $c->ended_text,
            ])->all(),
            'goals' => $workspace->goals()->whereIn('id', $refs('goals'))->orderBy('id')->get()->map(fn (Goal $g) => [
                'id' => $g->id,
                'current' => $g->current,
                'target' => $g->target,
                'format' => $g->format->value,
                'currency' => $g->currency,
                'start' => $g->start,
                'supporters' => $g->supporters,
                'milestones' => $g->milestones ?? [],
                'stretch' => $g->stretch ?? [],
            ])->all(),
        ], 200, [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $response->setEtag(hash('xxh128', (string) $response->getContent()));
        $response->setPublic()->setMaxAge(self::CONFIG_MAX_AGE);
        $response->isNotModified($request);

        return $this->allow($response, $origin);
    }

    /**
     * Visitors' events
     *
     * `{"events":[{"p":popup id,"v":version,"t":"view"|"click"|"close"}]}` as text/plain (a
     * simple request: no preflight), at most MAX_EVENTS. 204 whatever was counted; 400 for a
     * body that is not that shape.
     */
    public function events(Request $request, string $key, PopupStats $stats): JsonResponse|Response
    {
        $workspace = Workspace::where('embed_key', $key)->first();
        abort_if($workspace === null, 404);

        $origin = $request->headers->get('Origin');
        if (! $workspace->allowsOrigin($origin)) {
            return response()->json(['message' => 'This site is not allowed to report on these pop-ups.'], 403);
        }

        $events = $this->parseEvents($request->getContent());
        if ($events === null) {
            return response()->json(['message' => 'Send {"events":[{"p":id,"v":version,"t":"view|click|close"}]}.'], 400);
        }

        $stats->record($workspace, $events, $request->ip());

        $response = response()->noContent();
        $response->headers->set('Access-Control-Allow-Origin', $origin);
        $response->headers->set('Vary', 'Origin');

        return $response;
    }

    /** At most this many events in one request (the script sends one at a time). */
    public const MAX_EVENTS = 10;

    /** @return list<array{popup: int, event: PopupEvent}>|null */
    private function parseEvents(string $body): ?array
    {
        if ($body === '' || strlen($body) > 2048) {
            return null;
        }
        $data = json_decode($body, true);
        $list = is_array($data) ? ($data['events'] ?? null) : null;
        if (! is_array($list) || ! array_is_list($list) || $list === [] || count($list) > self::MAX_EVENTS) {
            return null;
        }

        $events = [];
        foreach ($list as $e) {
            $event = is_array($e) && is_string($e['t'] ?? null) ? PopupEvent::tryFrom($e['t']) : null;
            if ($event === null || ! is_int($e['p'] ?? null) || $e['p'] < 1) {
                return null;
            }
            $events[] = ['popup' => $e['p'], 'event' => $event];
        }

        return $events;
    }

    /** CORS for one origin, no credentials; caches keep one copy per origin. */
    private function allow(JsonResponse $response, string $origin): JsonResponse
    {
        $response->headers->set('Access-Control-Allow-Origin', $origin);
        $response->headers->set('Vary', 'Origin');
        $response->headers->set('X-Content-Type-Options', 'nosniff');

        return $response;
    }
}

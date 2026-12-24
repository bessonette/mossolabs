<?php

namespace Tests\Feature\Popups;

use App\Enums\PopupStatus;
use App\Models\Agency;
use App\Models\Popup;
use App\Models\Workspace;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Tests\Concerns\CreatesUsers;
use Tests\Concerns\FakesBilling;
use Tests\TestCase;

/** The public side: GET /e/loader.js and GET /e/{key}/config (EmbedController). */
class EmbedTest extends TestCase
{
    use CreatesUsers, FakesBilling, RefreshDatabase;

    private function setUpWorkspace(?Agency $agency = null, array $domains = ['auroracoffee.example', '*.aurora.example']): Workspace
    {
        if ($agency === null) {
            $agency = $this->agency();
            $this->subscribe($agency);
        }

        return $this->workspaceIn($agency, ['embed_domains' => $domains]);
    }

    /** A pop-up as PopupPublisher leaves it. */
    private function livePopup(Workspace $workspace, array $rules = [], array $attributes = []): Popup
    {
        $popup = Popup::factory()->for($workspace)->create(['kind' => 'modal']);
        $popup->forceFill($attributes + [
            'status' => PopupStatus::Live,
            'published_html' => '<div class="mp-popup">Hello</div>',
            'published_css' => '.mp-popup{position:fixed}',
            'published_kind' => 'bar_top',
            'published_rules' => [...Popup::DEFAULT_RULES, ...$rules],
            'published_hash' => 'x',
            'version' => 3,
            'published_at' => now(),
        ])->save();

        return $popup;
    }

    private function config(Workspace $workspace, ?string $origin = 'https://auroracoffee.example', array $headers = [])
    {
        return $this->get("/e/{$workspace->embed_key}/config", ($origin ? ['Origin' => $origin] : []) + $headers);
    }

    public function test_the_loader_is_served_as_a_script_to_any_site(): void
    {
        $this->get('/e/loader.js')->assertOk()
            ->assertHeader('Content-Type', 'text/javascript; charset=utf-8')
            ->assertHeader('Cross-Origin-Resource-Policy', 'cross-origin')
            ->assertHeader('X-Content-Type-Options', 'nosniff');
    }

    public function test_a_listed_site_gets_its_live_pop_ups_as_published(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->livePopup($workspace);
        // Draft edits after publishing are not served.
        $popup->update(['name' => 'Renamed', 'kind' => 'fullscreen']);
        Popup::factory()->for($workspace)->create();                                                // a draft
        $this->livePopup($workspace)->forceFill(['status' => PopupStatus::Paused])->save();         // paused

        $response = $this->config($workspace)->assertOk()
            ->assertHeader('Access-Control-Allow-Origin', 'https://auroracoffee.example')
            ->assertHeader('Vary', 'Origin')
            ->assertJsonCount(1, 'popups');
        $this->assertNull($response->headers->get('Access-Control-Allow-Credentials'));
        $this->assertStringContainsString('max-age=60', $response->headers->get('Cache-Control'));
        $this->assertStringContainsString('public', $response->headers->get('Cache-Control'));

        // The keys client/src/lib/embed/contract.ts reads.
        $served = $response->json('popups.0');
        $this->assertSame(['id', 'version', 'kind', 'html', 'css', 'rules', 'refs', 'fonts'], array_keys($served));
        $this->assertSame([$popup->id, 3, 'bar_top', '<div class="mp-popup">Hello</div>'], [$served['id'], $served['version'], $served['kind'], $served['html']]);
        $this->assertSame(array_keys(Popup::DEFAULT_RULES), array_keys($served['rules']));
    }

    public function test_only_the_listed_domains_may_load_them(): void
    {
        $workspace = $this->setUpWorkspace();
        $this->livePopup($workspace);

        foreach (['https://auroracoffee.example', 'http://auroracoffee.example', 'https://AuroraCoffee.example',
            'https://aurora.example', 'https://shop.aurora.example', 'https://auroracoffee.example:8443'] as $origin) {
            $this->config($workspace, $origin)->assertOk()->assertHeader('Access-Control-Allow-Origin', $origin);
        }

        foreach ([null, 'null', 'https://evil.example', 'https://auroracoffee.example.evil.example', 'https://notaurora.example',
            'https://xauroracoffee.example', 'ftp://auroracoffee.example', 'file://', 'chrome-extension://abc'] as $origin) {
            $response = $this->config($workspace, $origin)->assertForbidden();
            $this->assertNull($response->headers->get('Access-Control-Allow-Origin'), (string) $origin);
        }
    }

    public function test_an_unknown_key_is_not_found(): void
    {
        $this->get('/e/abcdefghijkl/config', ['Origin' => 'https://auroracoffee.example'])->assertNotFound();
        $this->get('/e/NOT-A-KEY/config', ['Origin' => 'https://auroracoffee.example'])->assertNotFound();
    }

    public function test_one_workspace_never_serves_another_ones_pop_ups(): void
    {
        $agency = $this->agency();
        $this->subscribe($agency);
        $aurora = $this->setUpWorkspace($agency);
        $fjord = $this->setUpWorkspace($agency, ['fjord.example']);
        $this->livePopup($aurora);

        $this->config($fjord, 'https://fjord.example')->assertOk()->assertJsonCount(0, 'popups');
        // Aurora's key from Fjord's site.
        $this->config($aurora, 'https://fjord.example')->assertForbidden();
    }

    public function test_an_unchanged_config_answers_304(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->livePopup($workspace);

        $etag = $this->config($workspace)->assertOk()->headers->get('ETag');
        $this->assertNotEmpty($etag);

        $this->config($workspace, headers: ['If-None-Match' => $etag])->assertStatus(304)
            ->assertHeader('Access-Control-Allow-Origin', 'https://auroracoffee.example');

        $popup->forceFill(['version' => 4])->save();
        $this->config($workspace, headers: ['If-None-Match' => $etag])->assertOk();
    }

    public function test_ended_pop_ups_and_lapsed_agencies_serve_nothing(): void
    {
        $workspace = $this->setUpWorkspace();
        $this->livePopup($workspace, ['ends_at' => now()->subMinute()->toIso8601String()]);
        $this->livePopup($workspace, ['starts_at' => now()->addDay()->toIso8601String()]);   // the script waits for it
        $this->config($workspace)->assertOk()->assertJsonCount(1, 'popups');

        $lapsed = $this->setUpWorkspace(Agency::factory()->lapsed()->create(), ['lapsed.example']);
        $this->livePopup($lapsed);
        $this->config($lapsed, 'https://lapsed.example')->assertOk()->assertJsonCount(0, 'popups');

        // Back on the trial (a plan published it, then ended inside the trial's 14 days): run-time
        // features are not part of a trial.
        $trial = $this->setUpWorkspace($this->agency(), ['trial.example']);
        $this->livePopup($trial);
        $this->config($trial, 'https://trial.example')->assertOk()->assertJsonCount(0, 'popups');
    }

    public function test_the_config_is_throttled(): void
    {
        // The real limit is high (shared IPs); a low one here shows the route uses it.
        RateLimiter::for('embed', fn (Request $request) => Limit::perMinute(3)->by($request->ip().'|'.$request->route('key')));
        $workspace = $this->setUpWorkspace();
        for ($i = 0; $i < 3; $i++) {
            $this->config($workspace)->assertOk();
        }
        $this->config($workspace)->assertStatus(429);
    }
}

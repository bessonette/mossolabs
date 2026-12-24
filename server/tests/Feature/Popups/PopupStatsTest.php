<?php

namespace Tests\Feature\Popups;

use App\Enums\PopupStatus;
use App\Models\Agency;
use App\Models\Popup;
use App\Models\PopupStat;
use App\Models\Workspace;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\CreatesUsers;
use Tests\Concerns\FakesBilling;
use Tests\TestCase;

/** POST /e/{key}/events (the embed script's reports) and GET …/popups/{id}/stats. */
class PopupStatsTest extends TestCase
{
    use CreatesUsers, FakesBilling, RefreshDatabase;

    private const ORIGIN = 'https://auroracoffee.example';

    private const BASE = '/api/agencies/northwind-studio/workspaces/aurora-coffee/popups';

    private function setUpWorkspace(?Agency $agency = null, array $domains = ['auroracoffee.example']): Workspace
    {
        if ($agency === null) {
            $agency = $this->agency(['name' => 'Northwind Studio']);
            $this->subscribe($agency);
        }

        return $this->workspaceIn($agency, ['name' => 'Aurora Coffee', 'embed_domains' => $domains]);
    }

    private function livePopup(Workspace $workspace): Popup
    {
        $popup = Popup::factory()->for($workspace)->create();
        $popup->forceFill(['status' => PopupStatus::Live, 'published_html' => '<div></div>', 'published_css' => '', 'version' => 1])->save();

        return $popup;
    }

    /** As the script sends it: text/plain, no preflight. */
    private function send(Workspace $workspace, mixed $body, ?string $origin = self::ORIGIN)
    {
        return $this->call('POST', "/e/{$workspace->embed_key}/events", [], [], [],
            array_filter(['HTTP_ORIGIN' => $origin, 'CONTENT_TYPE' => 'text/plain;charset=UTF-8']),
            is_string($body) ? $body : json_encode($body));
    }

    private static function events(array ...$events): array
    {
        return ['events' => array_map(fn ($e) => ['p' => $e[0], 'v' => 1, 't' => $e[1]], $events)];
    }

    public function test_events_add_to_the_days_row(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->livePopup($workspace);

        $this->send($workspace, self::events([$popup->id, 'view'], [$popup->id, 'view'], [$popup->id, 'click']))
            ->assertNoContent()
            ->assertHeader('Access-Control-Allow-Origin', self::ORIGIN)
            ->assertHeader('Vary', 'Origin');
        $this->send($workspace, self::events([$popup->id, 'view'], [$popup->id, 'close']))->assertNoContent();

        $row = PopupStat::sole();
        $this->assertSame([$popup->id, $workspace->id, now()->utc()->toDateString(), 3, 1, 1],
            [$row->popup_id, $row->workspace_id, $row->day->toDateString(), $row->views, $row->clicks, $row->closes]);

        // A new day is a new row.
        $this->travel(1)->days();
        $this->send($workspace, self::events([$popup->id, 'view']))->assertNoContent();
        $this->assertSame([3, 1], PopupStat::orderBy('day')->pluck('views')->all());
    }

    public function test_only_this_sites_live_pop_ups_are_counted(): void
    {
        $workspace = $this->setUpWorkspace();
        $draft = Popup::factory()->for($workspace)->create();
        $paused = $this->livePopup($workspace);
        $paused->forceFill(['status' => PopupStatus::Paused])->save();
        $other = $this->livePopup($this->setUpWorkspace($workspace->agency, ['fjord.example']));
        $live = $this->livePopup($workspace);

        $this->send($workspace, self::events([$draft->id, 'view'], [$other->id, 'view'], [999999, 'view'], [$paused->id, 'click'], [$live->id, 'click']))
            ->assertNoContent();

        // A paused pop-up keeps its snapshot, but is not being served: nothing of it counts
        // (views on it would be billed for a pop-up nobody sees).
        $this->assertSame([[$live->id, 0, 1]], PopupStat::get()->map(fn ($s) => [$s->popup_id, $s->views, $s->clicks])->all());
    }

    public function test_nothing_counts_while_the_agency_cannot_run_pop_ups(): void
    {
        $workspace = $this->setUpWorkspace($this->agency(['name' => 'On trial']));
        $popup = $this->livePopup($workspace);

        $this->send($workspace, self::events([$popup->id, 'view']))->assertNoContent();
        $this->assertSame(0, PopupStat::count());
    }

    public function test_only_the_listed_domains_may_report(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->livePopup($workspace);

        foreach ([null, 'https://evil.example', 'https://auroracoffee.example.evil.example'] as $origin) {
            $this->send($workspace, self::events([$popup->id, 'view']), $origin)->assertForbidden();
        }
        $this->call('POST', '/e/abcdefghijkl/events', [], [], [], ['HTTP_ORIGIN' => self::ORIGIN], json_encode(self::events([1, 'view'])))
            ->assertNotFound();
        $this->assertSame(0, PopupStat::count());
    }

    public function test_a_body_that_is_not_events_is_refused(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->livePopup($workspace);

        $bodies = [
            'empty' => '',
            'not json' => 'views=1',
            'no events' => ['popup' => $popup->id],
            'empty list' => ['events' => []],
            'not a list' => ['events' => ['a' => ['p' => $popup->id, 't' => 'view']]],
            'unknown type' => self::events([$popup->id, 'hover']),
            'id as text' => ['events' => [['p' => (string) $popup->id, 't' => 'view']]],
            'too many' => self::events(...array_fill(0, 11, [$popup->id, 'view'])),
            'too big' => str_repeat(' ', 3000).json_encode(self::events([$popup->id, 'view'])),
        ];
        foreach ($bodies as $label => $body) {
            $this->assertSame(400, $this->send($workspace, $body)->status(), $label);
        }
        $this->assertSame(0, PopupStat::count());
    }

    public function test_events_are_throttled(): void
    {
        RateLimiter::for('embed-events', fn (Request $request) => Limit::perMinute(2)->by($request->ip().'|'.$request->route('key')));
        $workspace = $this->setUpWorkspace();
        $popup = $this->livePopup($workspace);

        $this->send($workspace, self::events([$popup->id, 'view']))->assertNoContent();
        $this->send($workspace, self::events([$popup->id, 'view']))->assertNoContent();
        $this->send($workspace, self::events([$popup->id, 'view']))->assertStatus(429);
    }

    public function test_a_builder_reads_the_numbers_by_day(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->livePopup($workspace);
        $today = now()->utc()->startOfDay();
        foreach ([[0, 10, 2, 1], [3, 5, 1, 0], [40, 99, 9, 9]] as [$ago, $views, $clicks, $closes]) {
            PopupStat::create(['popup_id' => $popup->id, 'workspace_id' => $workspace->id, 'day' => $today->copy()->subDays($ago), 'views' => $views, 'clicks' => $clicks, 'closes' => $closes]);
        }
        $member = $this->memberOf($workspace->agency);
        $workspace->users()->attach($member);
        Sanctum::actingAs($member);

        $week = $this->getJson(self::BASE."/{$popup->id}/stats?days=7")->assertOk()
            ->assertJsonPath('days', 7)
            ->assertJsonPath('from', $today->copy()->subDays(6)->toDateString())
            ->assertJsonPath('to', $today->toDateString())
            ->assertJsonPath('totals', ['views' => 15, 'clicks' => 3, 'closes' => 1, 'submits' => 0])
            ->assertJsonCount(7, 'daily');
        $this->assertSame(['day' => $today->toDateString(), 'views' => 10, 'clicks' => 2, 'closes' => 1, 'submits' => 0], $week->json('daily.6'));
        $this->assertSame(0, $week->json('daily.0.views'));

        $this->getJson(self::BASE."/{$popup->id}/stats")->assertOk()->assertJsonPath('days', 30)->assertJsonPath('totals.views', 15);
        $this->getJson(self::BASE."/{$popup->id}/stats?days=90")->assertOk()->assertJsonPath('totals.views', 114);
        $this->getJson(self::BASE."/{$popup->id}/stats?days=14")->assertUnprocessable()->assertJsonValidationErrors('days');

        // The list shows the last 30 days.
        $this->getJson(self::BASE)->assertOk()
            ->assertJsonPath('0.views_30d', 15)
            ->assertJsonPath('0.clicks_30d', 3);
    }

    public function test_another_agency_cannot_read_the_numbers(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->livePopup($workspace);
        $other = $this->agency(['name' => 'Elsewhere']);
        $otherWorkspace = $this->workspaceIn($other, ['name' => 'Elsewhere client']);

        Sanctum::actingAs($this->ownerOf($other));
        $this->getJson(self::BASE."/{$popup->id}/stats")->assertNotFound();
        $this->getJson("/api/agencies/{$other->slug}/workspaces/{$otherWorkspace->slug}/popups/{$popup->id}/stats")->assertNotFound();

        // A member of this agency not assigned to the client does not see it.
        Sanctum::actingAs($this->memberOf($workspace->agency));
        $this->getJson(self::BASE."/{$popup->id}/stats")->assertNotFound();
    }

    public function test_numbers_go_with_the_pop_up(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->livePopup($workspace);
        $this->send($workspace, self::events([$popup->id, 'view']))->assertNoContent();
        Sanctum::actingAs($this->adminOf($workspace->agency));

        $this->deleteJson(self::BASE."/{$popup->id}")->assertNoContent();
        $this->assertSame(0, PopupStat::count());
    }
}

<?php

namespace Tests\Feature\Popups;

use App\Models\Agency;
use App\Models\Countdown;
use App\Models\CountdownStat;
use App\Models\Workspace;
use App\Services\Countdowns\CountdownGif;
use App\Services\EmailRenderer;
use Carbon\CarbonInterface;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\CreatesUsers;
use Tests\Concerns\FakesBilling;
use Tests\TestCase;

/** Countdowns in emails: the image, what it counts and bills, its look, and who may change it. */
class CountdownImageTest extends TestCase
{
    use CreatesUsers, FakesBilling, RefreshDatabase;

    private Agency $agency;

    private Workspace $workspace;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeBilling();
        $this->agency = $this->agency(['name' => 'Northwind Studio']);
        $this->subscribe($this->agency);
        $this->workspace = $this->workspaceIn($this->agency, ['name' => 'Aurora Coffee']);
        $this->freezeTime();
    }

    private function base(string $what, ?Workspace $workspace = null): string
    {
        $workspace ??= $this->workspace;

        return "/api/agencies/{$workspace->agency->slug}/workspaces/{$workspace->slug}/{$what}";
    }

    private function countdown(array $attributes = []): Countdown
    {
        return Countdown::factory()->for($this->workspace)->create(['name' => 'Winter sale ends', 'ends_at' => now()->addDays(3)->addMinutes(10)->addSeconds(30), ...$attributes]);
    }

    /** The frames of a GIF, read block by block. */
    private static function frames(string $gif): array
    {
        $at = 13 + ((ord($gif[10]) & 0x80) ? 3 * (2 << (ord($gif[10]) & 7)) : 0);
        $frames = [];
        while ($gif[$at] !== "\x3B") {
            if ($gif[$at] === "\x21") {
                $at += 2;
            } else {
                ['x' => $x, 'y' => $y, 'w' => $w, 'h' => $h] = unpack('vx/vy/vw/vh', substr($gif, $at + 1, 8));
                $frames[] = compact('x', 'y', 'w', 'h');
                $packed = ord($gif[$at + 9]);
                $at += 10 + (($packed & 0x80) ? 3 * (2 << ($packed & 7)) : 0) + 1;
            }
            while (($len = ord($gif[$at])) !== 0) {
                $at += $len + 1;
            }
            $at++;
        }

        return $frames;
    }

    /** The colour of the first frame's pixel at ($x, $y) from the bottom-left, as hex. */
    private static function pixel(string $gif, int $x = 4, int $fromBottom = 4): string
    {
        $image = imagecreatefromstring($gif);
        $c = imagecolorsforindex($image, imagecolorat($image, $x, imagesy($image) - 1 - $fromBottom));

        return sprintf('#%02X%02X%02X', $c['red'], $c['green'], $c['blue']);
    }

    private function views(): int
    {
        return (int) DB::table('agency_usage')->where('agency_id', $this->agency->id)->sum('quantity');
    }

    public function test_the_image_is_a_minute_of_the_time_left_and_is_never_cached(): void
    {
        $countdown = $this->countdown();

        $response = $this->get("/c/{$countdown->public_id}.gif")
            ->assertOk()
            ->assertHeader('Content-Type', 'image/gif')
            ->assertHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));

        $gif = $response->getContent();
        $this->assertStringStartsWith('GIF89a', $gif);
        $frames = self::frames($gif);
        $this->assertCount(CountdownGif::SECONDS + 1, $frames);
        // Drawn at twice the email's width; later frames are only the digits that change.
        $this->assertSame(['x' => 0, 'y' => 0, 'w' => 960], array_slice($frames[0], 0, 3));
        $this->assertLessThan(300, $frames[1]['w']);
        $this->assertSame('#FFFFFF', self::pixel($gif));
    }

    public function test_opens_are_counted_and_billed_once_per_reader_a_day(): void
    {
        $countdown = $this->countdown();

        $this->get("/c/{$countdown->public_id}.gif", ['REMOTE_ADDR' => '203.0.113.7'])->assertOk();
        $this->get("/c/{$countdown->public_id}.gif?t=123", ['REMOTE_ADDR' => '203.0.113.7'])->assertOk();
        $this->get("/c/{$countdown->public_id}.gif", ['REMOTE_ADDR' => '203.0.113.8'])->assertOk();

        $this->assertSame(3, CountdownStat::where('countdown_id', $countdown->id)->value('opens'));
        $this->assertSame(2, $this->views());
    }

    public function test_an_ipv6_48_is_one_reader_for_the_bill(): void
    {
        $countdown = $this->countdown();

        $this->get("/c/{$countdown->public_id}.gif", ['REMOTE_ADDR' => '2001:db8:1:1::7'])->assertOk();
        $this->get("/c/{$countdown->public_id}.gif", ['REMOTE_ADDR' => '2001:db8:1:2::7'])->assertOk();
        $this->get("/c/{$countdown->public_id}.gif", ['REMOTE_ADDR' => '2001:db8:2:1::7'])->assertOk();

        $this->assertSame(3, CountdownStat::where('countdown_id', $countdown->id)->value('opens'));
        $this->assertSame(2, $this->views());
    }

    public function test_a_preview_carries_the_band_and_counts_nothing(): void
    {
        $countdown = $this->countdown();

        $gif = $this->get("/c/{$countdown->public_id}.gif?preview=1")->assertOk()->getContent();

        $this->assertSame('#16171A', self::pixel($gif));
        $this->assertSame(0, CountdownStat::count());
        $this->assertSame(0, $this->views());
    }

    public function test_an_agency_not_on_a_plan_gets_the_band_and_nothing_is_counted(): void
    {
        $trial = $this->agency(['name' => 'On trial']);
        $workspace = $this->workspaceIn($trial);
        $countdown = Countdown::factory()->for($workspace)->create(['ends_at' => now()->addDay()]);

        $gif = $this->get("/c/{$countdown->public_id}.gif")->assertOk()->getContent();

        $this->assertSame('#16171A', self::pixel($gif));
        $this->assertSame(0, CountdownStat::count());
    }

    public function test_after_the_deadline_it_shows_what_the_countdown_says_and_counts_nothing(): void
    {
        $text = $this->countdown(['ends_at' => now()->subMinute(), 'after' => 'text', 'ended_text' => 'The sale is over']);
        $zero = $this->countdown(['name' => 'Zero', 'ends_at' => now()->subMinute(), 'after' => 'zero']);

        $this->assertCount(1, self::frames($this->get("/c/{$text->public_id}.gif")->assertOk()->getContent()));
        $this->assertCount(1, self::frames($this->get("/c/{$zero->public_id}.gif")->assertOk()->getContent()));
        $this->assertSame(0, CountdownStat::count());
    }

    public function test_the_last_seconds_end_on_its_text(): void
    {
        // At the start of a window, so the GIF starts now.
        $this->travelTo(now()->startOfMinute());
        $countdown = $this->countdown(['ends_at' => now()->addSeconds(5), 'after' => 'text', 'ended_text' => 'Over']);

        // 5, 4, 3, 2, 1, then the text, whole.
        $frames = self::frames($this->get("/c/{$countdown->public_id}.gif")->getContent());
        $this->assertCount(6, $frames);
        $this->assertSame(960, $frames[5]['w']);
    }

    public function test_one_drawing_serves_a_window_and_a_save_clears_it(): void
    {
        $this->travelTo(now()->setTime(12, 0));
        $countdown = $this->countdown();
        $draws = 0;
        $this->app->extend(CountdownGif::class, function (CountdownGif $gif) use (&$draws) {
            return new class($gif, $draws) extends CountdownGif
            {
                public function __construct(private CountdownGif $inner, private int &$draws) {}

                public function render(Countdown $countdown, CarbonInterface $now, bool $banded = false, ?array $look = null): string
                {
                    $this->draws++;

                    return $this->inner->render($countdown, $now, $banded, $look);
                }
            };
        });
        $open = fn () => $this->get("/c/{$countdown->public_id}.gif")->assertOk()->getContent();

        // Every open in the minute gets the GIF of its start, drawn once.
        $first = $open();
        $this->travelTo(now()->setTime(12, 0, 40));
        $this->assertSame($first, $open());
        $this->assertSame(1, $draws);
        // The next minute is drawn afresh, from its start.
        $this->travelTo(now()->setTime(12, 1, 5));
        $this->assertNotSame($first, $next = $open());
        $this->assertSame(2, $draws);

        // A save clears the window's copy, even one in the same second as the last save.
        $this->travelTo(now()->setTime(12, 1, 6));
        $countdown->update(['ends_at' => $countdown->ends_at->addHour()]);
        $countdown->update(['ends_at' => $countdown->ends_at->addHour()]);
        $this->assertNotSame($next, $open());
        $this->assertSame(3, $draws);
        // A delete clears it too.
        $key = CountdownGif::cacheKey($countdown->refresh(), false, CountdownGif::windowStart(now()));
        $this->assertTrue(cache()->has($key));
        $countdown->delete();
        $this->assertFalse(cache()->has($key));
    }

    public function test_without_seconds_it_is_one_frame(): void
    {
        $countdown = $this->countdown(['gif' => ['units' => 'dhm']]);

        $this->assertCount(1, self::frames($this->get("/c/{$countdown->public_id}.gif")->getContent()));
    }

    public function test_an_unknown_or_evergreen_countdown_draws_nothing(): void
    {
        $evergreen = Countdown::factory()->for($this->workspace)->evergreen()->create();

        $this->get('/c/'.str_repeat('a', 24).'.gif')->assertNotFound()->assertHeader('Content-Type', 'image/gif');
        $gif = $this->get("/c/{$evergreen->public_id}.gif")->assertOk()->getContent();
        $this->assertCount(1, self::frames($gif));
        $this->assertSame(0, CountdownStat::count());
    }

    public function test_slugs_come_from_the_name_and_are_fixed(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));
        $body = ['name' => 'Winter sale ends', 'mode' => 'deadline', 'ends_at' => now()->addDay()->toJSON(), 'after' => 'zero'];

        $first = $this->postJson($this->base('countdowns'), $body)->assertCreated()->assertJsonPath('slug', 'winter-sale-ends');
        $this->postJson($this->base('countdowns'), $body)->assertCreated()->assertJsonPath('slug', 'winter-sale-ends-2');
        $this->postJson($this->base('countdowns'), [...$body, 'slug' => 'sale'])->assertCreated()->assertJsonPath('slug', 'sale');
        $this->postJson($this->base('countdowns'), [...$body, 'slug' => 'sale'])->assertUnprocessable()->assertJsonValidationErrors('slug');
        $this->postJson($this->base('countdowns'), [...$body, 'slug' => 'Not a slug'])->assertUnprocessable()->assertJsonValidationErrors('slug');

        $id = $first->json('id');
        $this->patchJson($this->base("countdowns/$id"), ['slug' => 'other'])->assertUnprocessable()->assertJsonValidationErrors('slug');
        $this->patchJson($this->base("countdowns/$id"), ['name' => 'Renamed'])->assertOk()->assertJsonPath('slug', 'winter-sale-ends');
    }

    public function test_a_long_name_never_leaves_a_hyphen_at_the_end_of_the_slug(): void
    {
        $countdown = $this->countdown(['name' => str_repeat('a', 79).' sale ends']);

        $this->assertSame(str_repeat('a', 79), $countdown->slug);
    }

    public function test_the_resource_has_the_image_and_its_look(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));
        $countdown = $this->countdown();
        Countdown::factory()->for($this->workspace)->evergreen()->create(['name' => 'Welcome']);
        CountdownStat::create(['countdown_id' => $countdown->id, 'day' => now()->subDays(2)->toDateString(), 'opens' => 40]);
        CountdownStat::create(['countdown_id' => $countdown->id, 'day' => now()->subDays(45)->toDateString(), 'opens' => 900]);

        $this->getJson($this->base('countdowns'))->assertOk()
            ->assertJsonPath('0.name', 'Welcome')
            ->assertJsonPath('0.gif_url', null)
            ->assertJsonPath('1.gif_url', url("/c/{$countdown->public_id}.gif"))
            ->assertJsonPath('1.preview_gif_url', url("/c/{$countdown->public_id}.gif?preview=1"))
            ->assertJsonPath('1.opens_30d', 40)
            ->assertJsonPath('1.gif', Countdown::GIF_DEFAULTS);
    }

    public function test_the_look_is_checked_and_stored_whole(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));
        $countdown = $this->countdown();
        $url = $this->base("countdowns/{$countdown->id}");

        $this->patchJson($url, ['gif' => ['background' => 'red']])->assertUnprocessable()->assertJsonValidationErrors('gif.background');
        $this->patchJson($url, ['gif' => ['width' => 2000]])->assertUnprocessable()->assertJsonValidationErrors('gif.width');
        $this->patchJson($url, ['gif' => ['font' => 'comic']])->assertUnprocessable()->assertJsonValidationErrors('gif.font');
        $this->patchJson($url, ['gif' => ['script' => 'x']])->assertUnprocessable()->assertJsonValidationErrors('gif');
        $this->patchJson($url, ['gif' => ['labels' => ['d' => str_repeat('x', 17)]]])->assertUnprocessable()->assertJsonValidationErrors('gif.labels.d');

        $this->patchJson($url, ['gif' => ['background' => '#16171a', 'labels' => null, 'units' => 'hms']])->assertOk()
            ->assertJsonPath('gif.background', '#16171A')
            ->assertJsonPath('gif.labels', null)
            ->assertJsonPath('gif.width', 480);
        $this->assertSame(array_keys(Countdown::GIF_DEFAULTS), array_keys($countdown->fresh()->gif));

        // An emptied label is no label under that unit.
        $this->patchJson($url, ['gif' => ['labels' => ['d' => 'Days', 'h' => 'Hours', 'm' => 'Minutes', 's' => '']]])->assertOk()
            ->assertJsonPath('gif.labels.s', '');
        $this->get("/c/{$countdown->public_id}.gif")->assertOk();
    }

    public function test_tile_looks_are_checked_and_stored_typed(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));
        $countdown = $this->countdown();
        $url = $this->base("countdowns/{$countdown->id}");

        foreach (['layout' => 'flip', 'tile' => 'white', 'split' => 'yes', 'radius' => 30, 'border' => 'red', 'shadow' => 'x', 'separator' => 'dot', 'gap' => 40, 'digit_gap' => 13, 'font' => 'Comic Sans'] as $key => $bad) {
            $this->patchJson($url, ['gif' => [$key => $bad]])->assertUnprocessable()->assertJsonValidationErrors("gif.$key");
        }

        $this->patchJson($url, ['gif' => ['layout' => 'digits', 'tile' => '#ffffff', 'split' => true, 'radius' => 4, 'border' => '#c8102e', 'shadow' => 1, 'separator' => 'none', 'gap' => 18, 'digit_gap' => 2, 'font' => 'bebas-neue']])->assertOk()
            ->assertJsonPath('gif.tile', '#FFFFFF')
            ->assertJsonPath('gif.border', '#C8102E')
            ->assertJsonPath('gif.shadow', true)
            ->assertJsonPath('gif.gap', 18)
            ->assertJsonPath('gif.font', 'bebas-neue');
        $this->get("/c/{$countdown->public_id}.gif")->assertOk();

        // A gap of 0 is not the automatic one.
        $this->patchJson($url, ['gif' => ['gap' => 0]])->assertOk()->assertJsonPath('gif.gap', 0);
        $plain = $this->countdown(['name' => 'Plain', 'gif' => null]);
        $this->patchJson($this->base("countdowns/{$plain->id}"), ['gif' => ['gap' => 0]])->assertOk()->assertJsonPath('gif.gap', 0);

        // Back to the defaults: no border, and the gap the size gives.
        $this->patchJson($url, ['gif' => ['border' => null, 'gap' => null]])->assertOk()
            ->assertJsonPath('gif.border', null)
            ->assertJsonPath('gif.gap', null)
            ->assertJsonPath('gif.layout', 'plain');
    }

    public function test_a_tile_look_draws_tiles_and_keeps_their_colours_exact(): void
    {
        $countdown = $this->countdown();
        $gif = app(CountdownGif::class);
        $look = ['layout' => 'digits', 'tile' => '#FFFFFF', 'split' => true, 'background' => '#C8102E', 'color' => '#C8102E', 'label_color' => '#FFFFFF', 'separator' => 'none'];
        $image = imagecreatefromstring($gif->render($countdown, now(), look: $look));
        $at = function (int $x, int $y) use ($image) {
            $c = imagecolorsforindex($image, imagecolorat($image, $x, $y));

            return sprintf('#%02X%02X%02X', $c['red'], $c['green'], $c['blue']);
        };
        // The first tile starts at the margin (4% of the width), at the top as at the left.
        $pad = (int) round(imagesx($image) * 0.04);
        $this->assertSame('#C8102E', $at($pad - 4, $pad + 4));
        $this->assertSame('#FFFFFF', $at($pad + 3, $pad + 3));
        // Its lower half is 8% darker, as the pop-up's (lib/looks/countdown.ts `shade`).
        $this->assertSame('#EBEBEB', CountdownGif::shade('#FFFFFF', 0.08));
        $bottom = $pad;
        while ($at($pad + 3, $bottom + 1) !== '#C8102E') {
            $bottom++;
        }
        $this->assertSame('#EBEBEB', $at($pad + 3, $bottom - 3));
    }

    public function test_the_image_stays_within_its_byte_budget(): void
    {
        // Each open downloads it: a minute of a full clock, the heaviest look, at the widest.
        $countdown = $this->countdown(['ends_at' => now()->addDays(3)->addHours(4)->addMinutes(5)->addSeconds(30)]);
        $gif = app(CountdownGif::class);

        $plain = strlen($gif->render($countdown, now(), look: ['width' => 600]));
        $tiles = strlen($gif->render($countdown, now(), banded: true, look: [
            'width' => 600, 'layout' => 'digits', 'tile' => '#222222', 'color' => '#F5C518', 'split' => true,
            'radius' => 12, 'shadow' => true, 'border' => '#C8102E', 'font' => 'abril-fatface',
        ]));

        $this->assertLessThan(100_000, $plain);
        $this->assertLessThan(200_000, $tiles);
    }

    public function test_once_in_emails_only_managers_change_its_timing_or_look_or_delete_it(): void
    {
        $member = $this->memberOf($this->agency);
        $this->workspace->users()->attach($member);
        $countdown = $this->countdown();
        $url = $this->base("countdowns/{$countdown->id}");

        // Opened 40 days ago only: not in emails any more.
        $old = CountdownStat::create(['countdown_id' => $countdown->id, 'day' => now()->subDays(40)->toDateString(), 'opens' => 3]);
        Sanctum::actingAs($member);
        $this->patchJson($url, ['gif' => ['color' => '#C8102E']])->assertOk();

        $old->update(['day' => now()->toDateString()]);
        $this->patchJson($url, ['gif' => ['color' => '#000000']])->assertForbidden()->assertJsonPath('message', fn ($m) => str_contains($m, 'in emails'));
        $this->patchJson($url, ['ends_at' => now()->addDays(9)->toJSON()])->assertForbidden();
        $this->patchJson($url, ['name' => 'Renamed'])->assertOk();
        // The same look again is not a change, nor the defaults sent back for one saved with none.
        $this->patchJson($url, ['gif' => $this->getJson($url)->json('gif')])->assertOk();
        $plain = $this->countdown(['name' => 'Plain', 'gif' => null]);
        CountdownStat::create(['countdown_id' => $plain->id, 'day' => now()->toDateString(), 'opens' => 1]);
        $this->patchJson($this->base("countdowns/{$plain->id}"), ['gif' => Countdown::GIF_DEFAULTS])->assertOk();
        $this->assertNull($plain->fresh()->gif);
        $this->deleteJson($url)->assertForbidden();

        Sanctum::actingAs($this->adminOf($this->agency));
        $this->patchJson($url, ['gif' => ['color' => '#000000']])->assertOk();
        $this->deleteJson($url)->assertNoContent();
    }

    public function test_the_preview_draws_a_draft_for_whoever_builds(): void
    {
        $member = $this->memberOf($this->agency);
        $this->workspace->users()->attach($member);
        Sanctum::actingAs($member);
        $body = ['mode' => 'deadline', 'ends_at' => now()->addHour()->toJSON(), 'after' => 'zero', 'gif' => ['background' => '#C8102E']];

        $gif = $this->postJson($this->base('countdowns/preview'), $body)->assertOk()->assertHeader('Content-Type', 'image/gif')->getContent();
        $this->assertSame('#C8102E', self::pixel($gif));

        $this->postJson($this->base('countdowns/preview'), [...$body, 'ends_at' => null])->assertUnprocessable()->assertJsonValidationErrors('ends_at');
        $this->assertSame(0, CountdownStat::count());
    }

    public function test_a_server_render_shows_the_preview_image(): void
    {
        $countdown = $this->countdown(['slug' => 'winter-sale']);
        Countdown::factory()->for($this->workspace)->evergreen()->create(['name' => 'Welcome']);
        $mjml = '<mjml><mj-body><mj-section><mj-column><mj-image src="countdown:winter-sale" /><mj-image src="countdown:welcome" /></mj-column></mj-section></mj-body></mjml>';

        $result = app(EmailRenderer::class)->render($this->workspace, $mjml);

        $this->assertStringContainsString(url("/c/{$countdown->public_id}.gif?preview=1"), $result->html);
        $this->assertStringContainsString('counts from each visitor', $result->warnings[0]['message']);
    }

    public function test_another_agency_cannot_preview_here(): void
    {
        $other = $this->agency(['name' => 'Elsewhere']);
        Sanctum::actingAs($this->ownerOf($other));

        $this->postJson($this->base('countdowns/preview'), ['mode' => 'deadline', 'ends_at' => now()->addHour()->toJSON(), 'after' => 'zero'])->assertNotFound();
    }
}

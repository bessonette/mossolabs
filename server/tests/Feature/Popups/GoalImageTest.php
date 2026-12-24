<?php

namespace Tests\Feature\Popups;

use App\Enums\GoalFormat;
use App\Models\Agency;
use App\Models\Goal;
use App\Models\GoalStat;
use App\Models\Workspace;
use App\Services\EmailRenderer;
use App\Services\Goals\GoalImage;
use App\Services\Goals\GoalNumbers;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\CreatesUsers;
use Tests\Concerns\FakesBilling;
use Tests\TestCase;

/** Goals in emails: the image, its numbers, what it counts and bills, its look, and who may change it. */
class GoalImageTest extends TestCase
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
    }

    private function base(string $what, ?Workspace $workspace = null): string
    {
        $workspace ??= $this->workspace;

        return "/api/agencies/{$workspace->agency->slug}/workspaces/{$workspace->slug}/{$what}";
    }

    private function goal(array $attributes = []): Goal
    {
        return Goal::factory()->for($this->workspace)->create(['name' => 'Coffee for the food bank', 'current' => 3120, 'target' => 5000,
            'format' => GoalFormat::Currency, 'currency' => 'USD', ...$attributes]);
    }

    /** The colour of the image's pixel at ($x, $y) from the bottom-left, as hex. */
    private static function pixel(string $png, int $x = 4, int $fromBottom = 4): string
    {
        $image = imagecreatefromstring($png);
        $c = imagecolorsforindex($image, imagecolorat($image, $x, imagesy($image) - 1 - $fromBottom));

        return sprintf('#%02X%02X%02X', $c['red'], $c['green'], $c['blue']);
    }

    private function views(): int
    {
        return (int) DB::table('agency_usage')->where('agency_id', $this->agency->id)->sum('quantity');
    }

    public function test_the_image_is_a_png_of_the_goal_now_and_is_never_cached(): void
    {
        $goal = $this->goal();

        $response = $this->get("/g/{$goal->public_id}.png")
            ->assertOk()
            ->assertHeader('Content-Type', 'image/png')
            ->assertHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));

        $image = imagecreatefromstring($response->getContent());
        // Drawn at twice the email's width.
        $this->assertSame(960, imagesx($image));
        $this->assertSame('#FFFFFF', self::pixel($response->getContent()));
    }

    public function test_the_bar_is_filled_as_far_as_the_goal_is_and_moves_with_it(): void
    {
        $goal = $this->goal(['image' => ['text' => '', 'fill' => '#C8102E', 'track' => '#EEEEEE', 'radius' => 0, 'height' => 20]]);
        $png = fn () => app(GoalImage::class)->render($goal->fresh());
        // The bar runs from 4% to 96% of 960; a third along is filled at 62%, at 80% it is not.
        $at = function (string $bytes, float $share) {
            $image = imagecreatefromstring($bytes);
            $x = (int) round(38 + $share * (960 - 76));
            $c = imagecolorsforindex($image, imagecolorat($image, $x, intdiv(imagesy($image), 2)));

            return sprintf('#%02X%02X%02X', $c['red'], $c['green'], $c['blue']);
        };

        $this->assertSame('#C8102E', $at($png(), 0.33));
        $this->assertSame('#EEEEEE', $at($png(), 0.8));

        $goal->update(['current' => 4500]);
        $this->assertSame('#C8102E', $at($png(), 0.8));
    }

    public function test_its_numbers_are_the_pop_ups(): void
    {
        $goal = $this->goal(['current' => 45_000, 'target' => 50_000, 'start' => 40_000, 'stretch' => [75_000, 60_000], 'supporters' => 1240,
            'milestones' => [['amount' => 42_500, 'label' => 'Match'], ['amount' => 47_500, 'label' => ''], ['amount' => 55_000, 'label' => 'Later']]]);

        $this->assertSame(50_000, GoalNumbers::target($goal));
        $this->assertEqualsWithDelta(0.5, GoalNumbers::share($goal), 0.0001);
        $this->assertEqualsWithDelta(0.9, GoalNumbers::percent($goal), 0.0001);
        $this->assertSame([['at' => 0.25, 'label' => 'Match', 'reached' => true], ['at' => 0.75, 'label' => '', 'reached' => false]], GoalNumbers::marks($goal));
        $this->assertSame('$45,000 of $50,000 (90%), $5,000 to go, 1,240 donors {nope}', GoalNumbers::text($goal, '{current} of {target} ({percent}), {left} to go, {supporters} donors {nope}'));

        $goal->current = 52_000;
        $this->assertSame(60_000, GoalNumbers::target($goal));
        $this->assertSame('$52,000 of $60,000', GoalNumbers::text($goal, '{current} of {target}'));
        $goal->current = 90_000;
        $this->assertSame(75_000, GoalNumbers::target($goal));
        $this->assertSame(1.0, GoalNumbers::share($goal));

        $goal->supporters = null;
        $this->assertSame('', GoalNumbers::text($goal, '{supporters} donors'));
        $goal->format = GoalFormat::Number;
        $this->assertSame('90,000', GoalNumbers::amount($goal, 90_000));
    }

    public function test_a_ring_fits_its_image_and_a_sliver_is_not_drawn_full(): void
    {
        // The bottom of the ring: track colour at 0.1%, fill colour once full.
        $bottom = function (Goal $goal) {
            $image = imagecreatefromstring(app(GoalImage::class)->render($goal, false, ['shape' => 'ring', 'text' => '', 'width' => 300, 'size' => 120, 'track' => '#EEEEEE', 'fill' => '#C8102E', 'height' => 20]));
            $c = imagecolorsforindex($image, imagecolorat($image, intdiv(imagesx($image), 2), imagesy($image) - 1 - 24 - 20));

            return sprintf('#%02X%02X%02X', $c['red'], $c['green'], $c['blue']);
        };
        $this->assertSame('#EEEEEE', $bottom($this->goal(['current' => 1, 'target' => 1000])));
        $this->assertSame('#C8102E', $bottom($this->goal(['name' => 'Full', 'current' => 1000, 'target' => 1000])));

        // A ring as large as the rules allow, on the narrowest image, with text: all of it inside.
        $goal = $this->goal(['name' => 'Narrow']);
        $image = imagecreatefromstring(app(GoalImage::class)->render($goal, false, ['shape' => 'ring', 'width' => 240, 'size' => 240, 'background' => '#FFFFFF']));
        $this->assertSame(480, imagesx($image));
        $c = imagecolorsforindex($image, imagecolorat($image, 479, intdiv(imagesy($image), 2)));
        $this->assertSame([255, 255, 255], [$c['red'], $c['green'], $c['blue']]);
    }

    public function test_opens_are_counted_and_billed_once_per_reader_a_day(): void
    {
        $goal = $this->goal();

        $this->get("/g/{$goal->public_id}.png", ['REMOTE_ADDR' => '203.0.113.7'])->assertOk();
        $this->get("/g/{$goal->public_id}.png?t=123", ['REMOTE_ADDR' => '203.0.113.7'])->assertOk();
        $this->get("/g/{$goal->public_id}.png", ['REMOTE_ADDR' => '203.0.113.8'])->assertOk();

        $this->assertSame(3, GoalStat::where('goal_id', $goal->id)->value('opens'));
        $this->assertSame(2, $this->views());
    }

    public function test_a_preview_carries_the_band_and_counts_nothing(): void
    {
        $goal = $this->goal();

        $png = $this->get("/g/{$goal->public_id}.png?preview=1")->assertOk()->getContent();

        $this->assertSame('#16171A', self::pixel($png));
        $this->assertSame(0, GoalStat::count());
        $this->assertSame(0, $this->views());
    }

    public function test_an_agency_not_on_a_plan_gets_the_band_and_nothing_is_counted(): void
    {
        // On the trial: not on a plan.
        $trial = $this->agency(['name' => 'On trial']);
        $goal = Goal::factory()->for($this->workspaceIn($trial))->create();

        $png = $this->get("/g/{$goal->public_id}.png")->assertOk()->getContent();

        $this->assertSame('#16171A', self::pixel($png));
        $this->assertSame(0, GoalStat::count());
    }

    public function test_an_unknown_goal_draws_nothing(): void
    {
        $png = $this->get('/g/'.str_repeat('a', 24).'.png')->assertNotFound()->assertHeader('Content-Type', 'image/png')->getContent();

        $image = imagecreatefromstring($png);
        $this->assertSame([1, 1], [imagesx($image), imagesy($image)]);
    }

    public function test_slugs_come_from_the_name_and_are_fixed(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));

        $a = $this->postJson($this->base('goals'), ['name' => 'Food bank', 'current' => 0, 'target' => 100, 'format' => 'number'])->assertCreated();
        $b = $this->postJson($this->base('goals'), ['name' => 'Food bank', 'current' => 0, 'target' => 100, 'format' => 'number'])->assertCreated();
        $this->assertSame(['food-bank', 'food-bank-2'], [$a->json('slug'), $b->json('slug')]);
        $this->postJson($this->base('goals'), ['name' => 'Other', 'slug' => 'food-bank', 'current' => 0, 'target' => 100, 'format' => 'number'])
            ->assertUnprocessable()->assertJsonValidationErrors('slug');

        $this->patchJson($this->base("goals/{$a->json('id')}"), ['slug' => 'renamed'])->assertUnprocessable()->assertJsonValidationErrors('slug');
    }

    public function test_the_resource_has_the_image_and_its_look(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));
        $goal = $this->goal(['image' => ['shape' => 'ring']]);

        $this->getJson($this->base("goals/{$goal->id}"))
            ->assertOk()
            ->assertJsonPath('slug', 'coffee-for-the-food-bank')
            ->assertJsonPath('image', [...Goal::IMAGE_DEFAULTS, 'shape' => 'ring'])
            ->assertJsonPath('image_url', url("/g/{$goal->public_id}.png"))
            ->assertJsonPath('preview_image_url', url("/g/{$goal->public_id}.png?preview=1"))
            ->assertJsonPath('opens_30d', 0);
    }

    public function test_the_look_is_checked_and_stored_whole(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));
        $goal = $this->goal();
        $url = $this->base("goals/{$goal->id}");

        $this->patchJson($url, ['image' => ['shape' => 'pie', 'fill' => 'red', 'width' => 900, 'font' => 'comic', 'segments' => 1, 'extra' => 1]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['image', 'image.shape', 'image.fill', 'image.width', 'image.font', 'image.segments']);
        $this->patchJson($url, ['image' => ['text' => str_repeat('x', 121)]])->assertUnprocessable()->assertJsonValidationErrors('image.text');

        $this->patchJson($url, ['image' => ['shape' => 'thermometer', 'fill' => '#c8102e', 'text' => '', 'milestones' => '1', 'length' => '160']])->assertOk();
        $image = $goal->fresh()->image;
        $this->assertSame(array_keys(Goal::IMAGE_DEFAULTS), array_keys($image));
        $this->assertSame(['thermometer', '#C8102E', '', true, 160], [$image['shape'], $image['fill'], $image['text'], $image['milestones'], $image['length']]);
        // Its numbers are still anyone's to change, and do not touch the look.
        $this->patchJson($url, ['current' => 4000])->assertOk()->assertJsonPath('image.shape', 'thermometer');
    }

    public function test_every_shape_draws_within_its_byte_budget(): void
    {
        $goal = $this->goal(['supporters' => 312, 'milestones' => [['amount' => 2500, 'label' => 'Halfway'], ['amount' => 4000, 'label' => 'Board match']]]);
        foreach (Goal::SHAPES as $shape) {
            $bytes = app(GoalImage::class)->render($goal, true, ['shape' => $shape, 'width' => 600, 'milestones' => true, 'supporters_text' => '{supporters} donors', 'length' => 400, 'size' => 240]);
            $this->assertNotFalse(imagecreatefromstring($bytes), $shape);
            $this->assertLessThan(80_000, strlen($bytes), $shape);
        }
    }

    public function test_once_in_emails_only_managers_change_its_look_or_delete_it(): void
    {
        $member = $this->memberOf($this->agency);
        $this->workspace->users()->attach($member);
        $goal = $this->goal();
        $url = $this->base("goals/{$goal->id}");

        // Opened 40 days ago only: not in emails any more.
        $old = GoalStat::create(['goal_id' => $goal->id, 'day' => now()->subDays(40)->toDateString(), 'opens' => 3]);
        Sanctum::actingAs($member);
        $this->patchJson($url, ['image' => ['fill' => '#C8102E']])->assertOk();

        $old->update(['day' => now()->toDateString()]);
        $this->patchJson($url, ['image' => ['fill' => '#000000']])->assertForbidden()->assertJsonPath('message', fn ($m) => str_contains($m, 'in emails'));
        // The numbers are still a member's to move: that is the point of a goal.
        $this->patchJson($url, ['current' => 4100, 'supporters' => 400])->assertOk();
        // The same look again is not a change, nor the defaults sent back for one saved with none.
        $this->patchJson($url, ['image' => $this->getJson($url)->json('image')])->assertOk();
        $plain = $this->goal(['name' => 'Plain']);
        GoalStat::create(['goal_id' => $plain->id, 'day' => now()->toDateString(), 'opens' => 1]);
        $this->patchJson($this->base("goals/{$plain->id}"), ['image' => Goal::IMAGE_DEFAULTS])->assertOk();
        $this->assertNull($plain->fresh()->image);
        $this->deleteJson($url)->assertForbidden();

        Sanctum::actingAs($this->adminOf($this->agency));
        $this->patchJson($url, ['image' => ['fill' => '#000000']])->assertOk();
        $this->deleteJson($url)->assertNoContent();
    }

    public function test_the_preview_draws_a_draft_for_whoever_builds(): void
    {
        $member = $this->memberOf($this->agency);
        $this->workspace->users()->attach($member);
        Sanctum::actingAs($member);
        $body = ['current' => 10, 'target' => 100, 'format' => 'currency', 'currency' => 'eur', 'image' => ['background' => '#C8102E']];

        $png = $this->postJson($this->base('goals/preview'), $body)->assertOk()->assertHeader('Content-Type', 'image/png')->getContent();
        $this->assertSame('#C8102E', self::pixel($png));

        $this->postJson($this->base('goals/preview'), [...$body, 'target' => 0])->assertUnprocessable()->assertJsonValidationErrors('target');
        $this->assertSame(0, GoalStat::count());
    }

    public function test_a_change_to_the_goal_clears_its_drawing(): void
    {
        $this->travelTo(now()->startOfSecond());
        $goal = $this->goal();
        $open = fn () => $this->get("/g/{$goal->public_id}.png")->assertOk()->getContent();
        $before = $open();
        $this->assertSame($before, $open());

        // New numbers in the same second as the last save: the next open draws them, even when
        // a drawing of the old numbers, begun before the save, is kept after it.
        $stale = GoalImage::cacheKey($goal->refresh(), false);
        $goal->update(['current' => 4800]);
        cache()->put($stale, base64_encode($before), 300);
        $this->assertNotSame($before, $open());
        $key = GoalImage::cacheKey($goal->refresh(), false);
        $this->assertTrue(cache()->has($key));
        $goal->delete();
        $this->assertFalse(cache()->has($key));
    }

    public function test_a_server_render_shows_the_preview_image(): void
    {
        $goal = $this->goal(['slug' => 'food-bank']);
        $mjml = '<mjml><mj-body><mj-section><mj-column><mj-image src="goal:food-bank" /><mj-image src="goal:nope" /></mj-column></mj-section></mj-body></mjml>';

        $result = app(EmailRenderer::class)->render($this->workspace, $mjml);

        $this->assertStringContainsString(url("/g/{$goal->public_id}.png?preview=1"), $result->html);
        $this->assertStringContainsString('Goal "nope" is not among', $result->warnings[0]['message']);
    }

    public function test_another_agency_cannot_preview_here(): void
    {
        $other = $this->agency(['name' => 'Elsewhere']);
        Sanctum::actingAs($this->ownerOf($other));

        $this->postJson($this->base('goals/preview'), ['current' => 1, 'target' => 2, 'format' => 'number'])->assertNotFound();
    }
}

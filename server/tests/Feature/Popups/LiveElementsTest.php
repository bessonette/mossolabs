<?php

namespace Tests\Feature\Popups;

use App\Enums\CountdownMode;
use App\Enums\PopupStatus;
use App\Models\Agency;
use App\Models\Countdown;
use App\Models\Goal;
use App\Models\Popup;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\Concerns\FakesBilling;
use Tests\TestCase;

/** Countdowns and goals: their API, who may change them while live, publishing and the embed. */
class LiveElementsTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, FakesBilling, RefreshDatabase;

    private Agency $agency;

    private Workspace $workspace;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeBilling();
        $this->agency = $this->agency(['name' => 'Northwind Studio']);
        $this->subscribe($this->agency);
        $this->workspace = $this->workspaceIn($this->agency, ['name' => 'Aurora Coffee', 'embed_domains' => ['auroracoffee.example']]);
    }

    private function base(string $what, ?Workspace $workspace = null): string
    {
        $workspace ??= $this->workspace;

        return "/api/agencies/{$workspace->agency->slug}/workspaces/{$workspace->slug}/{$what}";
    }

    /** A pop-up whose draft shows these elements. */
    private function popupWith(array $content): Popup
    {
        return Popup::factory()->for($this->workspace)->create(['kind' => 'bar_top', 'data' => ['root' => ['props' => []], 'content' => $content]]);
    }

    private static function countdownNode(mixed $id, string $key = 'Countdown-1'): array
    {
        return ['type' => 'Countdown', 'props' => ['id' => $key, 'countdown' => $id, 'units' => 'dhms']];
    }

    private static function goalNode(mixed $id, string $key = 'Goal-1'): array
    {
        return ['type' => 'Goal', 'props' => ['id' => $key, 'goal' => $id, 'show' => 'both', 'label' => 'raised']];
    }

    /** As PopupPublisher leaves it, without running the render. */
    private function live(Popup $popup, array $refs): Popup
    {
        $popup->forceFill([
            'status' => PopupStatus::Live, 'published_html' => '<div></div>', 'published_css' => '', 'published_kind' => $popup->kind,
            'published_rules' => Popup::DEFAULT_RULES, 'published_refs' => $refs, 'version' => 1, 'published_at' => now(),
        ])->save();

        return $popup;
    }

    public function test_a_builder_makes_and_edits_countdowns(): void
    {
        Sanctum::actingAs($this->memberOf($this->agency));
        $this->workspace->users()->attach(auth()->id());

        $id = $this->postJson($this->base('countdowns'), [
            'name' => 'Winter sale ends', 'mode' => 'deadline', 'ends_at' => '2027-01-31T23:59:00-05:00',
            'timezone' => 'America/New_York', 'after' => 'hide_popup', 'duration' => 900,
        ])->assertCreated()
            ->assertJsonPath('ends_at', '2027-02-01T04:59:00.000000Z')
            ->assertJsonPath('timezone', 'America/New_York')
            // A deadline keeps no duration.
            ->assertJsonPath('duration', null)
            ->assertJsonPath('used_by', [])
            ->json('id');

        // A PATCH sends only what changes; it is checked as the result would be.
        $this->patchJson($this->base("countdowns/$id"), ['mode' => 'evergreen'])->assertUnprocessable()->assertJsonValidationErrors('duration');
        $this->patchJson($this->base("countdowns/$id"), ['mode' => 'evergreen', 'duration' => 900])->assertOk()
            ->assertJsonPath('mode', 'evergreen')
            ->assertJsonPath('ends_at', null)
            ->assertJsonPath('name', 'Winter sale ends');
        $this->patchJson($this->base("countdowns/$id"), ['after' => 'text'])->assertUnprocessable()->assertJsonValidationErrors('ended_text');
        $this->patchJson($this->base("countdowns/$id"), ['after' => 'text', 'ended_text' => 'The sale is over.'])->assertOk()->assertJsonPath('ended_text', 'The sale is over.');
        $this->patchJson($this->base("countdowns/$id"), ['after' => 'zero'])->assertOk()->assertJsonPath('ended_text', null);

        $this->getJson($this->base('countdowns'))->assertOk()->assertJsonCount(1)->assertJsonPath('0.id', $id);
        $this->deleteJson($this->base("countdowns/$id"))->assertNoContent();
        $this->assertSame(0, Countdown::count());
    }

    public function test_countdown_validation(): void
    {
        Sanctum::actingAs($this->adminOf($this->agency));

        $this->postJson($this->base('countdowns'), [])->assertUnprocessable()->assertJsonValidationErrors(['name', 'mode', 'after']);
        $this->postJson($this->base('countdowns'), ['name' => 'x', 'mode' => 'deadline', 'after' => 'zero'])->assertUnprocessable()->assertJsonValidationErrors('ends_at');
        $this->postJson($this->base('countdowns'), ['name' => 'x', 'mode' => 'evergreen', 'after' => 'zero', 'duration' => 30])->assertUnprocessable()->assertJsonValidationErrors('duration');
        $this->postJson($this->base('countdowns'), ['name' => 'x', 'mode' => 'deadline', 'after' => 'zero', 'ends_at' => '2027-01-01T00:00:00Z', 'timezone' => 'Mars/Olympus'])->assertUnprocessable()->assertJsonValidationErrors('timezone');
        $this->postJson($this->base('countdowns'), ['name' => 'x', 'mode' => 'soon', 'after' => 'explode'])->assertUnprocessable()->assertJsonValidationErrors(['mode', 'after']);
        // Older names browsers still report (Chrome's Intl says Asia/Calcutta) are zones too.
        $this->postJson($this->base('countdowns'), ['name' => 'x', 'mode' => 'deadline', 'after' => 'zero', 'ends_at' => '2027-01-01T00:00:00+05:30', 'timezone' => 'Asia/Calcutta'])
            ->assertCreated()->assertJsonPath('ends_at', '2026-12-31T18:30:00.000000Z');
    }

    public function test_a_builder_makes_goals_and_moves_their_numbers(): void
    {
        Sanctum::actingAs($this->adminOf($this->agency));

        $this->postJson($this->base('goals'), ['name' => 'Food bank', 'current' => 0, 'target' => 5000, 'format' => 'currency'])
            ->assertUnprocessable()->assertJsonValidationErrors('currency');
        $this->postJson($this->base('goals'), ['name' => 'Food bank', 'current' => -1, 'target' => 0, 'format' => 'number'])
            ->assertUnprocessable()->assertJsonValidationErrors(['current', 'target']);

        $id = $this->postJson($this->base('goals'), ['name' => 'Food bank', 'current' => 1200, 'target' => 5000, 'format' => 'currency', 'currency' => 'usd'])
            ->assertCreated()->assertJsonPath('currency', 'USD')->json('id');
        // Past the target is fine: the bar stops full.
        $this->patchJson($this->base("goals/$id"), ['current' => 6200])->assertOk()
            ->assertJsonPath('current', 6200)->assertJsonPath('target', 5000)->assertJsonPath('name', 'Food bank');
        $this->patchJson($this->base("goals/$id"), ['format' => 'number'])->assertOk()->assertJsonPath('currency', null);
    }

    public function test_a_goal_has_a_start_supporters_milestones_and_stretch_targets(): void
    {
        Sanctum::actingAs($this->adminOf($this->agency));
        $body = ['name' => 'Appeal', 'current' => 41_000, 'target' => 50_000, 'format' => 'number'];

        $created = $this->postJson($this->base('goals'), $body)->assertCreated();
        $created->assertJsonPath('start', 0)->assertJsonPath('supporters', null)->assertJsonPath('milestones', [])->assertJsonPath('stretch', []);
        $id = $created->json('id');

        $this->patchJson($this->base("goals/$id"), [
            'start' => 40_000,
            'supporters' => 312,
            'milestones' => [['amount' => 45_000, 'label' => ' Match unlocked '], ['amount' => 42_000, 'label' => null]],
            'stretch' => [75_000, 60_000],
        ])->assertOk()
            ->assertJsonPath('start', 40_000)
            ->assertJsonPath('supporters', 312)
            // By amount, labels trimmed.
            ->assertJsonPath('milestones', [['amount' => 42_000, 'label' => ''], ['amount' => 45_000, 'label' => 'Match unlocked']])
            ->assertJsonPath('stretch', [60_000, 75_000]);

        // Moving the number keeps the rest.
        $this->patchJson($this->base("goals/$id"), ['current' => 52_000])->assertOk()
            ->assertJsonPath('stretch', [60_000, 75_000])->assertJsonPath('milestones.1.label', 'Match unlocked');

        // Emptied: none.
        $this->patchJson($this->base("goals/$id"), ['milestones' => [], 'stretch' => null, 'supporters' => null])->assertOk()
            ->assertJsonPath('milestones', [])->assertJsonPath('stretch', [])->assertJsonPath('supporters', null);

        $this->patchJson($this->base("goals/$id"), ['start' => 50_000])->assertUnprocessable()
            ->assertJsonValidationErrors(['start' => 'Start the bar below the target.']);
        $this->patchJson($this->base("goals/$id"), ['stretch' => [45_000]])->assertUnprocessable()
            ->assertJsonValidationErrors(['stretch.0' => 'above the first target']);
        $this->patchJson($this->base("goals/$id"), ['stretch' => [60_000, 60_000]])->assertUnprocessable()->assertJsonValidationErrors('stretch.0');
        $this->patchJson($this->base("goals/$id"), ['milestones' => [['amount' => 'x', 'colour' => 'red']]])->assertUnprocessable()
            ->assertJsonValidationErrors(['milestones.0', 'milestones.0.amount']);
        $this->patchJson($this->base("goals/$id"), ['milestones' => array_fill(0, 11, ['amount' => 1])])->assertUnprocessable()->assertJsonValidationErrors('milestones');
        $this->patchJson($this->base("goals/$id"), ['supporters' => -1])->assertUnprocessable()->assertJsonValidationErrors('supporters');
    }

    public function test_used_by_lists_drafts_and_live_pop_ups(): void
    {
        $countdown = Countdown::factory()->for($this->workspace)->create();
        $goal = Goal::factory()->for($this->workspace)->create();
        $draft = $this->popupWith([self::countdownNode($countdown->id)]);
        $draft->update(['name' => 'A draft']);
        // Live with the goal; its draft has since dropped it.
        $live = $this->live($this->popupWith([]), ['countdowns' => [], 'goals' => [$goal->id]]);
        $live->update(['name' => 'B live']);
        Sanctum::actingAs($this->adminOf($this->agency));

        $this->getJson($this->base('countdowns'))->assertOk()->assertJsonPath('0.used_by', [['id' => $draft->id, 'name' => 'A draft', 'live' => false]]);
        $this->getJson($this->base("goals/{$goal->id}"))->assertOk()->assertJsonPath('used_by', [['id' => $live->id, 'name' => 'B live', 'live' => true]]);
    }

    public function test_while_live_only_a_manager_changes_a_countdowns_timing_or_deletes_it(): void
    {
        $countdown = Countdown::factory()->for($this->workspace)->create();
        $goal = Goal::factory()->for($this->workspace)->create();
        $this->live($this->popupWith([self::countdownNode($countdown->id), self::goalNode($goal->id)]), ['countdowns' => [$countdown->id], 'goals' => [$goal->id]]);
        $member = $this->memberOf($this->agency);
        $this->workspace->users()->attach($member);
        Sanctum::actingAs($member);

        $this->patchJson($this->base("countdowns/{$countdown->id}"), ['ends_at' => '2027-03-01T00:00:00Z'])->assertForbidden()
            ->assertJsonPath('message', fn ($m) => str_contains($m, 'only owners and admins change when it ends'));
        $this->patchJson($this->base("countdowns/{$countdown->id}"), ['after' => 'hide'])->assertForbidden();
        $this->deleteJson($this->base("countdowns/{$countdown->id}"))->assertForbidden();
        // Its name is not on the site; a goal's numbers are the builders' to move.
        $this->patchJson($this->base("countdowns/{$countdown->id}"), ['name' => 'Renamed'])->assertOk();
        $this->patchJson($this->base("goals/{$goal->id}"), ['current' => 4000])->assertOk();
        $this->deleteJson($this->base("goals/{$goal->id}"))->assertForbidden();

        Sanctum::actingAs($this->adminOf($this->agency));
        $this->patchJson($this->base("countdowns/{$countdown->id}"), ['ends_at' => '2027-03-01T00:00:00Z'])->assertOk();
        $this->deleteJson($this->base("countdowns/{$countdown->id}"))->assertNoContent();
        $this->deleteJson($this->base("goals/{$goal->id}"))->assertNoContent();
    }

    public function test_another_agency_and_another_workspace_see_nothing(): void
    {
        $countdown = Countdown::factory()->for($this->workspace)->create();
        $goal = Goal::factory()->for($this->workspace)->create();

        $other = $this->agency(['name' => 'Elsewhere']);
        Sanctum::actingAs($this->ownerOf($other));
        $this->getJson($this->base('countdowns'))->assertNotFound();
        $this->getJson($this->base("countdowns/{$countdown->id}"))->assertNotFound();
        $this->patchJson($this->base("goals/{$goal->id}"), ['current' => 1])->assertNotFound();

        // This agency's own workspace, with another workspace's element.
        $fjord = $this->workspaceIn($this->agency, ['name' => 'Fjord Outdoor']);
        Sanctum::actingAs($this->adminOf($this->agency));
        $this->getJson($this->base("countdowns/{$countdown->id}", $fjord))->assertNotFound();
        $this->deleteJson($this->base("goals/{$goal->id}", $fjord))->assertNotFound();
        $this->getJson($this->base('goals', $fjord))->assertOk()->assertJsonCount(0);

        // A member not assigned to the workspace.
        Sanctum::actingAs($this->memberOf($this->agency));
        $this->getJson($this->base('countdowns'))->assertNotFound();
    }

    public function test_publishing_needs_every_element_to_name_one_of_this_workspaces(): void
    {
        $countdown = Countdown::factory()->for($this->workspace)->create();
        $elsewhere = Countdown::factory()->for($this->workspaceIn($this->agency))->create();
        Sanctum::actingAs($this->adminOf($this->agency));

        foreach ([null, '', $elsewhere->id, 999999] as $bad) {
            $popup = $this->popupWith([self::countdownNode($bad)]);
            $this->postJson($this->base("popups/{$popup->id}/publish"))->assertUnprocessable()
                ->assertJsonPath('errors.popup.0', fn ($m) => str_contains($m, 'Choose a countdown'));
        }

        $goal = Goal::factory()->for($this->workspace)->create();
        $popup = $this->popupWith([
            ['type' => 'Columns', 'props' => ['id' => 'Columns-1', 'gap' => 16, 'stack' => true, 'left' => [self::countdownNode($countdown->id)], 'right' => [self::goalNode($goal->id)]]],
            self::countdownNode($countdown->id, 'Countdown-2'),
        ]);
        $this->postJson($this->base("popups/{$popup->id}/publish"))->assertOk();
        $this->assertSame(['countdowns' => [$countdown->id], 'goals' => [$goal->id]], $popup->refresh()->published_refs);
        // The snapshot has their place, not their values.
        $this->assertStringContainsString('data-mp-countdown="'.$countdown->id.'"', $popup->published_html);
        $this->assertStringContainsString('data-mp-goal="'.$goal->id.'"', $popup->published_html);
    }

    public function test_the_embed_sends_their_values_as_they_are_now(): void
    {
        $deadline = Countdown::factory()->for($this->workspace)->create(['ends_at' => '2027-01-31T23:59:00Z', 'after' => 'text', 'ended_text' => 'Over.']);
        $evergreen = Countdown::factory()->for($this->workspace)->evergreen(900)->create();
        $unused = Countdown::factory()->for($this->workspace)->create();
        $goal = Goal::factory()->for($this->workspace)->create(['current' => 1200, 'target' => 5000, 'format' => 'currency', 'currency' => 'EUR', 'start' => 500, 'supporters' => 31, 'milestones' => [['amount' => 2500, 'label' => 'Halfway']], 'stretch' => [8000]]);
        $popup = $this->live($this->popupWith([]), ['countdowns' => [$deadline->id, $evergreen->id], 'goals' => [$goal->id]]);
        $config = fn () => $this->get("/e/{$this->workspace->embed_key}/config", ['Origin' => 'https://auroracoffee.example'])->assertOk();

        $config()
            ->assertJsonPath('popups.0.refs', ['countdowns' => [$deadline->id, $evergreen->id], 'goals' => [$goal->id]])
            ->assertJsonPath('countdowns', [
                ['id' => $deadline->id, 'mode' => 'deadline', 'ends_at' => '2027-01-31T23:59:00.000000Z', 'duration' => null, 'after' => 'text', 'ended_text' => 'Over.'],
                ['id' => $evergreen->id, 'mode' => 'evergreen', 'ends_at' => null, 'duration' => 900, 'after' => 'zero', 'ended_text' => null],
            ])
            ->assertJsonPath('goals', [['id' => $goal->id, 'current' => 1200, 'target' => 5000, 'format' => 'currency', 'currency' => 'EUR',
                'start' => 500, 'supporters' => 31, 'milestones' => [['amount' => 2500, 'label' => 'Halfway']], 'stretch' => [8000]]]);
        $this->assertNotContains($unused->id, array_column($config()->json('countdowns'), 'id'));

        // No publish: the next load has the new number.
        $goal->update(['current' => 3100]);
        $config()->assertJsonPath('goals.0.current', 3100);

        // Deleted: the pop-up stays, with nothing in its place (the script hides it).
        $evergreen->delete();
        $config()->assertJsonCount(1, 'countdowns')->assertJsonCount(1, 'popups');

        // Paused: nothing of it is sent.
        $popup->forceFill(['status' => PopupStatus::Paused])->save();
        $config()->assertJsonPath('countdowns', [])->assertJsonPath('goals', []);
        $this->assertSame(CountdownMode::Deadline, $deadline->mode);
    }
}

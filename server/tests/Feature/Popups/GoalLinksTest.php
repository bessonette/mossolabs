<?php

namespace Tests\Feature\Popups;

use App\Models\Agency;
use App\Models\Goal;
use App\Models\GoalLink;
use App\Models\GoalUpdate;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** A client changes a goal's numbers through a private link, with no account; the agency sees and restores each change. */
class GoalLinksTest extends TestCase
{
    use CreatesUsers, RefreshDatabase;

    private Agency $agency;

    private Workspace $workspace;

    private Goal $goal;

    protected function setUp(): void
    {
        parent::setUp();
        $this->agency = $this->agency(['name' => 'Northwind Studio']);
        $this->workspace = $this->workspaceIn($this->agency, ['name' => 'Aurora Coffee']);
        $this->goal = Goal::factory()->for($this->workspace)->create(['name' => 'Food bank', 'current' => 3120, 'target' => 5000, 'supporters' => 40, 'format' => 'currency', 'currency' => 'USD']);
    }

    private function base(string $what = 'links', ?Goal $goal = null): string
    {
        $goal ??= $this->goal;

        return "/api/agencies/{$this->agency->slug}/workspaces/{$this->workspace->slug}/goals/{$goal->id}/{$what}";
    }

    /** Makes a link as an admin and returns its secret. */
    private function link(array $fields = []): string
    {
        Sanctum::actingAs($this->adminOf($this->agency));
        $url = $this->postJson($this->base(), ['name' => 'Food bank office', ...$fields])->assertCreated()->json('url');

        return substr($url, strpos($url, '#') + 1);
    }

    /** A request with no session, as the client's browser or an integration sends it. */
    private function asLink(string $secret): static
    {
        $this->app['auth']->forgetGuards();

        return $this->withHeader('Authorization', "Bearer {$secret}");
    }

    public function test_a_manager_makes_a_link_shown_once(): void
    {
        config(['app.frontend_url' => 'https://app.mossolabs.example']);
        Sanctum::actingAs($admin = $this->adminOf($this->agency, ['name' => 'Ada Admin']));

        $response = $this->postJson($this->base(), ['name' => 'Food bank office', 'expires_at' => now()->addMonth()->toJSON()])
            ->assertCreated()
            ->assertJsonPath('name', 'Food bank office')
            ->assertJsonPath('created_by.name', 'Ada Admin')
            ->assertJsonPath('expired', false);
        // The secret is after the `#`, so it never reaches a server in an address.
        $this->assertMatchesRegularExpression('~^https://app\.mossolabs\.example/u#[A-Za-z0-9]{40}$~', $response->json('url'));
        $secret = substr($response->json('url'), strpos($response->json('url'), '#') + 1);

        // Only its hash is kept, and the list never shows the link again.
        $this->assertDatabaseHas('goal_links', ['token_hash' => hash('sha256', $secret)]);
        $this->assertDatabaseMissing('goal_links', ['token_hash' => $secret]);
        $this->getJson($this->base())->assertOk()->assertJsonCount(1)->assertJsonPath('0.url', null);
        $this->assertSame('goal_link_created', Activity::where('subject_id', $this->agency->id)->latest('id')->value('event'));

        $this->postJson($this->base(), ['name' => ''])->assertUnprocessable()->assertJsonValidationErrors('name');
        $this->postJson($this->base(), ['name' => 'Old', 'expires_at' => now()->subDay()->toJSON()])->assertUnprocessable()->assertJsonValidationErrors('expires_at');
    }

    public function test_the_client_reads_and_changes_only_the_numbers(): void
    {
        $secret = $this->link();

        $this->asLink($secret)->getJson('/api/goal-link')->assertOk()
            ->assertJsonPath('agency', 'Northwind Studio')
            ->assertJsonPath('client', 'Aurora Coffee')
            ->assertJsonPath('goal.name', 'Food bank')
            ->assertJsonPath('goal.current', 3120)
            ->assertJsonPath('goal.target', 5000)
            ->assertJsonPath('updates', []);

        // The target is not the client's to change: it is ignored.
        $this->asLink($secret)->putJson('/api/goal-link', ['current' => 3400, 'supporters' => 44, 'target' => 1])->assertOk()
            ->assertJsonPath('goal.current', 3400)
            ->assertJsonPath('goal.supporters', 44)
            ->assertJsonPath('goal.target', 5000)
            ->assertJsonPath('updates.0.by', 'Food bank office')
            ->assertJsonPath('updates.0.current_before', 3120);
        $this->assertSame([3400, 44, 5000], [$this->goal->refresh()->current, $this->goal->supporters, $this->goal->target]);
        $this->assertNotNull(GoalLink::sole()->last_used_at);

        // The same numbers again change nothing and record nothing.
        $this->asLink($secret)->putJson('/api/goal-link', ['current' => 3400])->assertOk();
        $this->assertSame(1, GoalUpdate::count());

        $this->asLink($secret)->putJson('/api/goal-link', [])->assertUnprocessable()->assertJsonValidationErrors('current');
        $this->asLink($secret)->putJson('/api/goal-link', ['current' => -5])->assertUnprocessable()->assertJsonValidationErrors('current');
        $this->asLink($secret)->putJson('/api/goal-link', ['current' => 'lots'])->assertUnprocessable()->assertJsonValidationErrors('current');
    }

    public function test_a_wrong_ended_or_turned_off_link_does_nothing(): void
    {
        $secret = $this->link();

        $this->asLink('nope')->getJson('/api/goal-link')->assertNotFound()->assertJsonPath('message', 'This link does not work. It may have been turned off, or not copied in full.');
        $this->app['auth']->forgetGuards();
        $this->withHeaders(['Authorization' => ''])->getJson('/api/goal-link')->assertNotFound();
        // An agency user's own session token is not a link.
        $session = $this->adminOf($this->agency)->issueSessionToken();
        $this->asLink($session)->putJson('/api/goal-link', ['current' => 1])->assertNotFound();

        GoalLink::query()->update(['expires_at' => now()->subMinute()]);
        $this->asLink($secret)->putJson('/api/goal-link', ['current' => 1])->assertStatus(410)
            ->assertJsonPath('message', fn (string $m) => str_contains($m, 'Ask Northwind Studio for a new one.'));

        GoalLink::query()->update(['expires_at' => null]);
        Sanctum::actingAs($this->adminOf($this->agency));
        $this->deleteJson($this->base('links/'.GoalLink::sole()->id))->assertNoContent();
        $this->assertSame('goal_link_deleted', Activity::where('subject_id', $this->agency->id)->latest('id')->value('event'));
        $this->asLink($secret)->putJson('/api/goal-link', ['current' => 1])->assertNotFound();
        $this->assertSame(3120, $this->goal->refresh()->current);
    }

    public function test_a_paused_account_reads_but_does_not_change(): void
    {
        $secret = $this->link();
        $this->agency->forceFill(['trial_ends_at' => now()->subDay()])->save();

        $this->asLink($secret)->getJson('/api/goal-link')->assertOk();
        $this->asLink($secret)->putJson('/api/goal-link', ['current' => 4000])->assertStatus(402);
        $this->assertSame(3120, $this->goal->refresh()->current);
    }

    public function test_the_agency_sees_each_change_and_restores_one(): void
    {
        $secret = $this->link();
        $this->asLink($secret)->putJson('/api/goal-link', ['current' => 3400])->assertOk();
        $this->asLink($secret)->putJson('/api/goal-link', ['current' => 340000, 'supporters' => 41])->assertOk(); // a slip

        $member = $this->memberOf($this->agency, attributes: ['name' => 'Mo Member']);
        $this->workspace->users()->attach($member);
        Sanctum::actingAs($member);
        $updates = $this->getJson($this->base('updates'))->assertOk()->assertJsonCount(2)
            ->assertJsonPath('0.via', 'link')
            ->assertJsonPath('0.by', 'Food bank office')
            ->assertJsonPath('0.current_after', 340000)
            ->json();

        // Anyone who builds can put the slip back; that is a change of its own.
        $this->postJson($this->base("updates/{$updates[0]['id']}/restore"))->assertCreated()
            ->assertJsonPath('via', 'app')
            ->assertJsonPath('by', 'Mo Member')
            ->assertJsonPath('current_after', 3400)
            ->assertJsonPath('supporters_after', 40);
        $this->assertSame([3400, 40], [$this->goal->refresh()->current, $this->goal->supporters]);
        $this->postJson($this->base("updates/{$updates[0]['id']}/restore"))->assertUnprocessable()->assertJsonValidationErrors('update');

        // The client's page shows the restore as the agency's.
        $this->asLink($secret)->getJson('/api/goal-link')->assertJsonPath('updates.0.by', 'Northwind Studio');
    }

    public function test_a_restore_puts_back_only_what_that_change_changed(): void
    {
        $secret = $this->link();
        $this->asLink($secret)->putJson('/api/goal-link', ['current' => 3400])->assertOk();
        $first = GoalUpdate::sole();
        $this->asLink($secret)->putJson('/api/goal-link', ['supporters' => 41])->assertOk();
        // An edit in the app is in the history too.
        Sanctum::actingAs($admin = $this->adminOf($this->agency, ['name' => 'Ada Admin']));
        $this->patchJson("/api/agencies/{$this->agency->slug}/workspaces/{$this->workspace->slug}/goals/{$this->goal->id}", ['current' => 3500])->assertOk();
        $this->getJson($this->base('updates'))->assertJsonCount(3)->assertJsonPath('0.via', 'app')->assertJsonPath('0.by', 'Ada Admin')->assertJsonPath('0.current_after', 3500);

        // Restoring the first change puts back its total; the later supporter count stays.
        $this->postJson($this->base("updates/{$first->id}/restore"))->assertCreated();
        $this->assertSame([3120, 41], [$this->goal->refresh()->current, $this->goal->supporters]);
    }

    public function test_the_page_measures_to_the_next_stretch_target(): void
    {
        $this->goal->update(['current' => 6000, 'stretch' => [10000], 'start' => 500]);
        $secret = $this->link();

        $this->asLink($secret)->getJson('/api/goal-link')->assertJsonPath('goal.stretch', [10000])->assertJsonPath('goal.start', 500);
    }

    public function test_only_managers_make_and_turn_off_links(): void
    {
        $this->link();
        $member = $this->memberOf($this->agency);
        $this->workspace->users()->attach($member);
        Sanctum::actingAs($member);

        $this->getJson($this->base())->assertOk()->assertJsonCount(1);
        $this->postJson($this->base(), ['name' => 'Mine'])->assertForbidden()->assertJsonPath('message', 'Only owners and admins make and turn off update links.');
        $this->deleteJson($this->base('links/'.GoalLink::sole()->id))->assertForbidden();
        $this->assertSame(1, GoalLink::count());
    }

    public function test_another_agency_sees_and_touches_nothing(): void
    {
        $secret = $this->link();
        $this->asLink($secret)->putJson('/api/goal-link', ['current' => 3400])->assertOk();
        $update = GoalUpdate::sole();
        $link = GoalLink::sole();

        $other = $this->agency(['name' => 'Elsewhere']);
        Sanctum::actingAs($this->ownerOf($other));
        $this->getJson($this->base())->assertNotFound();
        $this->postJson($this->base(), ['name' => 'Mine'])->assertNotFound();
        $this->deleteJson($this->base("links/{$link->id}"))->assertNotFound();
        $this->getJson($this->base('updates'))->assertNotFound();
        $this->postJson($this->base("updates/{$update->id}/restore"))->assertNotFound();

        // This agency's goal with another goal's link or change: not found.
        $otherGoal = Goal::factory()->for($this->workspace)->create();
        Sanctum::actingAs($this->adminOf($this->agency));
        $this->deleteJson($this->base("links/{$link->id}", $otherGoal))->assertNotFound();
        $this->postJson($this->base("updates/{$update->id}/restore", $otherGoal))->assertNotFound();
        $this->assertSame(1, GoalLink::count());
    }

    public function test_links_are_rate_limited(): void
    {
        $secret = $this->link();
        foreach (range(1, 30) as $i) {
            $this->asLink($secret)->getJson('/api/goal-link')->assertOk();
        }
        $this->asLink($secret)->getJson('/api/goal-link')->assertTooManyRequests();
    }
}

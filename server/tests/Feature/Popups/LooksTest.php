<?php

namespace Tests\Feature\Popups;

use App\Models\Look;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** A client's saved looks (LookController): countdown styles to copy onto pop-ups and email images. */
class LooksTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const BASE = '/api/agencies/northwind-studio/workspaces/aurora-coffee/looks';

    private Workspace $workspace;

    protected function setUp(): void
    {
        parent::setUp();
        $this->workspace = $this->workspaceIn($this->agency(['name' => 'Northwind Studio']), ['name' => 'Aurora Coffee']);
    }

    public function test_a_member_who_builds_saves_lists_changes_and_deletes_a_look(): void
    {
        $member = $this->memberOf($this->workspace->agency);
        $this->workspace->users()->attach($member);
        Sanctum::actingAs($member);

        $settings = ['layout' => 'digits', 'font' => "'Bebas Neue', sans-serif", 'weight' => 900, 'color' => '#C8102E', 'background' => '#fff', 'split' => true, 'radius' => 4, 'border' => '', 'shadow' => true, 'gap' => 18, 'digitGap' => 4, 'separator' => 'none', 'animate' => 'flip', 'labelSize' => 12, 'labelColor' => '#ffffff', 'size' => 44];
        $created = $this->postJson(self::BASE, ['kind' => 'countdown', 'name' => 'Holiday flip', 'settings' => $settings])->assertCreated();
        $this->assertExactKeys(['id', 'kind', 'name', 'settings', 'created_at', 'updated_at'], $created);
        // Stored typed, an emptied colour as '' (not set).
        $created->assertJsonPath('settings.border', '')->assertJsonPath('settings.split', true)->assertJsonPath('settings.gap', 18);
        $id = $created->json('id');

        // Settings may be partial: the client fills the rest.
        $this->postJson(self::BASE, ['kind' => 'countdown', 'name' => 'Inline', 'settings' => ['layout' => 'inline']])->assertCreated();

        $this->assertSame(['Holiday flip', 'Inline'], array_column($this->getJson(self::BASE)->assertOk()->json(), 'name'));
        $this->assertCount(2, $this->getJson(self::BASE.'?kind=countdown')->json());
        $this->getJson(self::BASE.'?kind=poster')->assertUnprocessable();

        $this->patchJson(self::BASE."/$id", ['name' => 'Flip', 'settings' => ['layout' => 'units']])->assertOk()
            ->assertJsonPath('name', 'Flip')
            ->assertJsonPath('settings', ['layout' => 'units']);
        $this->getJson(self::BASE."/$id")->assertOk()->assertJsonPath('name', 'Flip');

        $this->deleteJson(self::BASE."/$id")->assertNoContent();
        $this->assertNull(Look::find($id));
        $this->assertSame(1, Look::count());
    }

    public function test_goal_looks_are_their_own_kind(): void
    {
        $member = $this->memberOf($this->workspace->agency);
        $this->workspace->users()->attach($member);
        Sanctum::actingAs($member);

        $settings = ['shape' => 'thermometer', 'milestones' => true, 'animate' => true, 'barColor' => '#C8102E', 'trackColor' => null, 'text' => '{left} to go', 'supportersText' => '{supporters} donors', 'position' => 'above', 'length' => 220, 'height' => 14, 'radius' => 7, 'segments' => 10, 'size' => 120, 'color' => '#16171A'];
        $this->postJson(self::BASE, ['kind' => 'goal', 'name' => 'Appeal thermometer', 'settings' => $settings])->assertCreated()
            ->assertJsonPath('kind', 'goal')
            // A yes or no stays one (a countdown's `animate` is a word), an emptied colour is ''.
            ->assertJsonPath('settings.animate', true)
            ->assertJsonPath('settings.milestones', true)
            ->assertJsonPath('settings.trackColor', '')
            ->assertJsonPath('settings.length', 220);
        // The same name in another kind is another look.
        $this->postJson(self::BASE, ['kind' => 'countdown', 'name' => 'Appeal thermometer', 'settings' => ['layout' => 'units']])->assertCreated();
        $this->postJson(self::BASE, ['kind' => 'goal', 'name' => 'Appeal thermometer', 'settings' => ['shape' => 'ring']])->assertUnprocessable()->assertJsonValidationErrors('name');

        $this->assertSame(['goal'], array_column($this->getJson(self::BASE.'?kind=goal')->json(), 'kind'));
        $this->assertSame(['countdown'], array_column($this->getJson(self::BASE.'?kind=countdown')->json(), 'kind'));

        // Each kind takes only its own keys and values.
        foreach ([
            ['layout' => 'digits'],
            ['shape' => 'blob'],
            ['segments' => 50],
            ['animate' => 'flip'],
            ['barColor' => 'red'],
            ['position' => 'left'],
            ['text' => str_repeat('a', 121)],
        ] as $bad) {
            $this->postJson(self::BASE, ['kind' => 'goal', 'name' => 'Bad '.json_encode($bad), 'settings' => $bad])->assertUnprocessable();
        }
        $this->postJson(self::BASE, ['kind' => 'countdown', 'name' => 'Bad', 'settings' => ['shape' => 'ring']])->assertUnprocessable();
    }

    public function test_validation(): void
    {
        Sanctum::actingAs($this->ownerOf($this->workspace->agency));
        Look::factory()->for($this->workspace)->create(['name' => 'Taken']);

        $this->postJson(self::BASE, [])->assertUnprocessable()->assertJsonValidationErrors(['kind', 'name', 'settings']);
        $this->postJson(self::BASE, ['kind' => 'countdown', 'name' => 'Taken', 'settings' => []])->assertUnprocessable()
            ->assertJsonValidationErrors(['name' => 'already has a look by that name']);
        $this->postJson(self::BASE, ['kind' => 'countdown', 'name' => 'x', 'settings' => ['script' => 'x']])->assertUnprocessable()->assertJsonValidationErrors('settings');

        $bad = ['layout' => 'flip', 'font' => 'x;}body{color:red', 'weight' => 950, 'size' => 200, 'color' => 'red', 'background' => '#12', 'split' => 'yes',
            'radius' => 40, 'border' => 'url(x)', 'shadow' => 'x', 'gap' => 60, 'digitGap' => 20, 'separator' => 'dot', 'animate' => 'spin', 'labelSize' => 2, 'labelColor' => '#ff'];
        $response = $this->postJson(self::BASE, ['kind' => 'countdown', 'name' => 'Bad', 'settings' => $bad])->assertUnprocessable();
        $response->assertJsonValidationErrors(array_map(fn ($k) => "settings.$k", array_keys($bad)));

        // The kind is fixed once saved.
        $look = Look::factory()->for($this->workspace)->create();
        $this->patchJson(self::BASE."/{$look->id}", ['kind' => 'countdown'])->assertUnprocessable()->assertJsonValidationErrors('kind');
        $this->patchJson(self::BASE."/{$look->id}", ['name' => 'Taken'])->assertUnprocessable()->assertJsonValidationErrors('name');
        $this->patchJson(self::BASE."/{$look->id}", ['name' => $look->name])->assertOk();
    }

    public function test_only_people_who_can_open_the_client_reach_its_looks(): void
    {
        $look = Look::factory()->for($this->workspace)->create(['name' => 'Secret']);
        $url = self::BASE."/{$look->id}";

        // A member not assigned to this client.
        Sanctum::actingAs($this->memberOf($this->workspace->agency));
        $this->getJson(self::BASE)->assertNotFound();
        $this->getJson($url)->assertNotFound();
        $this->postJson(self::BASE, ['kind' => 'countdown', 'name' => 'Mine', 'settings' => []])->assertNotFound();
        $this->patchJson($url, ['name' => 'Mine'])->assertNotFound();
        $this->deleteJson($url)->assertNotFound();

        // Another agency's owner, even with a body that would not validate.
        Sanctum::actingAs($this->ownerOf($this->agency()));
        $this->getJson($url)->assertNotFound();
        $this->postJson(self::BASE, [])->assertNotFound();
        $this->patchJson($url, ['name' => ''])->assertNotFound();
        $this->deleteJson($url)->assertNotFound();

        // This agency's client, another client's look.
        $foreign = Look::factory()->for($this->workspaceIn($this->agency()))->create();
        Sanctum::actingAs($this->ownerOf($this->workspace->agency));
        $this->getJson(self::BASE."/{$foreign->id}")->assertNotFound();
        $this->patchJson(self::BASE."/{$foreign->id}", ['name' => 'Taken'])->assertNotFound();
        $this->deleteJson(self::BASE."/{$foreign->id}")->assertNotFound();
        $this->assertModelExists($foreign);
        $this->assertSame('Secret', $look->fresh()->name);
    }

    public function test_save_rename_and_delete_are_logged_but_not_the_settings(): void
    {
        Sanctum::actingAs($this->ownerOf($this->workspace->agency));
        Activity::query()->delete();

        $id = $this->postJson(self::BASE, ['kind' => 'countdown', 'name' => 'Flip', 'settings' => ['layout' => 'digits']])->json('id');
        $this->assertSame(['name' => 'Flip'], Activity::sole()->attribute_changes['attributes']);
        $this->patchJson(self::BASE."/$id", ['settings' => ['layout' => 'units']])->assertOk();
        $this->assertSame(1, Activity::count());
        $this->patchJson(self::BASE."/$id", ['name' => 'Tiles'])->assertOk();
        $this->deleteJson(self::BASE."/$id")->assertNoContent();
        $this->assertSame(['created', 'updated', 'deleted'], Activity::orderBy('id')->pluck('event')->all());
    }
}

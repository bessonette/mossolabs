<?php

namespace Tests\Feature\Popups;

use App\Models\Agency;
use App\Models\Popup;
use App\Rules\PuckDocument;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

class PopupsTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const BASE = '/api/agencies/northwind-studio/workspaces/aurora-coffee/popups';

    private function workspace(?Agency $agency = null)
    {
        return $this->workspaceIn($agency ?? $this->agency(['name' => 'Northwind Studio']), ['name' => 'Aurora Coffee']);
    }

    /** @return array<string, mixed> */
    private static function doc(array $content = [], array $root = []): array
    {
        return ['root' => ['props' => $root], 'content' => $content];
    }

    private static function node(string $type, string $id, array $props = []): array
    {
        return ['type' => $type, 'props' => ['id' => $id, ...$props]];
    }

    public function test_create_list_save_and_delete(): void
    {
        $workspace = $this->workspace();
        Sanctum::actingAs($this->adminOf($workspace->agency));

        // Without a document it starts empty, as a draft; root props stay an object.
        $empty = $this->postJson(self::BASE, ['name' => 'Winter sale', 'kind' => 'modal'])
            ->assertCreated()
            ->assertJsonPath('kind', 'modal')
            ->assertJsonPath('status', 'draft')
            ->assertJsonPath('data.content', []);
        $this->assertStringContainsString('"root":{"props":{}}', $empty->getContent());

        $doc = self::doc([
            self::node('Heading', 'Heading-1', ['text' => 'Winter sale', 'level' => 'h1']),
            self::node('Columns', 'Columns-1', [
                'gap' => 16,
                'left' => [self::node('Text', 'Text-1', ['text' => 'Twenty percent off.'])],
                'right' => [self::node('Button', 'Button-1', ['label' => 'Shop', 'href' => 'https://example.com'])],
            ]),
        ], ['background' => '#ffffff', 'close' => true]);
        $id = $this->postJson(self::BASE, ['name' => 'Free shipping', 'kind' => 'bar_top', 'data' => $doc])
            ->assertCreated()->assertJsonPath('data', $doc)->json('id');

        $list = $this->getJson(self::BASE)->assertOk()->assertJsonPath('*.name', ['Free shipping', 'Winter sale']);
        $this->assertExactKeys(['id', 'name', 'kind', 'status', 'version', 'published_at', 'views_30d', 'clicks_30d', 'submits_30d', 'created_at', 'updated_at'], $list, '0');
        $this->assertExactKeys(['id', 'name', 'kind', 'status', 'data', 'rules', 'version', 'published_at', 'published_by', 'has_unpublished_changes', 'created_at', 'updated_at'], $this->getJson(self::BASE."/$id")->assertOk());

        $saved = self::doc([self::node('Text', 'Text-2', ['text' => 'Free shipping over $40'])]);
        $this->patchJson(self::BASE."/$id", ['name' => 'Shipping bar', 'kind' => 'bar_bottom', 'data' => $saved])
            ->assertOk()->assertJsonPath('name', 'Shipping bar')->assertJsonPath('kind', 'bar_bottom')->assertJsonPath('data.content', $saved['content']);
        // Status is not the editor's to set: only publishing moves it.
        $this->patchJson(self::BASE."/$id", ['status' => 'live'])->assertOk()->assertJsonPath('status', 'draft');

        $this->deleteJson(self::BASE."/$id")->assertNoContent();
        $this->getJson(self::BASE)->assertJsonCount(1);
    }

    public function test_create_rename_and_delete_are_logged_but_content_saves_are_not(): void
    {
        $workspace = $this->workspace();
        Sanctum::actingAs($this->ownerOf($workspace->agency));

        $id = $this->postJson(self::BASE, ['name' => 'Winter sale', 'kind' => 'modal'])->json('id');
        $this->patchJson(self::BASE."/$id", ['data' => self::doc([self::node('Text', 'Text-1', ['text' => 'x'])])])->assertOk();
        $this->patchJson(self::BASE."/$id", ['name' => 'Winter offer'])->assertOk();
        $this->deleteJson(self::BASE."/$id")->assertNoContent();

        $events = Activity::where('subject_type', (new Popup)->getMorphClass())->pluck('event')->all();
        $this->assertSame(['created', 'updated', 'deleted'], $events);
        $created = Activity::where('subject_type', (new Popup)->getMorphClass())->where('event', 'created')->first();
        $this->assertSame($workspace->agency_id, $created->properties['agency_id']);
    }

    public function test_the_document_is_stored_as_sent(): void
    {
        $workspace = $this->workspace();
        Sanctum::actingAs($this->adminOf($workspace->agency));

        // "" is "inherit" (never null), spaces are the author's, Puck's empty zones are dropped.
        $doc = self::doc([self::node('Text', 'Text-1', ['text' => '  Free shipping  ', 'color' => '', 'size' => 15])], ['font' => '']);
        $sent = $this->postJson(self::BASE, ['name' => '  Shipping  ', 'kind' => 'bar_top', 'data' => [...$doc, 'zones' => []]])
            ->assertCreated()->assertJsonPath('name', 'Shipping');
        $this->assertSame($doc['content'], $sent->json('data.content'));
        $this->assertSame('', $sent->json('data.root.props.font'));
        $this->assertArrayNotHasKey('zones', $sent->json('data'));
        $this->assertSame(['root', 'content'], array_keys(Popup::first()->data));

        $this->postJson(self::BASE, ['name' => '', 'kind' => 'modal'])->assertJsonValidationErrors('name');
    }

    public function test_validation(): void
    {
        $workspace = $this->workspace();
        Sanctum::actingAs($this->memberOf($workspace->agency));
        $workspace->users()->attach(auth()->user()); // an assigned member builds too

        $this->postJson(self::BASE, ['kind' => 'modal'])->assertJsonValidationErrors('name');
        $this->postJson(self::BASE, ['name' => 'X'])->assertJsonValidationErrors('kind');
        $this->postJson(self::BASE, ['name' => 'X', 'kind' => 'banner'])->assertJsonValidationErrors('kind');
        $this->postJson(self::BASE, ['name' => str_repeat('x', 121), 'kind' => 'modal'])->assertJsonValidationErrors('name');

        $deep = self::node('Text', 'Text-deep');
        for ($i = 0; $i < PuckDocument::MAX_DEPTH; $i++) {
            $deep = self::node('Columns', "Columns-$i", ['left' => [$deep]]);
        }
        $bad = [
            'not a document' => ['content' => []],
            'a list' => [[]],
            'extra keys' => [...self::doc(), 'script' => 'x'],
            'zones' => [...self::doc(), 'zones' => ['a' => [self::node('Text', 'Text-1')]]],
            'unknown component' => self::doc([self::node('Script', 'Script-1')]),
            'no id' => self::doc([['type' => 'Text', 'props' => ['text' => 'x']]]),
            'bad id' => self::doc([self::node('Text', '"><img>')]),
            'extra node key' => self::doc([[...self::node('Text', 'Text-1'), 'readOnly' => []]]),
            'object prop' => self::doc([self::node('Text', 'Text-1', ['style' => ['color' => 'red']])]),
            'unknown in a slot' => self::doc([self::node('Columns', 'Columns-1', ['left' => [self::node('Iframe', 'Iframe-1')]])]),
            'object root prop' => self::doc([], ['css' => ['a' => 'b']]),
            'root props not an object' => ['root' => ['props' => 'x'], 'content' => []],
            'root not an object' => ['root' => 'x', 'content' => []],
            'too deep' => self::doc([$deep]),
            'too many' => self::doc(array_map(fn ($i) => self::node('Spacer', "Spacer-$i"), range(0, PuckDocument::MAX_NODES))),
            'too large' => self::doc([self::node('Text', 'Text-1', ['text' => str_repeat('x', PuckDocument::MAX_BYTES)])]),
        ];
        foreach ($bad as $case => $data) {
            $errors = $this->postJson(self::BASE, ['name' => 'X', 'kind' => 'modal', 'data' => $data])->assertUnprocessable()->json('errors');
            $this->assertSame(['data'], array_keys($errors), $case);
        }

        $this->postJson(self::BASE, ['name' => 'X', 'kind' => 'modal', 'data' => self::doc([self::node('Spacer', 'Spacer-1', ['height' => 24])])])->assertCreated();
        $this->assertSame(1, Popup::count());
    }

    public function test_a_read_only_agency_can_open_and_delete_but_not_edit(): void
    {
        $agency = Agency::factory()->lapsed()->create(['name' => 'Northwind Studio']);
        $workspace = $this->workspace($agency);
        $popup = Popup::factory()->for($workspace)->create();
        Sanctum::actingAs($this->adminOf($agency));

        $this->getJson(self::BASE)->assertOk();
        $this->getJson(self::BASE."/{$popup->id}")->assertOk();
        $this->postJson(self::BASE, ['name' => 'X', 'kind' => 'modal'])->assertStatus(402)->assertJsonPath('code', 'read_only');
        $this->patchJson(self::BASE."/{$popup->id}", ['name' => 'Y'])->assertStatus(402);
        $this->deleteJson(self::BASE."/{$popup->id}")->assertNoContent();
    }
}

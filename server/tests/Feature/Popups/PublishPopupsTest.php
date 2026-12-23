<?php

namespace Tests\Feature\Popups;

use App\Enums\PopupKind;
use App\Enums\PopupStatus;
use App\Models\Agency;
use App\Models\Popup;
use App\Models\Workspace;
use App\Services\PopupRenderer;
use App\Services\RenderFailed;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\CreatesUsers;
use Tests\Concerns\FakesBilling;
use Tests\TestCase;

class PublishPopupsTest extends TestCase
{
    use CreatesUsers, FakesBilling, RefreshDatabase;

    private const BASE = '/api/agencies/northwind-studio/workspaces/aurora-coffee/popups';

    private const DOC = ['root' => ['props' => []], 'content' => [
        ['type' => 'Heading', 'props' => ['id' => 'Heading-1', 'text' => 'Winter <b>sale</b>']],
    ]];

    /** A paying agency whose client lists its website. */
    private function setUpWorkspace(?Agency $agency = null): Workspace
    {
        $agency ??= $this->agency(['name' => 'Northwind Studio']);
        $this->subscribe($agency);

        return $this->workspaceIn($agency, ['name' => 'Aurora Coffee', 'embed_domains' => ['auroracoffee.example']]);
    }

    private function popupIn(Workspace $workspace, array $attributes = []): Popup
    {
        return Popup::factory()->for($workspace)->create($attributes + ['name' => 'Winter sale', 'kind' => 'modal', 'data' => self::DOC]);
    }

    public function test_a_manager_publishes_the_draft_as_a_snapshot(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->popupIn($workspace);
        $admin = $this->adminOf($workspace->agency, ['name' => 'Ada Admin']);
        Sanctum::actingAs($admin);

        $this->getJson(self::BASE."/{$popup->id}")->assertOk()
            ->assertJsonPath('status', 'draft')
            ->assertJsonPath('version', 0)
            // Only something published can be behind its draft.
            ->assertJsonPath('has_unpublished_changes', false)
            ->assertJsonPath('rules.trigger', 'delay');

        $this->postJson(self::BASE."/{$popup->id}/publish")->assertOk()
            ->assertJsonPath('status', 'live')
            ->assertJsonPath('version', 1)
            ->assertJsonPath('published_by.name', 'Ada Admin')
            ->assertJsonPath('has_unpublished_changes', false);

        $popup->refresh();
        // Our render: text escaped, classes only.
        $this->assertStringContainsString('Winter &lt;b&gt;sale&lt;/b&gt;', $popup->published_html);
        $this->assertStringNotContainsString('style=', $popup->published_html);
        $this->assertStringContainsString('.mp-kind-modal{', $popup->published_css);
        $this->assertStringContainsString('mp-n-Heading-1', $popup->published_html);
        $this->assertSame('modal', $popup->published_kind->value);

        $log = Activity::where('subject_type', $popup->getMorphClass())->where('event', 'published')->sole();
        $this->assertSame('published pop-up', $log->description);
        $this->assertSame($workspace->agency_id, $log->properties['agency_id']);

        // A save after publishing is a draft change; the snapshot stays until the next publish.
        $this->patchJson(self::BASE."/{$popup->id}", ['kind' => 'slide_in'])->assertOk()
            ->assertJsonPath('status', 'live')
            ->assertJsonPath('has_unpublished_changes', true);
        $this->assertSame('modal', $popup->refresh()->published_kind->value);

        $this->postJson(self::BASE."/{$popup->id}/publish")->assertOk()->assertJsonPath('version', 2);
        $this->assertSame('slide_in', $popup->refresh()->published_kind->value);
    }

    public function test_publishing_needs_a_manager(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->popupIn($workspace);
        $member = $this->memberOf($workspace->agency);
        $workspace->users()->attach($member);
        Sanctum::actingAs($member);

        // A member builds the draft but does not put it on the site.
        $this->patchJson(self::BASE."/{$popup->id}", ['name' => 'Renamed'])->assertOk();
        $this->postJson(self::BASE."/{$popup->id}/publish")->assertForbidden()->assertJsonPath('message', fn ($m) => str_contains($m, 'owners and admins'));
        $this->assertSame(PopupStatus::Draft, $popup->refresh()->status);

        $popup->forceFill(['status' => PopupStatus::Live, 'published_html' => '<div></div>', 'published_css' => ''])->save();
        $this->postJson(self::BASE."/{$popup->id}/pause")->assertForbidden();
        // Deleting it would take it off the site too.
        $this->deleteJson(self::BASE."/{$popup->id}")->assertForbidden();
        $this->assertModelExists($popup);

        // A draft or a paused one is the member's to delete.
        $popup->forceFill(['status' => PopupStatus::Paused])->save();
        $this->deleteJson(self::BASE."/{$popup->id}")->assertNoContent();
        $this->deleteJson(self::BASE.'/'.$this->popupIn($workspace)->id)->assertNoContent();
    }

    public function test_a_manager_deletes_a_live_pop_up(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->popupIn($workspace, ['status' => PopupStatus::Live]);
        Sanctum::actingAs($this->adminOf($workspace->agency));

        $this->deleteJson(self::BASE."/{$popup->id}")->assertNoContent();
        $this->assertModelMissing($popup);
    }

    public function test_a_failed_render_publishes_nothing_and_says_so(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->popupIn($workspace);
        Sanctum::actingAs($this->adminOf($workspace->agency));
        $this->app->instance(PopupRenderer::class, new class extends PopupRenderer
        {
            public function render(array $doc, PopupKind $kind): array
            {
                throw new RenderFailed('node: not found');
            }
        });

        $this->postJson(self::BASE."/{$popup->id}/publish")->assertStatus(503)
            ->assertJsonPath('message', fn ($m) => str_contains($m, 'nothing was published'));
        $popup->refresh();
        $this->assertSame([PopupStatus::Draft, 0, null], [$popup->status, $popup->version, $popup->published_html]);
    }

    public function test_another_agency_cannot_publish_or_pause(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->popupIn($workspace);
        $other = $this->agency(['name' => 'Elsewhere']);
        $this->subscribe($other);
        $otherWorkspace = $this->workspaceIn($other, ['name' => 'Elsewhere client', 'embed_domains' => ['elsewhere.example']]);

        Sanctum::actingAs($this->ownerOf($other));
        $this->postJson(self::BASE."/{$popup->id}/publish")->assertNotFound();
        $this->postJson(self::BASE."/{$popup->id}/pause")->assertNotFound();

        // Its own workspace, our pop-up's id.
        $this->postJson("/api/agencies/{$other->slug}/workspaces/{$otherWorkspace->slug}/popups/{$popup->id}/publish")->assertNotFound();
        $this->assertSame(PopupStatus::Draft, $popup->refresh()->status);
    }

    public function test_the_trial_builds_but_does_not_publish(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);
        $workspace = $this->workspaceIn($agency, ['name' => 'Aurora Coffee', 'embed_domains' => ['auroracoffee.example']]);
        $popup = $this->popupIn($workspace);
        Sanctum::actingAs($this->ownerOf($agency));

        $this->patchJson(self::BASE."/{$popup->id}", ['name' => 'Still building'])->assertOk();
        $this->postJson(self::BASE."/{$popup->id}/publish")->assertStatus(402)->assertJsonPath('code', 'not_on_trial');
        $this->assertSame(PopupStatus::Draft, $popup->refresh()->status);
    }

    public function test_a_lapsed_agency_cannot_publish_but_can_pause(): void
    {
        $agency = Agency::factory()->lapsed()->create(['name' => 'Northwind Studio']);
        $workspace = $this->workspaceIn($agency, ['name' => 'Aurora Coffee', 'embed_domains' => ['auroracoffee.example']]);
        $live = $this->popupIn($workspace, ['status' => PopupStatus::Live]);
        $live->forceFill(['published_html' => '<div></div>', 'published_css' => '', 'version' => 1])->save();
        $draft = $this->popupIn($workspace);
        Sanctum::actingAs($this->ownerOf($agency));

        $this->postJson(self::BASE."/{$draft->id}/publish")->assertStatus(402)->assertJsonPath('code', 'read_only');
        // Taking something off the client's site always works, like deleting it.
        $this->postJson(self::BASE."/{$live->id}/pause")->assertOk()->assertJsonPath('status', 'paused');
    }

    public function test_publishing_needs_a_website_and_content(): void
    {
        $workspace = $this->setUpWorkspace();
        Sanctum::actingAs($this->ownerOf($workspace->agency));

        $empty = $this->popupIn($workspace, ['data' => ['root' => ['props' => []], 'content' => []]]);
        $this->postJson(self::BASE."/{$empty->id}/publish")->assertUnprocessable()->assertJsonValidationErrors('popup');

        $workspace->update(['embed_domains' => []]);
        $popup = $this->popupIn($workspace);
        $this->postJson(self::BASE."/{$popup->id}/publish")->assertUnprocessable()
            ->assertJsonPath('errors.popup.0', fn ($m) => str_contains($m, 'Settings'));
    }

    public function test_pause_and_publish_again(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->popupIn($workspace);
        Sanctum::actingAs($this->ownerOf($workspace->agency));

        $this->postJson(self::BASE."/{$popup->id}/pause")->assertUnprocessable();
        $this->postJson(self::BASE."/{$popup->id}/publish")->assertOk();
        $this->postJson(self::BASE."/{$popup->id}/pause")->assertOk()->assertJsonPath('status', 'paused')->assertJsonPath('version', 1);
        $this->assertSame(1, Activity::where('subject_type', $popup->getMorphClass())->where('event', 'paused')->count());
        $this->postJson(self::BASE."/{$popup->id}/publish")->assertOk()->assertJsonPath('status', 'live')->assertJsonPath('version', 2);
    }

    public function test_display_rules_are_saved_with_the_draft(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->popupIn($workspace);
        Sanctum::actingAs($this->adminOf($workspace->agency));

        $rules = [
            'trigger' => 'scroll', 'scroll' => 40, 'pages' => 'include', 'paths' => ['/shop', '/shop/*'],
            'devices' => 'mobile', 'frequency' => 'once',
            'starts_at' => '2026-12-24T09:00:00+00:00', 'ends_at' => '2026-12-31T23:00:00+00:00',
        ];
        $this->patchJson(self::BASE."/{$popup->id}", ['rules' => $rules])->assertOk()
            ->assertJsonPath('rules.trigger', 'scroll')
            ->assertJsonPath('rules.paths', ['/shop', '/shop/*'])
            // A key left out is its default.
            ->assertJsonPath('rules.delay', 5)
            ->assertJsonPath('rules.frequency_days', 7);

        $this->postJson(self::BASE."/{$popup->id}/publish")->assertOk();
        $this->assertSame('scroll', $popup->refresh()->published_rules['trigger']);
        $this->assertSame('2026-12-31T23:00:00+00:00', $popup->published_rules['ends_at']);
    }

    public function test_display_rules_are_validated(): void
    {
        $workspace = $this->setUpWorkspace();
        $popup = $this->popupIn($workspace);
        Sanctum::actingAs($this->adminOf($workspace->agency));

        $cases = [
            'unknown key' => [['colour' => 'red'], 'rules'],
            'trigger' => [['trigger' => 'hover'], 'rules.trigger'],
            'delay' => [['delay' => 9000], 'rules.delay'],
            'scroll' => [['scroll' => 0], 'rules.scroll'],
            'path without a slash' => [['paths' => ['shop']], 'rules.paths.0'],
            'path with markup' => [['paths' => ['/a"><script>']], 'rules.paths.0'],
            'too many paths' => [['paths' => array_map(fn ($i) => "/p$i", range(1, 21))], 'rules.paths'],
            'frequency days' => [['frequency_days' => 0], 'rules.frequency_days'],
            'not a date' => [['starts_at' => 'soon'], 'rules.starts_at'],
            'ends before it starts' => [['starts_at' => '2026-12-24T09:00:00Z', 'ends_at' => '2026-12-20T09:00:00Z'], 'rules.ends_at'],
            // These routes keep "", which would otherwise pass every rule.
            'empty trigger' => [['trigger' => ''], 'rules.trigger'],
            'empty devices' => [['devices' => ''], 'rules.devices'],
            'empty delay' => [['delay' => ''], 'rules.delay'],
            'empty path' => [['paths' => ['']], 'rules.paths.0'],
        ];
        foreach ($cases as $label => [$rules, $field]) {
            $errors = $this->patchJson(self::BASE."/{$popup->id}", ['rules' => $rules])->assertUnprocessable()->json('errors');
            $this->assertArrayHasKey($field, $errors, $label);
        }

        // An end alone is fine; an empty date is none.
        $this->patchJson(self::BASE."/{$popup->id}", ['rules' => ['ends_at' => '2026-12-20T09:00:00Z']])->assertOk();
        $this->patchJson(self::BASE."/{$popup->id}", ['rules' => ['starts_at' => '', 'ends_at' => '']])->assertOk()
            ->assertJsonPath('rules.starts_at', null)
            ->assertJsonPath('rules.ends_at', null);
    }

    public function test_a_manager_lists_the_website_domains(): void
    {
        $workspace = $this->setUpWorkspace();
        $url = "/api/agencies/northwind-studio/workspaces/{$workspace->slug}";
        Sanctum::actingAs($this->adminOf($workspace->agency));

        $this->assertMatchesRegularExpression('/^[a-z0-9]{24}$/', $workspace->embed_key);
        $this->patchJson($url, ['embed_domains' => ['AuroraCoffee.example', '*.aurora.example', '*.aurora.co.uk', 'localhost']])->assertOk()
            ->assertJsonPath('embed_domains', ['auroracoffee.example', '*.aurora.example', '*.aurora.co.uk', 'localhost'])
            ->assertJsonPath('embed_key', $workspace->embed_key);

        foreach ([['https://aurora.example'], ['*.com'], ['*.co.uk'], ['*.github.io'], ['a b.example'], ['shop.example/path'], ['x.example', 'X.example']] as $domains) {
            $this->patchJson($url, ['embed_domains' => $domains])->assertUnprocessable();
        }
    }
}

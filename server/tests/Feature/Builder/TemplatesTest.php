<?php

namespace Tests\Feature\Builder;

use App\Models\Style;
use App\Models\Template;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

class TemplatesTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const BASE = '/api/agencies/northwind-studio/workspaces/aurora-coffee/templates';

    private function workspace()
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);

        return $this->workspaceIn($agency, ['name' => 'Aurora Coffee']);
    }

    public function test_an_assigned_member_creates_edits_and_deletes_a_template(): void
    {
        $workspace = $this->workspace();
        $member = $this->memberOf($workspace->agency);
        $workspace->users()->attach($member);
        Sanctum::actingAs($member);

        $mjml = "<mjml>\n  <mj-body>{{ first_name }} @include('x') <?php ?></mj-body>\n</mjml>";
        $id = $this->postJson(self::BASE, ['name' => 'Welcome', 'subject' => 'Hello', 'mjml' => $mjml])
            ->assertCreated()
            ->assertJsonPath('name', 'Welcome')
            ->assertJsonPath('mjml', $mjml) // stored as written, never evaluated
            ->assertJsonPath('style_id', null)
            ->json('id');

        $this->assertExactKeys(
            ['id', 'name', 'subject', 'preheader', 'style_id', 'mjml', 'created_at', 'updated_at'],
            $this->getJson(self::BASE."/$id")->assertOk(),
        );

        $this->patchJson(self::BASE."/$id", ['preheader' => 'Fresh beans'])
            ->assertOk()->assertJsonPath('preheader', 'Fresh beans')->assertJsonPath('mjml', $mjml)->assertJsonPath('subject', 'Hello');
        $this->patchJson(self::BASE."/$id", ['mjml' => '', 'subject' => null])
            ->assertOk()->assertJsonPath('mjml', '')->assertJsonPath('subject', null);

        $this->deleteJson(self::BASE."/$id")->assertNoContent();
        $this->getJson(self::BASE."/$id")->assertNotFound();
    }

    public function test_the_list_is_newest_edit_first_and_leaves_the_mjml_out(): void
    {
        $workspace = $this->workspace();
        Template::factory()->for($workspace)->create(['name' => 'Old', 'updated_at' => now()->subDay()]);
        Template::factory()->for($workspace)->create(['name' => 'New']);
        Template::factory()->create(['name' => 'Elsewhere']);
        Sanctum::actingAs($this->adminOf($workspace->agency));

        $list = $this->getJson(self::BASE)->assertOk()->assertJsonPath('*.name', ['New', 'Old']);
        $this->assertExactKeys(['id', 'name', 'subject', 'preheader', 'style_id', 'created_at', 'updated_at'], $list, '0');
    }

    public function test_validation(): void
    {
        $workspace = $this->workspace();
        $brand = $workspace->brand();
        $foreign = Style::factory()->create();
        Sanctum::actingAs($this->ownerOf($workspace->agency));

        $this->postJson(self::BASE, [])->assertJsonValidationErrors('name');
        $this->postJson(self::BASE, ['name' => 'X', 'mjml' => str_repeat('a', 500_001)])->assertJsonValidationErrors('mjml');
        // The overlay must be an overlay of this workspace: not the brand, not another workspace's.
        $this->postJson(self::BASE, ['name' => 'X', 'style_id' => $brand->id])->assertJsonValidationErrors('style_id');
        $this->postJson(self::BASE, ['name' => 'X', 'style_id' => $foreign->id])->assertJsonValidationErrors('style_id');

        $overlay = Style::factory()->for($workspace)->create();
        $id = $this->postJson(self::BASE, ['name' => 'X', 'style_id' => $overlay->id])->assertCreated()->json('id');
        // Deleting the overlay takes it off the template.
        $overlay->delete();
        $this->getJson(self::BASE."/$id")->assertJsonPath('style_id', null);
    }

    public function test_saving_content_is_not_logged_but_a_rename_is(): void
    {
        $workspace = $this->workspace();
        $template = Template::factory()->for($workspace)->create(['name' => 'Welcome']);
        Sanctum::actingAs($this->ownerOf($workspace->agency));
        Activity::query()->delete();

        $this->patchJson(self::BASE."/{$template->id}", ['mjml' => '<mjml></mjml>'])->assertOk();
        $this->assertSame(0, Activity::count());

        $this->patchJson(self::BASE."/{$template->id}", ['name' => 'Welcome v2'])->assertOk();
        $entry = Activity::sole();
        $this->assertSame($workspace->agency_id, $entry->properties['agency_id']);
        $this->assertSame($workspace->id, $entry->properties['workspace_id']);
    }
}

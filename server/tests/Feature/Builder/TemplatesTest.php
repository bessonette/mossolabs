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
            ['id', 'name', 'subject', 'preheader', 'style_id', 'mjml', 'variables', 'utm', 'created_at', 'updated_at'],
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

    public function test_a_template_keeps_its_own_variables(): void
    {
        $workspace = $this->workspace();
        Sanctum::actingAs($this->adminOf($workspace->agency));

        $id = $this->postJson(self::BASE, ['name' => 'Offer'])->assertCreated()->assertJsonPath('variables', [])->json('id');

        // Stored as sent: an ESP tag is a value like any other, and an emptied value is ''.
        $variables = [['name' => 'cta-url', 'value' => 'https://example.com/sale?utm_source=mail&x={{ id }}'], ['name' => 'cta-label', 'value' => '']];
        $this->patchJson(self::BASE."/$id", ['variables' => $variables])->assertOk()->assertJsonPath('variables', $variables);
        // Another save leaves them alone; a new list replaces the old one; null clears it.
        $this->patchJson(self::BASE."/$id", ['subject' => 'Hi'])->assertOk()->assertJsonPath('variables', $variables);
        $this->patchJson(self::BASE."/$id", ['variables' => [['name' => 'x', 'value' => '1']]])->assertOk()->assertJsonPath('variables', [['name' => 'x', 'value' => '1']]);
        $this->patchJson(self::BASE."/$id", ['variables' => null])->assertOk()->assertJsonPath('variables', []);

        $bad = fn (array $variables) => $this->patchJson(self::BASE."/$id", ['variables' => $variables])->assertUnprocessable();
        $bad([['name' => 'CTA url', 'value' => 'x']])->assertJsonValidationErrors('variables.0.name');
        $bad([['name' => 'a', 'value' => 'x'], ['name' => 'a', 'value' => 'y']])->assertJsonValidationErrors('variables.0.name');
        $bad([['name' => 'a', 'value' => '"><script>']])->assertJsonValidationErrors('variables.0.value');
        $bad([['name' => 'a', 'value' => str_repeat('a', 2001)]])->assertJsonValidationErrors('variables.0.value');
        $bad([['name' => 'a']])->assertJsonValidationErrors('variables.0.value');
        $bad([['name' => 'a', 'value' => 'x', 'extra' => 1]])->assertJsonValidationErrors('variables.0');
        $bad(array_map(fn ($i) => ['name' => "v$i", 'value' => 'x'], range(1, 51)))->assertJsonValidationErrors('variables');
    }

    public function test_a_template_keeps_its_campaign_tracking(): void
    {
        $workspace = $this->workspace();
        Sanctum::actingAs($this->adminOf($workspace->agency));

        $id = $this->postJson(self::BASE, ['name' => 'Offer'])->assertCreated()->json('id');
        $this->assertSame([], $this->getJson(self::BASE."/$id")->json('utm'));

        // Only what has a value is kept; an ESP tag is a value like any other.
        $utm = fn (array $body) => $this->patchJson(self::BASE."/$id", $body)->assertOk()->json('utm');
        $this->assertSame(
            ['source' => 'newsletter', 'medium' => 'email', 'campaign' => '{{ campaign }}'],
            $utm(['utm' => ['source' => 'newsletter', 'medium' => 'email', 'campaign' => '{{ campaign }}', 'term' => '', 'content' => null]]),
        );
        // Another save leaves it alone; a new set replaces the old one; null clears it.
        $this->assertSame('newsletter', $utm(['subject' => 'Hi'])['source']);
        $this->assertSame(['source' => 'x'], $utm(['utm' => ['source' => 'x']]));
        $this->assertSame([], $utm(['utm' => null]));

        $this->patchJson(self::BASE."/$id", ['utm' => ['source' => '"><b>']])->assertJsonValidationErrors('utm.source');
        $this->patchJson(self::BASE."/$id", ['utm' => ['source' => str_repeat('a', 121)]])->assertJsonValidationErrors('utm.source');
        $this->patchJson(self::BASE."/$id", ['utm' => ['sauce' => 'x']])->assertJsonValidationErrors('utm');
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

<?php

namespace Tests\Feature\Knowledge;

use App\Http\Resources\DocSummaryResource;
use App\Models\Doc;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** A client's knowledge: notes and docs in Markdown (DocController). */
class DocsTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const BASE = '/api/agencies/northwind-studio/workspaces/aurora-coffee/docs';

    private Workspace $workspace;

    protected function setUp(): void
    {
        parent::setUp();
        $this->workspace = $this->workspaceIn($this->agency(['name' => 'Northwind Studio']), ['name' => 'Aurora Coffee']);
    }

    public function test_a_member_who_builds_writes_reads_and_deletes_a_doc(): void
    {
        $member = $this->memberOf($this->workspace->agency);
        $this->workspace->users()->attach($member);
        Sanctum::actingAs($member);

        $created = $this->postJson(self::BASE, ['title' => 'Brand voice', 'body' => "## Tone\n\nWarm and plain."])->assertCreated();
        $this->assertExactKeys(['id', 'title', 'body', 'created_at', 'created_by', 'updated_at', 'updated_by'], $created);
        $created->assertJsonPath('created_by', ['id' => $member->id, 'name' => $member->name])
            ->assertJsonPath('updated_by.id', $member->id);
        $id = $created->json('id');

        // A title alone is a doc; the body starts empty.
        $this->postJson(self::BASE, ['title' => 'Contacts'])->assertCreated()->assertJsonPath('body', '');

        $list = $this->getJson(self::BASE)->assertOk();
        $this->assertSame(['Brand voice', 'Contacts'], array_column($list->json(), 'title'));
        $this->assertExactKeys(['id', 'title', 'excerpt', 'updated_at', 'updated_by'], $list, '0');
        $list->assertJsonPath('0.excerpt', 'Tone Warm and plain.');

        // Someone else saves it: they become its editor, the author stays.
        $owner = $this->ownerOf($this->workspace->agency);
        Sanctum::actingAs($owner);
        $this->patchJson(self::BASE."/$id", ['body' => "<script>alert(1)</script>\n\nKept as written."])->assertOk()
            ->assertJsonPath('body', "<script>alert(1)</script>\n\nKept as written.")
            ->assertJsonPath('created_by.id', $member->id)
            ->assertJsonPath('updated_by.id', $owner->id);

        // An emptied body is the empty string, not null.
        $this->patchJson(self::BASE."/$id", ['body' => ''])->assertOk()->assertJsonPath('body', '');

        // A save that changes nothing leaves the editor alone.
        Sanctum::actingAs($member);
        $this->patchJson(self::BASE."/$id", ['title' => 'Brand voice'])->assertOk()->assertJsonPath('updated_by.id', $owner->id);

        $this->getJson(self::BASE."/$id")->assertOk()->assertJsonPath('title', 'Brand voice');
        $this->deleteJson(self::BASE."/$id")->assertNoContent();
        $this->getJson(self::BASE."/$id")->assertNotFound();
    }

    public function test_the_body_is_stored_as_written_and_the_title_trimmed(): void
    {
        Sanctum::actingAs($this->ownerOf($this->workspace->agency));
        $body = "    $ klaviyo send --list internal\n\nThen check the inbox.\n\n";

        $id = $this->postJson(self::BASE, ['title' => '  How to test  ', 'body' => $body])->assertCreated()
            ->assertJsonPath('title', 'How to test')
            ->assertJsonPath('body', $body)
            ->json('id');
        $this->patchJson(self::BASE."/$id", ['title' => '   '])->assertJsonValidationErrors('title');
        $this->patchJson(self::BASE."/$id", ['body' => "  indented\n"])->assertOk()->assertJsonPath('body', "  indented\n");
    }

    public function test_a_save_over_someone_elses_is_refused(): void
    {
        $doc = Doc::factory()->for($this->workspace)->create(['title' => 'Brand voice', 'body' => 'First']);
        $began = $doc->updated_at->toJSON();
        $admin = $this->adminOf($this->workspace->agency);
        $member = $this->memberOf($this->workspace->agency);
        $this->workspace->users()->attach($member);

        // The admin saves first, a second later.
        $this->travel(1)->seconds();
        Sanctum::actingAs($admin);
        $this->patchJson(self::BASE."/{$doc->id}", ['body' => 'Admin’s section', 'updated_at' => $began])->assertOk();

        // The member's edit began from the old copy: refused, and nothing is lost.
        Sanctum::actingAs($member);
        $this->patchJson(self::BASE."/{$doc->id}", ['body' => 'Member’s typo fix', 'updated_at' => $began])
            ->assertStatus(409)
            ->assertJsonPath('message', "{$admin->name} saved this doc while you were editing. Copy your changes, then reload the page.");
        $this->assertSame('Admin’s section', $doc->fresh()->body);

        // From the current copy it saves.
        $current = $this->getJson(self::BASE."/{$doc->id}")->json('updated_at');
        $this->patchJson(self::BASE."/{$doc->id}", ['body' => 'Member’s typo fix', 'updated_at' => $current])->assertOk();
        $this->patchJson(self::BASE."/{$doc->id}", ['updated_at' => 'yesterday-ish'])->assertJsonValidationErrors('updated_at');
    }

    public function test_search_finds_a_word_in_the_title_or_the_body(): void
    {
        Doc::factory()->for($this->workspace)->create(['title' => 'Sending details', 'body' => 'Klaviyo, from hello@aurora.example']);
        Doc::factory()->for($this->workspace)->create(['title' => 'Brand voice', 'body' => 'Warm and plain.']);
        Doc::factory()->for($this->workspace)->create(['title' => 'Klaviyo lists', 'body' => 'Three lists.']);
        Doc::factory()->for($this->workspaceIn($this->workspace->agency))->create(['title' => 'Klaviyo elsewhere']);
        Sanctum::actingAs($this->ownerOf($this->workspace->agency));

        $titles = fn (string $q) => array_column($this->getJson(self::BASE.'?q='.urlencode($q))->assertOk()->json(), 'title');
        $this->assertSame(['Klaviyo lists', 'Sending details'], $titles('klaviyo'));
        $this->assertSame(['Brand voice'], $titles('WARM'));
        $this->assertSame([], $titles('nothing like it'));
        $this->getJson(self::BASE.'?q[]=klaviyo')->assertJsonValidationErrors('q');
    }

    public function test_validation(): void
    {
        $doc = Doc::factory()->for($this->workspace)->create();
        Sanctum::actingAs($this->ownerOf($this->workspace->agency));

        $this->postJson(self::BASE, [])->assertJsonValidationErrors('title');
        $this->postJson(self::BASE, ['title' => str_repeat('a', 201)])->assertJsonValidationErrors('title');
        $this->postJson(self::BASE, ['title' => 'Handbook', 'body' => str_repeat('a', Doc::MAX_BODY + 1)])
            ->assertJsonValidationErrors(['body' => 'Keep a doc under 100,000 characters. Split it into two.']);
        $this->postJson(self::BASE, ['title' => 'Handbook', 'body' => str_repeat('a', Doc::MAX_BODY)])->assertCreated();
        $this->patchJson(self::BASE."/{$doc->id}", ['title' => ''])->assertJsonValidationErrors('title');
        $this->patchJson(self::BASE."/{$doc->id}", ['body' => ['not', 'text']])->assertJsonValidationErrors('body');
    }

    public function test_only_people_who_can_open_the_client_reach_its_docs(): void
    {
        $doc = Doc::factory()->for($this->workspace)->create(['title' => 'Secret']);
        $url = self::BASE."/{$doc->id}";

        // A member not assigned to this client.
        Sanctum::actingAs($this->memberOf($this->workspace->agency));
        $this->getJson(self::BASE)->assertNotFound();
        $this->getJson($url)->assertNotFound();
        $this->postJson(self::BASE, ['title' => 'Mine'])->assertNotFound();
        $this->patchJson($url, ['title' => 'Mine'])->assertNotFound();
        $this->deleteJson($url)->assertNotFound();

        // Another agency's owner, even with a body that would not validate (a 422 would tell them it exists).
        Sanctum::actingAs($this->ownerOf($this->agency()));
        $this->getJson($url)->assertNotFound();
        $this->postJson(self::BASE, [])->assertNotFound();
        $this->patchJson($url, ['title' => ''])->assertNotFound();
        $this->deleteJson($url)->assertNotFound();

        // This agency's client, another client's doc.
        $foreign = Doc::factory()->for($this->workspaceIn($this->agency()))->create();
        Sanctum::actingAs($this->ownerOf($this->workspace->agency));
        $this->getJson(self::BASE."/{$foreign->id}")->assertNotFound();
        $this->patchJson(self::BASE."/{$foreign->id}", ['title' => 'Taken'])->assertNotFound();
        $this->deleteJson(self::BASE."/{$foreign->id}")->assertNotFound();
        $this->assertModelExists($foreign);
        $this->assertSame('Secret', $doc->fresh()->title);
    }

    public function test_create_rename_and_delete_are_logged_but_never_the_body(): void
    {
        Sanctum::actingAs($this->ownerOf($this->workspace->agency));
        Activity::query()->delete();

        $id = $this->postJson(self::BASE, ['title' => 'Brand voice', 'body' => 'Private notes'])->json('id');
        $created = Activity::sole();
        $this->assertSame(['title' => 'Brand voice'], $created->attribute_changes['attributes']);
        $this->assertSame($this->workspace->id, $created->properties['workspace_id']);

        $this->patchJson(self::BASE."/$id", ['body' => 'More private notes'])->assertOk();
        $this->assertSame(1, Activity::count());

        $this->patchJson(self::BASE."/$id", ['title' => 'Voice'])->assertOk();
        $this->deleteJson(self::BASE."/$id")->assertNoContent();
        $this->assertSame(['created', 'updated', 'deleted'], Activity::orderBy('id')->pluck('event')->all());
        $this->assertStringNotContainsString('Private notes', Activity::all()->toJson());
    }

    public function test_the_excerpt_is_plain_text_on_one_line(): void
    {
        $this->assertSame('Tone Warm, plain. Read the guide. A list item Done logo', DocSummaryResource::excerpt(
            "# Tone\n\n> **Warm**, _plain_.\n\nRead [the guide](https://example.com).\n\n- A list item\n- [x] Done\n![logo](logo.png)"
        ));
        $this->assertSame('Merge tag: {{ first_name }}, kept whole.', DocSummaryResource::excerpt('Merge tag: `{{ first_name }}`, __kept__ whole.'));
        $this->assertSame('', DocSummaryResource::excerpt(''));
        $long = DocSummaryResource::excerpt(str_repeat('word ', 100));
        $this->assertSame(200, mb_strwidth($long));
        $this->assertStringEndsWith('…', $long);
    }
}

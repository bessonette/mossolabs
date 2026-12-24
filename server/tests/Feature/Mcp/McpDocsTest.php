<?php

namespace Tests\Feature\Mcp;

use App\Mcp\McpContext;
use App\Mcp\Servers\MossoServer;
use App\Mcp\Tools\ListDocs;
use App\Mcp\Tools\ReadDoc;
use App\Models\Agency;
use App\Models\Doc;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** An agent reads a client's knowledge, and only reads it. */
class McpDocsTest extends TestCase
{
    use CreatesUsers, RefreshDatabase;

    private Agency $agency;

    private Workspace $aurora;

    protected function setUp(): void
    {
        parent::setUp();
        $this->agency = $this->agency(['name' => 'Northwind Studio']);
        $this->aurora = $this->workspaceIn($this->agency, ['name' => 'Aurora Coffee']);
    }

    private function agent(User $user, ?Agency $agency = null)
    {
        $token = $user->createToken('agent', McpContext::abilitiesFor($agency ?? $this->agency))->accessToken;

        return MossoServer::actingAs($user->withAccessToken($token));
    }

    public function test_an_agent_lists_and_reads_a_clients_docs(): void
    {
        $voice = Doc::factory()->for($this->aurora)->create(['title' => 'Brand voice', 'body' => "## Tone\n\nWarm, plain, no exclamation marks."]);
        Doc::factory()->for($this->aurora)->create(['title' => 'ESP details']);
        Doc::factory()->for($this->workspaceIn($this->agency))->create(['title' => 'Another client']);
        $agent = $this->agent($this->ownerOf($this->agency));

        $agent->tool(ListDocs::class, ['workspace' => 'aurora-coffee'])->assertOk()
            ->assertStructuredContentPath('docs.0.title', 'Brand voice')
            ->assertStructuredContentPath('docs.1.title', 'ESP details')
            ->assertDontSee('Another client');

        $agent->tool(ReadDoc::class, ['workspace' => 'aurora-coffee', 'id' => $voice->id])->assertOk()
            ->assertStructuredContentPath('body', "## Tone\n\nWarm, plain, no exclamation marks.")
            ->assertStructuredContentPath('url', fn ($url) => str_ends_with($url, "/a/northwind-studio/w/aurora-coffee/knowledge/{$voice->id}"));
    }

    public function test_an_agent_reads_no_doc_it_could_not_open_in_the_app(): void
    {
        $other = $this->workspaceIn($this->agency, ['name' => 'Fjord Outdoor']);
        $hidden = Doc::factory()->for($other)->create(['title' => 'Fjord secrets']);

        // A doc of another client, asked for through this one.
        $this->agent($this->ownerOf($this->agency))->tool(ReadDoc::class, ['workspace' => 'aurora-coffee', 'id' => $hidden->id])
            ->assertHasErrors(['No doc with that id in this workspace.']);

        // A member not assigned to that client.
        $member = $this->memberOf($this->agency);
        $this->aurora->users()->attach($member);
        $this->agent($member)->tool(ListDocs::class, ['workspace' => 'fjord-outdoor'])->assertHasErrors();
        $this->agent($member)->tool(ReadDoc::class, ['workspace' => 'fjord-outdoor', 'id' => $hidden->id])->assertHasErrors();

        // Another agency's token.
        $elsewhere = $this->agency();
        $this->agent($this->ownerOf($elsewhere), $elsewhere)->tool(ListDocs::class, ['workspace' => 'aurora-coffee'])->assertHasErrors();
    }

    public function test_docs_are_read_only_to_agents(): void
    {
        $user = $this->ownerOf($this->agency);
        $api = $user->createToken('agent', McpContext::abilitiesFor($this->agency))->plainTextToken;

        $tools = collect($this->withToken($api)->postJson('/mcp', ['jsonrpc' => '2.0', 'id' => 1, 'method' => 'tools/list'])->assertOk()->json('result.tools'));
        $docTools = $tools->filter(fn ($t) => str_contains($t['name'], 'doc'));

        $this->assertEqualsCanonicalizing(['list-docs', 'read-doc'], $docTools->pluck('name')->all());
        $docTools->each(fn ($t) => $this->assertTrue($t['annotations']['readOnlyHint'] ?? false, "{$t['name']} must be read-only"));
    }
}

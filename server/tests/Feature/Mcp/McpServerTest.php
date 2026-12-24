<?php

namespace Tests\Feature\Mcp;

use App\Enums\AgencyRole;
use App\Http\Middleware\EnsureMcpToken;
use App\Mcp\McpContext;
use App\Mcp\Servers\MossoServer;
use App\Mcp\Tools\GetBlock;
use App\Mcp\Tools\GetBrand;
use App\Mcp\Tools\GetTemplate;
use App\Mcp\Tools\ListBlocks;
use App\Mcp\Tools\ListImages;
use App\Mcp\Tools\ListTemplates;
use App\Mcp\Tools\ListWorkspaces;
use App\Mcp\Tools\RenderMjml;
use App\Mcp\Tools\SaveBlock;
use App\Mcp\Tools\SaveTemplate;
use App\Models\Agency;
use App\Models\Block;
use App\Models\Style;
use App\Models\Template;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** The MCP server, with the real render process (Node). */
class McpServerTest extends TestCase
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

    /** $user holding an API token for $agency, as the MCP route would authenticate them. */
    private function agent(User $user, ?Agency $agency = null)
    {
        $token = $user->createToken('agent', McpContext::abilitiesFor($agency ?? $this->agency))->accessToken;

        return MossoServer::actingAs($user->withAccessToken($token));
    }

    private function rpc(string $token, string $method, array $params = [])
    {
        $this->forgetAuth();

        return $this->withToken($token)->postJson('/mcp', ['jsonrpc' => '2.0', 'id' => 1, 'method' => $method, 'params' => $params]);
    }

    public function test_over_http_it_takes_an_agency_api_token_and_nothing_else(): void
    {
        $user = $this->ownerOf($this->agency);
        $api = $user->createToken('agent', McpContext::abilitiesFor($this->agency))->plainTextToken;

        $this->postJson('/mcp', ['jsonrpc' => '2.0', 'id' => 1, 'method' => 'tools/list'])->assertUnauthorized();
        $this->rpc($user->issueSessionToken(), 'tools/list')->assertForbidden()->assertJsonPath('message', EnsureMcpToken::MESSAGE);

        $init = $this->rpc($api, 'initialize', ['protocolVersion' => '2025-06-18', 'capabilities' => [], 'clientInfo' => ['name' => 'test', 'version' => '1']])->assertOk();
        $this->assertSame('Mosso Labs', $init->json('result.serverInfo.name'));
        $this->assertStringContainsString('mj-include', $init->json('result.instructions'));

        $tools = $this->rpc($api, 'tools/list')->assertOk()->json('result.tools.*.name');
        $this->assertEqualsCanonicalizing(
            ['list-workspaces', 'get-brand', 'list-images', 'list-docs', 'read-doc', 'list-blocks', 'get-block', 'save-block', 'list-templates', 'get-template', 'save-template', 'render-mjml',
                'list-projects', 'get-project', 'save-project', 'clone-project', 'save-deliverable', 'save-task'],
            $tools,
        );

        $call = $this->rpc($api, 'tools/call', ['name' => 'list-workspaces', 'arguments' => (object) []])->assertOk();
        $this->assertSame('aurora-coffee', $call->json('result.structuredContent.workspaces.0.slug'));

        // Leaving the agency turns the token off.
        $this->agency->memberships()->where('user_id', $user->id)->delete();
        $this->rpc($api, 'tools/list')->assertForbidden();
    }

    public function test_an_agent_reads_the_brand_reuses_blocks_and_saves_a_template(): void
    {
        $this->aurora->brand()->update(['settings' => ['colors' => ['primary' => '#7B3F1D']], 'css' => '.eyebrow { color: var(--color-primary); }']);
        Style::factory()->for($this->aurora)->create(['name' => 'Holiday', 'settings' => ['colors' => ['primary' => '#B3261E']]]);
        Block::factory()->for($this->aurora)->create(['name' => 'Footer', 'slug' => 'footer', 'description' => 'Legal line', 'mjml' => '<mj-section><mj-column><mj-text>Aurora Coffee, Bergen</mj-text></mj-column></mj-section>']);
        $agent = $this->agent($this->memberOfWorkspace());

        $agent->tool(ListWorkspaces::class)->assertOk()
            ->assertStructuredContentPath('workspaces', [['slug' => 'aurora-coffee', 'name' => 'Aurora Coffee', 'templates' => 0, 'blocks' => 1]]);

        $agent->tool(GetBrand::class, ['workspace' => 'aurora-coffee'])->assertOk()
            ->assertStructuredContentPath('variables.color-primary', '#7B3F1D')
            ->assertStructuredContentPath('variables.width', '600px')
            ->assertStructuredContentPath('overlays', ['Holiday'])
            ->assertStructuredContentPath('classes', ['h1', 'h2', 'h3', 'muted', 'surface', 'primary']);
        $agent->tool(GetBrand::class, ['workspace' => 'aurora-coffee', 'overlay' => 'Holiday'])
            ->assertStructuredContentPath('variables.color-primary', '#B3261E');

        $agent->tool(ListBlocks::class, ['workspace' => 'aurora-coffee'])
            ->assertStructuredContentPath('blocks', [['slug' => 'footer', 'name' => 'Footer', 'description' => 'Legal line']]);
        $agent->tool(GetBlock::class, ['workspace' => 'aurora-coffee', 'slug' => 'footer'])->assertSee('Aurora Coffee, Bergen');

        $mjml = "<mjml>\n<mj-body>\n<mj-section background-color=\"var(--color-primary)\"><mj-column><mj-text mj-class=\"h1\">Hello</mj-text></mj-column></mj-section>\n<mj-include path=\"footer\" />\n</mj-body>\n</mjml>";

        $agent->tool(RenderMjml::class, ['workspace' => 'aurora-coffee', 'mjml' => $mjml, 'overlay' => 'Holiday', 'include_html' => true])->assertOk()
            ->assertStructuredContentPath('ok', true)
            ->assertSee(['#B3261E', 'Aurora Coffee, Bergen']);

        $agent->tool(SaveTemplate::class, ['workspace' => 'aurora-coffee', 'name' => 'Welcome', 'subject' => 'Hi', 'mjml' => $mjml, 'overlay' => 'Holiday'])->assertOk()
            ->assertStructuredContentPath('saved', true)
            ->assertStructuredContentPath('ok', true)
            ->assertStructuredContentPath('url', config('app.frontend_url').'/a/northwind-studio/w/aurora-coffee/t/'.Template::sole()->id);

        $template = Template::sole();
        $this->assertSame($mjml, $template->mjml);
        $this->assertSame('Holiday', $template->style->name);
        $this->assertSame($this->aurora->id, $template->workspace_id);

        $agent->tool(ListTemplates::class, ['workspace' => 'aurora-coffee'])->assertStructuredContentPath('templates.0.overlay', 'Holiday');
        $agent->tool(GetTemplate::class, ['workspace' => 'aurora-coffee', 'id' => $template->id])->assertStructuredContentPath('mjml', $mjml);

        // The email's own variables reach the block it includes; one nothing sets is named with its block.
        Block::factory()->for($this->aurora)->create(['name' => 'CTA', 'slug' => 'cta', 'mjml' => '<mj-section><mj-column><mj-button href="var(--cta-url)">var(--cta-label, Shop)</mj-button></mj-column></mj-section>']);
        $withCta = "<mjml>\n<mj-body>\n<mj-include path=\"cta\" />\n</mj-body>\n</mjml>";
        $agent->tool(RenderMjml::class, ['workspace' => 'aurora-coffee', 'mjml' => $withCta])->assertOk()
            ->assertStructuredContentPath('ok', false)
            ->assertStructuredContentPath('warnings.0.variable', 'cta-url')
            ->assertStructuredContentPath('warnings.0.line', 3)
            ->assertSee('Block \"cta\" uses var(--cta-url)', false);
        $variables = [['name' => 'cta-url', 'value' => 'https://example.com/roast']];
        $agent->tool(RenderMjml::class, ['workspace' => 'aurora-coffee', 'mjml' => $withCta, 'variables' => $variables, 'include_text' => true])->assertOk()
            ->assertStructuredContentPath('ok', true)
            ->assertStructuredContentPath('text', "Shop (https://example.com/roast)\n");
        $agent->tool(SaveTemplate::class, ['workspace' => 'aurora-coffee', 'id' => $template->id, 'variables' => $variables])->assertOk();
        $agent->tool(GetTemplate::class, ['workspace' => 'aurora-coffee', 'id' => $template->id])->assertStructuredContentPath('variables', $variables);
        $agent->tool(SaveTemplate::class, ['workspace' => 'aurora-coffee', 'id' => $template->id, 'variables' => [['name' => 'Bad name', 'value' => 'x']]])->assertHasErrors();

        // One use of a block gets its own value on the include; campaign tracking lands on every link.
        $twice = "<mjml>\n<mj-body>\n<mj-include path=\"cta\" cta-url=\"https://example.com/a\" cta-label=\"First\" />\n<mj-include path=\"cta\" />\n</mj-body>\n</mjml>";
        $agent->tool(RenderMjml::class, ['workspace' => 'aurora-coffee', 'mjml' => $twice, 'variables' => $variables, 'utm' => ['source' => 'news', 'medium' => 'email'], 'include_text' => true])->assertOk()
            ->assertStructuredContentPath('ok', true)
            ->assertStructuredContentPath('text', "First (https://example.com/a?utm_source=news&utm_medium=email)\n\nShop (https://example.com/roast?utm_source=news&utm_medium=email)\n");
        $agent->tool(SaveTemplate::class, ['workspace' => 'aurora-coffee', 'id' => $template->id, 'utm' => ['source' => 'news']])->assertOk();
        $agent->tool(GetTemplate::class, ['workspace' => 'aurora-coffee', 'id' => $template->id])->assertStructuredContentPath('utm.source', 'news');
        $this->assertSame($variables, $template->fresh()->variables);

        // Update: only what is sent changes; an empty overlay takes it off.
        $agent->tool(SaveTemplate::class, ['workspace' => 'aurora-coffee', 'id' => $template->id, 'subject' => 'Hello again', 'overlay' => ''])->assertOk();
        $this->assertSame(['Welcome', 'Hello again', $mjml, null, $variables], array_values($template->fresh()->only(['name', 'subject', 'mjml', 'style_id', 'variables'])));
    }

    public function test_problems_come_back_with_their_lines_and_the_template_is_still_saved(): void
    {
        $agent = $this->agent($this->ownerOf($this->agency));
        $mjml = "<mjml>\n<mj-body>\n<mj-include path=\"nope\" />\n<mj-section><mj-column><mj-bogus /><mj-text color=\"var(--missing)\">x</mj-text></mj-column></mj-section>\n</mj-body>\n</mjml>";

        $agent->tool(RenderMjml::class, ['workspace' => 'aurora-coffee', 'mjml' => $mjml])->assertOk()
            ->assertStructuredContentPath('ok', false)
            ->assertStructuredContentPath('warnings.0', ['message' => 'Block "nope" does not exist for this client.', 'line' => 3])
            ->assertStructuredContentPath('warnings.1.line', 4)
            ->assertStructuredContentPath('issues.0.line', 4)
            ->assertStructuredContentMissingPath('html');

        $agent->tool(SaveTemplate::class, ['workspace' => 'aurora-coffee', 'name' => 'Draft', 'mjml' => $mjml])
            ->assertStructuredContentPath('saved', true)->assertStructuredContentPath('ok', false);
        $this->assertSame(1, Template::count());

        $agent->tool(SaveTemplate::class, ['workspace' => 'aurora-coffee'])->assertHasErrors();
        $agent->tool(SaveTemplate::class, ['workspace' => 'aurora-coffee', 'name' => 'X', 'mjml' => '<mjml />', 'overlay' => 'Nope'])->assertHasErrors();
        $agent->tool(SaveTemplate::class, ['workspace' => 'aurora-coffee', 'id' => 999, 'name' => 'X'])->assertHasErrors();
        $this->assertSame(1, Template::count());
    }

    public function test_save_block_creates_then_updates_by_slug(): void
    {
        $agent = $this->agent($this->ownerOf($this->agency));

        $agent->tool(SaveBlock::class, ['workspace' => 'aurora-coffee', 'slug' => 'cta', 'name' => 'CTA', 'mjml' => '<mj-button href="https://example.com">Go</mj-button>'])
            ->assertOk()->assertStructuredContentPath('created', true)->assertStructuredContentPath('ok', true);
        $agent->tool(SaveBlock::class, ['workspace' => 'aurora-coffee', 'slug' => 'cta', 'description' => 'The button'])
            ->assertOk()->assertStructuredContentPath('created', false);
        $this->assertSame(['CTA', 'The button'], array_values(Block::sole()->only(['name', 'description'])));

        $agent->tool(SaveBlock::class, ['workspace' => 'aurora-coffee', 'slug' => 'Bad Slug', 'name' => 'X', 'mjml' => 'x'])->assertHasErrors();
        $agent->tool(SaveBlock::class, ['workspace' => 'aurora-coffee', 'slug' => 'new'])->assertHasErrors();
        $this->assertSame(1, Block::count());
    }

    public function test_the_token_reaches_its_own_agency_and_the_users_own_workspaces_only(): void
    {
        $lumen = $this->workspaceIn($this->agency, ['name' => 'Lumen Bank']);
        $secret = Template::factory()->for($lumen)->create(['name' => 'Secret']);
        $other = $this->agency(['name' => 'Other']);
        $theirs = $this->workspaceIn($other, ['name' => 'Their Client']);
        $foreign = Template::factory()->for($theirs)->create(['name' => 'Foreign']);

        // A member assigned to Aurora only: Lumen does not exist for their agent.
        $agent = $this->agent($this->memberOfWorkspace());
        $agent->tool(ListWorkspaces::class)->assertStructuredContentPath('workspaces.*.slug', ['aurora-coffee']);
        foreach (['lumen-bank', 'their-client', 'nope'] as $slug) {
            $agent->tool(ListTemplates::class, ['workspace' => $slug])->assertHasErrors()->assertDontSee(['Secret', 'Foreign']);
            $agent->tool(SaveTemplate::class, ['workspace' => $slug, 'name' => 'X', 'mjml' => '<mjml />'])->assertHasErrors();
            $agent->tool(SaveBlock::class, ['workspace' => $slug, 'slug' => 'x', 'name' => 'X', 'mjml' => 'x'])->assertHasErrors();
        }
        // Another workspace's ids through a workspace they do have.
        $agent->tool(GetTemplate::class, ['workspace' => 'aurora-coffee', 'id' => $secret->id])->assertHasErrors()->assertDontSee('Secret');
        $agent->tool(SaveTemplate::class, ['workspace' => 'aurora-coffee', 'id' => $foreign->id, 'name' => 'Taken'])->assertHasErrors();

        // A user in two agencies: the token is for one of them.
        $both = $this->ownerOf($this->agency);
        $other->addMember($both, AgencyRole::Owner);
        $this->agent($both)->tool(ListTemplates::class, ['workspace' => 'their-client'])->assertHasErrors();
        $this->agent($both, $other)->tool(ListTemplates::class, ['workspace' => 'their-client'])->assertOk()->assertSee('Foreign');

        $this->assertSame(['Secret', 'Foreign'], [$secret->fresh()->name, $foreign->fresh()->name]);
        $this->assertSame(2, Template::count());
        $this->assertSame(0, Block::count());
    }

    public function test_an_agent_uploads_an_image_and_the_render_uses_the_banded_copy(): void
    {
        Storage::fake('local');
        $user = $this->memberOfWorkspace();
        $api = $user->createToken('agent', McpContext::abilitiesFor($this->agency))->plainTextToken;
        $im = imagecreatetruecolor(300, 100);
        ob_start();
        imagepng($im);
        $file = fn () => UploadedFile::fake()->createWithContent('Hero.png', ob_get_contents());

        $this->postJson('/mcp/workspaces/aurora-coffee/images', ['file' => $file()])->assertUnauthorized();
        $this->withToken($user->issueSessionToken())->postJson('/mcp/workspaces/aurora-coffee/images', ['file' => $file()])->assertForbidden();
        $this->forgetAuth();
        $this->withToken($api)->postJson('/mcp/workspaces/nope/images', ['file' => $file()])->assertJsonValidationErrors('workspace');
        $this->workspaceIn($this->agency, ['name' => 'Lumen Bank']);
        $this->withToken($api)->postJson('/mcp/workspaces/lumen-bank/images', ['file' => $file()])->assertJsonValidationErrors('workspace');

        $uploaded = $this->withToken($api)->postJson('/mcp/workspaces/aurora-coffee/images', ['file' => $file()])
            ->assertCreated()->assertJsonPath('reference', 'asset:hero.png');
        ob_end_clean();
        $publicUrl = $uploaded->json('public_url');

        $agent = $this->agent($user);
        $agent->tool(ListImages::class, ['workspace' => 'aurora-coffee'])->assertOk()
            ->assertStructuredContentPath('images.0.reference', 'asset:hero.png')
            ->assertSee('/mcp/workspaces/aurora-coffee/images');

        $mjml = '<mjml><mj-body><mj-section><mj-column><mj-image src="asset:hero.png" /><mj-image src="asset:nope.png" /></mj-column></mj-section></mj-body></mjml>';
        $agent->tool(RenderMjml::class, ['workspace' => 'aurora-coffee', 'mjml' => $mjml, 'include_html' => true])->assertOk()
            ->assertStructuredContentPath('warnings.0.message', 'Image "nope.png" is not among this client\'s images.')
            ->assertSee($publicUrl)
            ->assertDontSee('/clean');
    }

    private function memberOfWorkspace(): User
    {
        $member = $this->memberOf($this->agency);
        $this->aurora->users()->attach($member);

        return $member;
    }
}

<?php

namespace Tests\Feature\Billing;

use App\Enums\AgencyRole;
use App\Mcp\McpContext;
use App\Mcp\Servers\MossoServer;
use App\Mcp\Tools\GetTemplate;
use App\Mcp\Tools\SaveTemplate;
use App\Models\Agency;
use App\Models\Invite;
use App\Models\Template;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\CreatesUsers;
use Tests\Concerns\FakesBilling;
use Tests\TestCase;

/** What a plan stops: everything but reading and deleting once lapsed, and going over its limits. */
class ReadOnlyAndLimitsTest extends TestCase
{
    use CreatesUsers, FakesBilling, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeBilling();
    }

    public function test_a_lapsed_agency_can_be_read_exported_and_deleted_from_but_not_changed(): void
    {
        $agency = Agency::factory()->lapsed()->create();
        $workspace = $this->workspaceIn($agency);
        $template = Template::factory()->for($workspace)->create();
        Sanctum::actingAs($this->ownerOf($agency));
        $base = "/api/agencies/{$agency->slug}";

        $this->getJson($base)->assertOk()->assertJsonPath('billing.status', 'lapsed')->assertJsonPath('billing.can_write', false);
        $this->getJson("$base/workspaces/{$workspace->slug}/templates/{$template->id}")->assertOk();

        $this->patchJson($base, ['name' => 'Renamed'])->assertStatus(402)->assertJsonPath('code', 'read_only');
        $this->postJson("$base/workspaces", ['name' => 'New'])->assertStatus(402)->assertJsonPath('code', 'read_only');
        $this->patchJson("$base/workspaces/{$workspace->slug}/templates/{$template->id}", ['mjml' => '<mj-text>x</mj-text>'])
            ->assertStatus(402)->assertJsonPath('code', 'read_only');
        $this->postJson("$base/invites", ['role' => 'member'])->assertStatus(402);

        $this->deleteJson("$base/workspaces/{$workspace->slug}/templates/{$template->id}")->assertSuccessful();
        $this->assertModelMissing($template);
    }

    public function test_the_read_only_answer_is_only_for_members(): void
    {
        $agency = Agency::factory()->lapsed()->create();
        Sanctum::actingAs($this->ownerOf($this->agency()));

        $this->patchJson("/api/agencies/{$agency->slug}", ['name' => 'Renamed'])->assertNotFound();
        $this->postJson("/api/agencies/{$agency->slug}/workspaces", ['name' => 'New'])->assertNotFound();
    }

    public function test_the_trial_ending_makes_the_agency_read_only_and_subscribing_reopens_it(): void
    {
        $agency = $this->agency();
        Sanctum::actingAs($this->ownerOf($agency));
        $url = "/api/agencies/{$agency->slug}/workspaces";

        $this->postJson($url, ['name' => 'One'])->assertCreated();

        $this->travelTo(now()->addDays(15));
        $this->postJson($url, ['name' => 'Two'])->assertStatus(402)->assertJsonPath('code', 'read_only');

        $this->subscribe($agency, 'solo');
        $this->postJson($url, ['name' => 'Two'])->assertCreated();
    }

    public function test_workspaces_stop_at_the_plans_limit(): void
    {
        $agency = $this->agency();
        $this->subscribe($agency, 'solo');
        Sanctum::actingAs($this->ownerOf($agency));
        foreach (range(1, 3) as $i) {
            $this->workspaceIn($agency);
        }

        $this->postJson("/api/agencies/{$agency->slug}/workspaces", ['name' => 'Fourth'])
            ->assertStatus(402)
            ->assertJsonPath('code', 'limit_reached')
            ->assertJsonPath('message', 'The Solo plan allows 3 workspaces. An owner can change the plan under Billing.');
        $this->assertSame(3, $agency->workspaces()->count());
    }

    public function test_solo_is_one_person_so_it_cannot_invite_and_an_old_invite_cannot_be_used(): void
    {
        $agency = $this->agency();
        $owner = $this->ownerOf($agency);
        $invite = Invite::factory()->for($agency)->create(['role' => AgencyRole::Member]);
        $this->subscribe($agency, 'solo');

        Sanctum::actingAs($owner);
        $this->postJson("/api/agencies/{$agency->slug}/invites", ['role' => 'member'])
            ->assertStatus(402)->assertJsonPath('code', 'limit_reached')
            ->assertJsonPath('message', 'The Solo plan allows 1 person. An owner can change the plan under Billing.');

        Sanctum::actingAs(User::factory()->create());
        $this->postJson("/api/invites/{$invite->token}/accept")->assertStatus(402)->assertJsonPath('code', 'limit_reached');
        $this->assertSame(1, $agency->memberships()->count());
        $this->assertTrue($invite->fresh()->isValid());
    }

    public function test_a_paid_price_we_do_not_recognise_is_never_locked_out(): void
    {
        $agency = Agency::factory()->lapsed()->create();
        $this->subscribe($agency, 'retired');
        Sanctum::actingAs($this->ownerOf($agency));

        $this->postJson("/api/agencies/{$agency->slug}/workspaces", ['name' => 'One'])->assertCreated();
        $this->getJson("/api/agencies/{$agency->slug}/billing")->assertOk()
            ->assertJson(['status' => 'active', 'plan' => null, 'can_write' => true, 'usage' => ['workspaces' => ['limit' => null]]]);
    }

    public function test_plans_with_unlimited_people_invite_freely(): void
    {
        $agency = $this->agency();
        $this->subscribe($agency, 'studio');
        Sanctum::actingAs($this->ownerOf($agency));

        $this->postJson("/api/agencies/{$agency->slug}/invites", ['role' => 'member'])->assertCreated();
    }

    public function test_an_agent_reads_a_lapsed_agency_but_cannot_save(): void
    {
        $agency = Agency::factory()->lapsed()->create();
        $workspace = $this->workspaceIn($agency);
        $template = Template::factory()->for($workspace)->create();
        $user = $this->ownerOf($agency);
        $agent = fn () => MossoServer::actingAs($user->withAccessToken($user->createToken('agent', McpContext::abilitiesFor($agency))->accessToken));

        $agent()->tool(GetTemplate::class, ['workspace' => $workspace->slug, 'id' => $template->id])->assertOk();
        $agent()->tool(SaveTemplate::class, ['workspace' => $workspace->slug, 'name' => 'New', 'mjml' => '<mj-text>Hi</mj-text>'])
            ->assertHasErrors(['read-only']);
        $this->assertSame(1, $workspace->templates()->count());
    }
}

<?php

namespace Tests\Feature\Workspaces;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** Who sees which workspace: the tenancy boundary and the per-workspace assignment. */
class WorkspaceVisibilityTest extends TestCase
{
    use CreatesUsers, RefreshDatabase;

    public function test_owners_and_admins_list_every_workspace_and_a_member_only_their_own(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);
        $lumen = $this->workspaceIn($agency, ['name' => 'Lumen Bank']);
        $aurora = $this->workspaceIn($agency, ['name' => 'Aurora Coffee']);
        $this->workspaceIn($this->agency(), ['name' => 'Another agency']);
        $member = $this->memberOf($agency);
        $aurora->users()->attach($member);

        foreach ([$this->ownerOf($agency), $this->adminOf($agency)] as $manager) {
            Sanctum::actingAs($manager);
            $this->getJson('/api/agencies/northwind-studio/workspaces')
                ->assertOk()
                ->assertJsonPath('*.name', ['Aurora Coffee', 'Lumen Bank'])
                ->assertJsonPath('0.member_ids', [$member->id]);
        }

        Sanctum::actingAs($member);
        $this->getJson('/api/agencies/northwind-studio/workspaces')->assertOk()->assertJsonPath('*.name', ['Aurora Coffee']);
        $this->getJson('/api/agencies/northwind-studio/workspaces/aurora-coffee')->assertOk();
        // Not assigned: it does not exist for them.
        $this->getJson("/api/agencies/northwind-studio/workspaces/{$lumen->slug}")->assertNotFound();
    }

    public function test_a_workspace_cannot_be_reached_through_another_agency(): void
    {
        $mine = $this->agency(['name' => 'Mine']);
        $theirs = $this->agency(['name' => 'Theirs']);
        $workspace = $this->workspaceIn($theirs, ['name' => 'Secret Client']);
        Sanctum::actingAs($this->ownerOf($mine));

        // Their agency: I am not a member.
        $this->getJson('/api/agencies/theirs/workspaces')->assertNotFound();
        $this->getJson('/api/agencies/theirs/workspaces/secret-client')->assertNotFound();
        // My agency + their workspace's slug: scoped binding finds nothing.
        $this->getJson('/api/agencies/mine/workspaces/secret-client')->assertNotFound();
        $this->patchJson('/api/agencies/mine/workspaces/secret-client', ['name' => 'Taken'])->assertNotFound();
        $this->deleteJson('/api/agencies/mine/workspaces/secret-client')->assertNotFound();
        $this->putJson('/api/agencies/mine/workspaces/secret-client/members', ['user_ids' => []])->assertNotFound();

        $this->assertSame('Secret Client', $workspace->fresh()->name);
    }

    public function test_workspace_routes_need_a_token(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);
        $this->workspaceIn($agency, ['name' => 'Aurora Coffee']);

        $this->getJson('/api/agencies/northwind-studio/workspaces')->assertUnauthorized();
        $this->getJson('/api/agencies/northwind-studio/workspaces/aurora-coffee')->assertUnauthorized();
        $this->postJson('/api/agencies/northwind-studio/workspaces', ['name' => 'X'])->assertUnauthorized();
    }
}

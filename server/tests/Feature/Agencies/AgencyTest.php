<?php

namespace Tests\Feature\Agencies;

use App\Enums\AgencyRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** GET /agencies, GET|PATCH /agencies/{agency}, GET /agencies/{agency}/activity. */
class AgencyTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const KEYS = ['id', 'name', 'slug', 'role', 'members_count', 'workspaces_count', 'billing', 'created_at'];

    public function test_the_list_is_my_agencies_with_my_role_in_each(): void
    {
        $zeta = $this->agency(['name' => 'Zeta']);
        $alpha = $this->agency(['name' => 'Alpha']);
        $this->agency(['name' => 'Not mine']);
        $user = $this->ownerOf($zeta);
        $alpha->addMember($user, AgencyRole::Member);
        $this->adminOf($alpha);
        $this->workspaceIn($alpha);
        Sanctum::actingAs($user);

        $response = $this->getJson('/api/agencies')
            ->assertOk()
            ->assertJsonPath('*.slug', ['alpha', 'zeta'])
            ->assertJsonPath('*.role', ['member', 'owner'])
            ->assertJsonPath('0.members_count', 2)
            ->assertJsonPath('0.workspaces_count', 1);

        $this->assertExactKeys(self::KEYS, $response, '0');
    }

    public function test_agency_routes_need_a_token(): void
    {
        $agency = $this->agency();

        $this->getJson('/api/agencies')->assertUnauthorized();
        $this->getJson("/api/agencies/{$agency->slug}")->assertUnauthorized();
    }

    public function test_a_member_sees_the_agency_and_an_outsider_gets_a_404(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);
        $member = $this->memberOf($agency);
        $outsider = $this->ownerOf($this->agency());
        $staff = $this->staffUser();

        Sanctum::actingAs($member);
        $response = $this->getJson('/api/agencies/northwind-studio')
            ->assertOk()
            ->assertJsonPath('role', 'member')
            ->assertJsonPath('members_count', 1);
        $this->assertExactKeys(self::KEYS, $response);

        // Not a member: the agency does not exist for you. Being staff changes nothing.
        foreach ([$outsider, $staff] as $user) {
            Sanctum::actingAs($user);
            $this->getJson('/api/agencies/northwind-studio')->assertNotFound();
            $this->patchJson('/api/agencies/northwind-studio', ['name' => 'Taken over'])->assertNotFound();
            $this->getJson('/api/agencies/northwind-studio/members')->assertNotFound();
            $this->getJson('/api/agencies/northwind-studio/workspaces')->assertNotFound();
            $this->getJson('/api/agencies/northwind-studio/invites')->assertNotFound();
            $this->getJson('/api/agencies/northwind-studio/activity')->assertNotFound();
        }

        $this->assertSame('Northwind Studio', $agency->fresh()->name);
    }

    public function test_owners_and_admins_rename_the_agency_and_the_slug_stays(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);

        foreach ([$this->ownerOf($agency), $this->adminOf($agency)] as $i => $user) {
            Sanctum::actingAs($user);
            $this->patchJson('/api/agencies/northwind-studio', ['name' => "Northwind {$i}"])
                ->assertOk()
                ->assertJsonPath('name', "Northwind {$i}")
                ->assertJsonPath('slug', 'northwind-studio');
        }
    }

    public function test_a_member_cannot_rename_the_agency(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);
        Sanctum::actingAs($this->memberOf($agency));

        $this->patchJson('/api/agencies/northwind-studio', ['name' => 'Mine now'])->assertForbidden();

        $this->assertSame('Northwind Studio', $agency->fresh()->name);
    }

    public function test_rename_validates_the_name(): void
    {
        $agency = $this->agency();
        Sanctum::actingAs($this->ownerOf($agency));

        $this->patchJson("/api/agencies/{$agency->slug}", ['name' => ''])->assertUnprocessable()->assertJsonValidationErrors('name');
        $this->patchJson("/api/agencies/{$agency->slug}", ['name' => str_repeat('a', 121)])->assertUnprocessable()->assertJsonValidationErrors('name');
    }

    public function test_activity_lists_agency_and_workspace_changes_for_managers_only(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);
        $owner = $this->ownerOf($agency);
        $member = $this->memberOf($agency);
        $other = $this->agency();
        $this->workspaceIn($other, ['name' => 'Someone else']);

        Sanctum::actingAs($owner);
        $this->patchJson('/api/agencies/northwind-studio', ['name' => 'Northwind'])->assertOk();
        $this->postJson('/api/agencies/northwind-studio/workspaces', ['name' => 'Aurora Coffee'])->assertCreated();

        $response = $this->getJson('/api/agencies/northwind-studio/activity')->assertOk();
        $this->assertExactKeys(['id', 'event', 'description', 'causer', 'subject', 'changes', 'properties', 'created_at'], $response, '0');
        // Newest first: the workspace, the rename, then the agency's own creation. Nothing of the other agency.
        $response->assertJsonPath('*.event', ['created', 'updated', 'created'])
            ->assertJsonPath('0.changes.attributes.name', 'Aurora Coffee')
            ->assertJsonPath('1.changes.old.name', 'Northwind Studio')
            ->assertJsonPath('0.subject.type', 'workspace')
            ->assertJsonPath('1.subject', ['type' => 'agency', 'id' => $agency->id])
            ->assertJsonPath('1.causer.id', $owner->id);

        // A deleted workspace keeps its history, the delete included.
        $this->deleteJson('/api/agencies/northwind-studio/workspaces/aurora-coffee')->assertNoContent();
        $this->getJson('/api/agencies/northwind-studio/activity')
            ->assertOk()
            ->assertJsonPath('*.event', ['deleted', 'created', 'updated', 'created'])
            ->assertJsonPath('0.changes.old.name', 'Aurora Coffee');

        Sanctum::actingAs($member);
        $this->getJson('/api/agencies/northwind-studio/activity')->assertForbidden();
    }
}

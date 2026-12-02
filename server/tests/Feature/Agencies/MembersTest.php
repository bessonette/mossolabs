<?php

namespace Tests\Feature\Agencies;

use App\Enums\AgencyRole;
use App\Http\Controllers\Api\AgencyMemberController;
use App\Models\Agency;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** GET /agencies/{agency}/members, PATCH|DELETE /agencies/{agency}/members/{user}. */
class MembersTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private Agency $agency;

    protected function setUp(): void
    {
        parent::setUp();
        $this->agency = $this->agency(['name' => 'Northwind Studio']);
    }

    private function url(?int $userId = null): string
    {
        return '/api/agencies/northwind-studio/members'.($userId ? "/{$userId}" : '');
    }

    public function test_any_member_lists_members_owners_first_then_by_name(): void
    {
        $member = $this->memberOf($this->agency, attributes: ['name' => 'Bea']);
        $this->memberOf($this->agency, attributes: ['name' => 'abe']);
        $this->adminOf($this->agency, ['name' => 'Zed']);
        $owner = $this->ownerOf($this->agency, ['name' => 'Olu', 'email' => 'olu@example.test']);
        $this->ownerOf($this->agency()); // another agency's owner is not listed
        Sanctum::actingAs($member);

        $response = $this->getJson($this->url())
            ->assertOk()
            ->assertJsonPath('*.name', ['Olu', 'Zed', 'abe', 'Bea'])
            ->assertJsonPath('*.role', ['owner', 'admin', 'member', 'member'])
            ->assertJsonPath('0.id', $owner->id)
            ->assertJsonPath('0.email', 'olu@example.test');

        $this->assertExactKeys(['id', 'name', 'email', 'role', 'joined_at'], $response, '0');
    }

    public function test_an_admin_changes_a_members_role_and_it_is_logged(): void
    {
        $admin = $this->adminOf($this->agency);
        $member = $this->memberOf($this->agency);
        Sanctum::actingAs($admin);

        $this->patchJson($this->url($member->id), ['role' => 'admin'])
            ->assertOk()
            ->assertJsonPath('id', $member->id)
            ->assertJsonPath('role', 'admin');

        $this->assertSame(AgencyRole::Admin, $this->agency->roleOf($member));
        $entry = Activity::query()->forSubject($this->agency)->where('event', 'member_role_changed')->sole();
        $this->assertSame($admin->id, $entry->causer_id);
        $this->assertSame(['old' => 'member', 'role' => 'admin'], $entry->properties->only(['old', 'role'])->all());
    }

    public function test_setting_the_same_role_changes_and_logs_nothing(): void
    {
        $member = $this->memberOf($this->agency);
        Sanctum::actingAs($this->ownerOf($this->agency));

        $this->patchJson($this->url($member->id), ['role' => 'member'])->assertOk()->assertJsonPath('role', 'member');

        $this->assertSame(0, Activity::query()->where('event', 'member_role_changed')->count());
    }

    public function test_a_member_cannot_change_roles(): void
    {
        $member = $this->memberOf($this->agency);
        $other = $this->memberOf($this->agency);
        Sanctum::actingAs($member);

        $this->patchJson($this->url($other->id), ['role' => 'admin'])->assertForbidden();
        $this->patchJson($this->url($member->id), ['role' => 'owner'])->assertForbidden();

        $this->assertSame(AgencyRole::Member, $this->agency->roleOf($member));
    }

    public function test_only_an_owner_can_make_or_unmake_an_owner(): void
    {
        $owner = $this->ownerOf($this->agency);
        $second = $this->ownerOf($this->agency);
        $admin = $this->adminOf($this->agency);
        $member = $this->memberOf($this->agency);

        Sanctum::actingAs($admin);
        $this->patchJson($this->url($member->id), ['role' => 'owner'])
            ->assertForbidden()
            ->assertJsonPath('message', AgencyMemberController::OWNER_ONLY_MESSAGE);
        $this->patchJson($this->url($second->id), ['role' => 'member'])->assertForbidden();
        $this->deleteJson($this->url($second->id))->assertForbidden();

        Sanctum::actingAs($owner);
        $this->patchJson($this->url($member->id), ['role' => 'owner'])->assertOk()->assertJsonPath('role', 'owner');
        $this->patchJson($this->url($second->id), ['role' => 'admin'])->assertOk()->assertJsonPath('role', 'admin');
    }

    public function test_the_last_owner_cannot_be_demoted_or_removed_or_leave(): void
    {
        $owner = $this->ownerOf($this->agency);
        $this->adminOf($this->agency);
        Sanctum::actingAs($owner);

        $this->patchJson($this->url($owner->id), ['role' => 'admin'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['role' => AgencyMemberController::LAST_OWNER_MESSAGE]);
        $this->deleteJson($this->url($owner->id))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['role' => AgencyMemberController::LAST_OWNER_MESSAGE]);

        $this->assertSame(AgencyRole::Owner, $this->agency->roleOf($owner));
    }

    public function test_an_admin_removes_a_member_who_loses_the_agency_and_its_workspaces(): void
    {
        $admin = $this->adminOf($this->agency);
        $member = $this->memberOf($this->agency);
        $workspace = $this->workspaceIn($this->agency);
        $workspace->users()->attach($member);
        // Their place in another agency is untouched.
        $elsewhere = $this->agency();
        $elsewhere->addMember($member, AgencyRole::Member);
        $theirs = $this->workspaceIn($elsewhere);
        $theirs->users()->attach($member);
        Sanctum::actingAs($admin);

        $this->deleteJson($this->url($member->id))->assertNoContent();

        $this->assertNull($this->agency->roleOf($member));
        $this->assertSame(0, $workspace->users()->count());
        $this->assertSame(AgencyRole::Member, $elsewhere->roleOf($member));
        $this->assertSame(1, $theirs->users()->count());
        $this->assertNotNull($member->fresh());
        $this->assertSame(1, Activity::query()->forSubject($this->agency)->where('event', 'member_removed')->count());

        Sanctum::actingAs($member);
        $this->getJson('/api/agencies/northwind-studio')->assertNotFound();
    }

    public function test_a_member_can_leave_but_not_remove_others(): void
    {
        $this->ownerOf($this->agency);
        $member = $this->memberOf($this->agency);
        $other = $this->memberOf($this->agency);
        Sanctum::actingAs($member);

        $this->deleteJson($this->url($other->id))->assertForbidden();
        $this->deleteJson($this->url($member->id))->assertNoContent();

        $this->assertNull($this->agency->roleOf($member));
        $this->assertSame(1, Activity::query()->forSubject($this->agency)->where('event', 'member_left')->count());
    }

    public function test_someone_who_is_not_a_member_of_this_agency_is_a_404(): void
    {
        $stranger = $this->ownerOf($this->agency());
        Sanctum::actingAs($this->ownerOf($this->agency));

        $this->patchJson($this->url($stranger->id), ['role' => 'admin'])->assertNotFound();
        $this->deleteJson($this->url($stranger->id))->assertNotFound();

        $this->assertNull($this->agency->roleOf($stranger));
    }

    public function test_role_is_validated(): void
    {
        $member = $this->memberOf($this->agency);
        Sanctum::actingAs($this->ownerOf($this->agency));

        $this->patchJson($this->url($member->id), [])->assertUnprocessable()->assertJsonValidationErrors('role');
        $this->patchJson($this->url($member->id), ['role' => 'superuser'])->assertUnprocessable()->assertJsonValidationErrors('role');
    }
}

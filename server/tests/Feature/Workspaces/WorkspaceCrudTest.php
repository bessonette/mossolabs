<?php

namespace Tests\Feature\Workspaces;

use App\Models\Agency;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** /agencies/{agency}/workspaces: create, show, rename, delete, assign members. */
class WorkspaceCrudTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    private const URL = '/api/agencies/northwind-studio/workspaces';

    private const KEYS = ['id', 'name', 'slug', 'member_ids', 'image_base_url', 'embed_key', 'embed_domains', 'turnstile_site_key', 'preview_data', 'created_at', 'updated_at'];

    private Agency $agency;

    protected function setUp(): void
    {
        parent::setUp();
        $this->agency = $this->agency(['name' => 'Northwind Studio']);
    }

    public function test_owners_and_admins_create_workspaces_with_a_slug_unique_in_the_agency(): void
    {
        // The same name in another agency does not affect this agency's slugs.
        $this->workspaceIn($this->agency(), ['name' => 'Aurora Coffee']);

        Sanctum::actingAs($this->ownerOf($this->agency));
        $response = $this->postJson(self::URL, ['name' => 'Aurora Coffee'])
            ->assertCreated()
            ->assertJsonPath('name', 'Aurora Coffee')
            ->assertJsonPath('slug', 'aurora-coffee')
            ->assertJsonPath('member_ids', []);
        $this->assertExactKeys(self::KEYS, $response);

        Sanctum::actingAs($this->adminOf($this->agency));
        $this->postJson(self::URL, ['name' => 'Aurora Coffee'])->assertCreated()->assertJsonPath('slug', 'aurora-coffee-2');

        $this->assertSame(2, $this->agency->workspaces()->count());
    }

    public function test_create_validates_the_name(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));

        $this->postJson(self::URL, [])->assertUnprocessable()->assertJsonValidationErrors('name');
        $this->postJson(self::URL, ['name' => str_repeat('a', 121)])->assertUnprocessable()->assertJsonValidationErrors('name');
    }

    public function test_show_rename_and_delete(): void
    {
        $workspace = $this->workspaceIn($this->agency, ['name' => 'Aurora Coffee']);
        Sanctum::actingAs($this->adminOf($this->agency));

        $this->assertExactKeys(self::KEYS, $this->getJson(self::URL.'/aurora-coffee')->assertOk()->assertJsonPath('id', $workspace->id));

        $this->patchJson(self::URL.'/aurora-coffee', ['name' => 'Aurora Roasters'])
            ->assertOk()
            ->assertJsonPath('name', 'Aurora Roasters')
            ->assertJsonPath('slug', 'aurora-coffee');
        $this->patchJson(self::URL.'/aurora-coffee', ['name' => ''])->assertUnprocessable()->assertJsonValidationErrors('name');

        $this->deleteJson(self::URL.'/aurora-coffee')->assertNoContent();
        $this->assertNull($workspace->fresh());
        $this->getJson(self::URL.'/aurora-coffee')->assertNotFound();
    }

    public function test_a_member_cannot_create_rename_delete_or_assign(): void
    {
        $workspace = $this->workspaceIn($this->agency, ['name' => 'Aurora Coffee']);
        $member = $this->memberOf($this->agency);
        $workspace->users()->attach($member); // assigned, so the workspace exists for them
        Sanctum::actingAs($member);

        $this->postJson(self::URL, ['name' => 'Mine'])->assertForbidden();
        $this->patchJson(self::URL.'/aurora-coffee', ['name' => 'Mine'])->assertForbidden();
        $this->deleteJson(self::URL.'/aurora-coffee')->assertForbidden();
        $this->putJson(self::URL.'/aurora-coffee/members', ['user_ids' => []])->assertForbidden();

        $this->assertSame('Aurora Coffee', $workspace->fresh()->name);
        $this->assertSame(1, $workspace->users()->count());
        $this->assertSame(1, Workspace::count());
    }

    public function test_assigning_members_replaces_the_list_and_is_logged(): void
    {
        $workspace = $this->workspaceIn($this->agency, ['name' => 'Aurora Coffee']);
        $a = $this->memberOf($this->agency);
        $b = $this->memberOf($this->agency);
        $workspace->users()->attach($a);
        Sanctum::actingAs($this->adminOf($this->agency));

        $this->putJson(self::URL.'/aurora-coffee/members', ['user_ids' => [$b->id]])
            ->assertOk()
            ->assertJsonPath('member_ids', [$b->id]);

        $entry = Activity::query()->forSubject($workspace)->where('event', 'workspace_members_changed')->sole();
        $this->assertSame(['added' => [$b->id], 'removed' => [$a->id]], $entry->properties->only(['added', 'removed'])->all());

        // Same list again: nothing to log.
        $this->putJson(self::URL.'/aurora-coffee/members', ['user_ids' => [$b->id]])->assertOk();
        $this->assertSame(1, Activity::query()->where('event', 'workspace_members_changed')->count());
    }

    public function test_only_members_of_this_agency_can_be_assigned(): void
    {
        $workspace = $this->workspaceIn($this->agency, ['name' => 'Aurora Coffee']);
        $outsider = $this->ownerOf($this->agency());
        Sanctum::actingAs($this->ownerOf($this->agency));

        $this->putJson(self::URL.'/aurora-coffee/members', ['user_ids' => [$outsider->id]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('user_ids.0');
        $this->putJson(self::URL.'/aurora-coffee/members', [])->assertUnprocessable()->assertJsonValidationErrors('user_ids');

        $this->assertSame(0, $workspace->users()->count());
    }
}

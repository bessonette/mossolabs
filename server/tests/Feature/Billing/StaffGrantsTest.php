<?php

namespace Tests\Feature\Billing;

use App\Models\Agency;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\Concerns\FakesBilling;
use Tests\TestCase;

class StaffGrantsTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, FakesBilling, RefreshDatabase;

    private const KEYS = ['id', 'plan', 'limits', 'note', 'active', 'ends_at', 'revoked_at', 'granted_by', 'created_at'];

    private Agency $agency;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeBilling();
        $this->agency = Agency::factory()->lapsed()->create();
    }

    private function url(string $path = ''): string
    {
        return "/api/staff/agencies/{$this->agency->slug}/grants$path";
    }

    public function test_staff_comp_a_lapsed_agency_onto_a_plan(): void
    {
        $staff = $this->staffUser();
        Sanctum::actingAs($staff);

        $response = $this->postJson($this->url(), ['plan' => 'scale', 'note' => 'Launch partner'])->assertCreated();

        $this->assertExactKeys(self::KEYS, $response);
        $response->assertJson(['plan' => 'scale', 'limits' => null, 'note' => 'Launch partner', 'active' => true, 'ends_at' => null, 'granted_by' => ['id' => $staff->id]]);

        $entitlements = $this->agency->fresh()->entitlements();
        $this->assertSame('comped', $entitlements->status->value);
        $this->assertTrue($entitlements->canWrite());
        $this->assertNull($entitlements->limit('workspaces'));
        $this->assertSame('grant_created', Activity::query()->latest('id')->first()->event);

        $this->getJson('/api/staff/agencies')->assertOk()->assertJsonPath('0.billing.status', 'comped')->assertJsonPath('0.billing.plan', 'scale');
    }

    public function test_a_grant_can_raise_limits_on_top_of_a_subscription(): void
    {
        Sanctum::actingAs($this->staffUser());
        $this->subscribe($this->agency, 'studio');

        $this->postJson($this->url(), ['limits' => ['workspaces' => 14], 'note' => 'Four extra until renewal'])
            ->assertCreated()->assertJsonPath('plan', null)->assertJsonPath('limits', ['workspaces' => 14]);

        $entitlements = $this->agency->fresh()->entitlements();
        $this->assertSame(['active', 'studio', 14], [$entitlements->status->value, $entitlements->plan, $entitlements->limit('workspaces')]);
        $this->assertNull($entitlements->limit('members'));

        // Sign-ups a month too (a custom deal for a client with a big list).
        $this->postJson($this->url(), ['limits' => ['submissions' => 50_000], 'note' => 'Big list'])->assertCreated()->assertJsonPath('limits', ['submissions' => 50_000]);
        $this->assertSame(50_000, $this->agency->fresh()->entitlements()->limit('submissions'));
    }

    public function test_a_grant_ends_by_itself(): void
    {
        Sanctum::actingAs($this->staffUser());
        $this->postJson($this->url(), ['plan' => 'studio', 'note' => 'Two more weeks to decide', 'ends_at' => now()->addWeeks(2)->toJSON()])->assertCreated();

        $this->assertTrue($this->agency->fresh()->entitlements()->canWrite());
        $this->travelTo(now()->addWeeks(3));
        $this->assertSame('lapsed', $this->agency->fresh()->entitlements()->status->value);
        $this->getJson($this->url())->assertOk()->assertJsonPath('0.active', false);
    }

    public function test_a_new_grant_replaces_the_current_one_and_the_list_keeps_both(): void
    {
        Sanctum::actingAs($this->staffUser());
        $first = $this->postJson($this->url(), ['plan' => 'studio', 'note' => 'First'])->json('id');
        $second = $this->postJson($this->url(), ['plan' => 'agency', 'note' => 'Second'])->json('id');

        $response = $this->getJson($this->url())->assertOk()->assertJsonCount(2);
        $this->assertExactKeys(self::KEYS, $response, '0');
        $this->assertSame([[$second, true], [$first, false]], array_map(fn ($g) => [$g['id'], $g['active']], $response->json()));
        $this->assertSame('agency', $this->agency->fresh()->entitlements()->plan);
    }

    public function test_revoking_a_grant_drops_the_agency_back(): void
    {
        Sanctum::actingAs($this->staffUser());
        $id = $this->postJson($this->url(), ['plan' => 'studio', 'note' => 'Comp'])->json('id');

        $this->deleteJson($this->url("/$id"))->assertOk()->assertJsonPath('active', false);

        $this->assertSame('lapsed', $this->agency->fresh()->entitlements()->status->value);
        $this->assertSame('grant_revoked', Activity::query()->latest('id')->first()->event);

        // Again changes and logs nothing.
        $this->deleteJson($this->url("/$id"))->assertOk();
        $this->assertSame(1, Activity::query()->where('event', 'grant_revoked')->count());
    }

    public function test_a_grant_is_reached_through_its_own_agency(): void
    {
        Sanctum::actingAs($this->staffUser());
        $id = $this->postJson($this->url(), ['plan' => 'studio', 'note' => 'Comp'])->json('id');
        $other = $this->agency();

        $this->deleteJson("/api/staff/agencies/{$other->slug}/grants/$id")->assertNotFound();
        $this->assertTrue($this->agency->fresh()->entitlements()->canWrite());
    }

    public function test_a_grant_validates(): void
    {
        Sanctum::actingAs($this->staffUser());

        $this->postJson($this->url(), [])->assertJsonValidationErrors(['plan', 'limits', 'note']);
        $this->postJson($this->url(), ['plan' => 'gold', 'note' => 'x'])->assertJsonValidationErrors('plan');
        $this->postJson($this->url(), ['limits' => ['workspaces' => 0], 'note' => 'x'])->assertJsonValidationErrors('limits.workspaces');
        $this->postJson($this->url(), ['limits' => ['seats' => 3], 'note' => 'x'])->assertJsonValidationErrors('limits');
        $this->postJson($this->url(), ['plan' => 'studio', 'note' => 'x', 'ends_at' => now()->subDay()->toJSON()])->assertJsonValidationErrors('ends_at');
    }

    public function test_grants_are_for_staff_only(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));

        $this->getJson($this->url())->assertForbidden();
        $this->postJson($this->url(), ['plan' => 'scale', 'note' => 'Me'])->assertForbidden();
        $this->assertSame('lapsed', $this->agency->fresh()->entitlements()->status->value);
    }
}

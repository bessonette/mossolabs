<?php

namespace Tests\Feature\Billing;

use App\Billing\Usage;
use App\Billing\UsageBiller;
use App\Enums\PopupStatus;
use App\Enums\UsageInvoiceStatus;
use App\Models\Agency;
use App\Models\Popup;
use App\Models\PopupStat;
use App\Models\UsageInvoice;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\Sanctum;
use RuntimeException;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\CreatesUsers;
use Tests\Concerns\FakesBilling;
use Tests\TestCase;

/** The views meter: deduped counting, the month on the billing page, billing:usage, staff review. */
class UsageTest extends TestCase
{
    use CreatesUsers, FakesBilling, RefreshDatabase;

    private Agency $agency;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeBilling();
        // Studio includes 50,000 views a month (config/billing.php), $2 per started 1,000 over.
        config(['billing.plans.studio.limits.views' => 50_000, 'billing.meters.views.per' => 1000, 'billing.meters.views.price.amount' => 200, 'billing.review_multiple' => 3]);
        $this->travelTo('2026-12-15 12:00:00');
        $this->agency = $this->agency(['name' => 'Northwind Studio']);
    }

    private function livePopup(Workspace $workspace): Popup
    {
        $popup = Popup::factory()->for($workspace)->create();
        $popup->forceFill(['status' => PopupStatus::Live, 'published_html' => '<div></div>', 'published_css' => '', 'version' => 1])->save();

        return $popup;
    }

    private function showTo(Workspace $workspace, Popup $popup, string $ip, int $times = 1): void
    {
        for ($i = 0; $i < $times; $i++) {
            $this->call('POST', "/e/{$workspace->embed_key}/events", [], [], [],
                ['HTTP_ORIGIN' => 'https://shop.example', 'CONTENT_TYPE' => 'text/plain', 'REMOTE_ADDR' => $ip],
                json_encode(['events' => [['p' => $popup->id, 'v' => 1, 't' => 'view']]]))->assertNoContent();
        }
    }

    /** Last month's views, as the meter would hold them. */
    private function usedLastMonth(int $views, ?Agency $agency = null): void
    {
        $this->travelTo('2026-11-20 12:00:00');
        app(Usage::class)->add(($agency ?? $this->agency)->fresh(), Usage::VIEWS, $views);
        $this->travelTo('2026-12-02 03:00:00');
    }

    public function test_a_billed_view_is_one_per_visitor_ip_per_pop_up_per_day(): void
    {
        $this->subscribe($this->agency);
        $workspace = $this->workspaceIn($this->agency, ['embed_domains' => ['shop.example']]);
        [$a, $b] = [$this->livePopup($workspace), $this->livePopup($workspace)];

        $this->showTo($workspace, $a, '203.0.113.7', 5);   // one visitor, five showings
        $this->showTo($workspace, $a, '203.0.113.8');      // another visitor
        $this->showTo($workspace, $b, '203.0.113.7');      // the first one, another pop-up
        $this->assertSame(3, app(Usage::class)->used($this->agency, Usage::VIEWS, '2026-12'));
        // Stats count every showing.
        $this->assertSame(7, (int) PopupStat::sum('views'));

        $this->travel(1)->days();
        $this->showTo($workspace, $a, '203.0.113.7', 2);
        $this->assertSame(4, app(Usage::class)->used($this->agency, Usage::VIEWS, '2026-12'));

        // Nothing about the visitor is stored.
        $this->assertSame(['id', 'agency_id', 'meter', 'day', 'quantity', 'billable', 'included'], array_keys((array) DB::table('agency_usage')->first()));

        // The meter outlives the client it came from.
        $workspace->delete();
        $this->assertSame(4, app(Usage::class)->used($this->agency, Usage::VIEWS, '2026-12'));
    }

    public function test_only_pop_ups_being_served_count(): void
    {
        $this->subscribe($this->agency);
        $workspace = $this->workspaceIn($this->agency, ['embed_domains' => ['shop.example']]);
        $paused = $this->livePopup($workspace);
        $paused->forceFill(['status' => PopupStatus::Paused])->save();
        $ended = $this->livePopup($workspace);
        $ended->forceFill(['published_rules' => [...$ended->published_rules ?? [], 'ends_at' => '2026-12-01T00:00:00Z']])->save();

        $this->showTo($workspace, $paused, '203.0.113.7');
        $this->showTo($workspace, $ended, '203.0.113.7');
        $this->assertSame(0, (int) PopupStat::sum('views'));
        $this->assertSame(0, app(Usage::class)->used($this->agency, Usage::VIEWS, '2026-12'));
    }

    public function test_an_ipv6_visitor_is_their_64(): void
    {
        $this->subscribe($this->agency);
        $workspace = $this->workspaceIn($this->agency, ['embed_domains' => ['shop.example']]);
        $popup = $this->livePopup($workspace);

        $this->showTo($workspace, $popup, '2001:db8:1:2::7');
        $this->showTo($workspace, $popup, '2001:db8:1:2:ffff::99');   // same /64
        $this->showTo($workspace, $popup, '2001:db8:1:3::7');         // another
        $this->showTo($workspace, $popup, '::ffff:203.0.113.7');      // IPv4, written as IPv6
        $this->showTo($workspace, $popup, '::ffff:203.0.113.8');
        $this->assertSame(4, app(Usage::class)->used($this->agency, Usage::VIEWS, '2026-12'));
    }

    public function test_the_owner_sees_the_month_against_the_allowance(): void
    {
        $this->subscribe($this->agency);
        app(Usage::class)->add($this->agency->fresh(), Usage::VIEWS, 62_345);
        Sanctum::actingAs($this->ownerOf($this->agency));

        $this->getJson("/api/agencies/{$this->agency->slug}/billing")->assertOk()
            ->assertJsonPath('metered.0', [
                'meter' => 'views', 'name' => 'Views', 'period' => '2026-12', 'from' => '2026-12-01', 'to' => '2026-12-31',
                'used' => 62_345, 'billable' => 62_345, 'included' => 50_000, 'overage' => 12_345, 'per' => 1000, 'unit_amount' => 200,
                'units' => 13, 'amount' => 2600, 'billed' => true, 'review_at' => 150_000,
            ])
            ->assertJsonPath('usage_invoices', []);
    }

    public function test_last_months_overage_is_invoiced_once(): void
    {
        $this->subscribe($this->agency);
        $this->usedLastMonth(62_345);

        $this->artisan('billing:usage')->expectsOutputToContain('Usage for 2026-11: 1 invoiced')->assertSuccessful();
        $this->artisan('billing:usage')->expectsOutputToContain('1 nothing to bill')->assertSuccessful();

        $this->assertCount(1, $this->usageInvoices);
        [$agencyId, $price, $quantity, $description, $metadata] = $this->usageInvoices[0];
        $this->assertSame([$this->agency->id, 'price_views_overage', 13], [$agencyId, $price, $quantity]);
        $this->assertSame('Views over the allowance, November 2026: 62,345 used, 50,000 included (13 × 1,000)', $description);
        $this->assertSame('2026-11', $metadata['period']);

        $invoice = UsageInvoice::sole();
        $this->assertSame([UsageInvoiceStatus::Invoiced, 'in_test_1', 2600, 'studio', null],
            [$invoice->status, $invoice->stripe_invoice_id, $invoice->amount, $invoice->plan, $invoice->note]);

        Sanctum::actingAs($this->ownerOf($this->agency));
        $this->getJson("/api/agencies/{$this->agency->slug}/billing")->assertOk()
            ->assertJsonPath('usage_invoices.0.period', '2026-11')
            ->assertJsonPath('usage_invoices.0.status', 'invoiced')
            // Staff's side of it (notes, who decided) is not the owner's.
            ->assertJsonPath('usage_invoices.0', fn (array $month) => array_keys($month) === ['id', 'meter', 'period', 'used', 'included', 'overage', 'units', 'amount', 'currency', 'status'])
            // This month starts again from nothing.
            ->assertJsonPath('metered.0.used', 0);
    }

    public function test_within_the_allowance_nothing_is_billed(): void
    {
        $this->subscribe($this->agency);
        $this->usedLastMonth(50_000);

        $this->artisan('billing:usage')->assertSuccessful();
        $this->assertSame([], $this->usageInvoices);
        $this->assertSame(0, UsageInvoice::count());
    }

    public function test_a_grant_raises_the_allowance_and_comped_months_are_not_charged(): void
    {
        $this->subscribe($this->agency);
        $this->agency->grants()->create(['limits' => ['views' => 70_000], 'note' => 'Launch month']);
        $this->usedLastMonth(62_345);
        $this->artisan('billing:usage')->assertSuccessful();
        $this->assertSame(0, UsageInvoice::count());

        $comped = $this->agency(['name' => 'Comped']);
        $comped->grants()->create(['plan' => 'studio', 'note' => 'Partner']);
        $this->usedLastMonth(90_000, $comped);
        $this->artisan('billing:usage')->assertSuccessful();
        // Used on a comped plan, so none of it is billable: there is nothing to bill.
        $this->assertSame(0, UsageInvoice::where('agency_id', $comped->id)->count());
        $this->assertSame([], $this->usageInvoices);

        // Paid days, then comped before the month is billed: the grant's terms win.
        $later = $this->agency(['name' => 'Comped later']);
        $this->subscribe($later);
        $this->usedLastMonth(90_000, $later);
        $later->grants()->create(['plan' => 'studio', 'note' => 'Partner from December']);
        $this->artisan('billing:usage')->assertSuccessful();
        $this->assertSame(UsageInvoiceStatus::Waived, UsageInvoice::where('agency_id', $later->id)->sole()->status);
        $this->assertSame([], $this->usageInvoices);
    }

    public function test_a_month_far_over_the_allowance_waits_for_staff(): void
    {
        $this->subscribe($this->agency);
        $this->usedLastMonth(50_000 + 150_001);

        $this->artisan('billing:usage')->expectsOutputToContain('1 held')->assertSuccessful();
        $invoice = UsageInvoice::sole();
        $this->assertSame(UsageInvoiceStatus::Held, $invoice->status);
        $this->assertSame([], $this->usageInvoices);

        $staff = $this->staffUser();
        Sanctum::actingAs($staff);
        $this->getJson('/api/staff/usage-invoices')->assertOk()
            ->assertJsonPath('0.id', $invoice->id)
            ->assertJsonPath('0.agency.slug', $this->agency->slug)
            ->assertJsonPath('0.units', 151);

        $this->postJson("/api/staff/usage-invoices/{$invoice->id}/release")->assertOk()
            ->assertJsonPath('status', 'invoiced')
            ->assertJsonPath('decided_by.id', $staff->id);
        $this->assertSame(151, $this->usageInvoices[0][2]);
        $this->assertSame(1, Activity::where('event', 'released')->where('subject_id', $this->agency->id)->count());

        // Done is done, also for a request that read the row before it was released.
        $this->postJson("/api/staff/usage-invoices/{$invoice->id}/release")->assertUnprocessable();
        $this->assertThrows(fn () => app(UsageBiller::class)->release($invoice, $staff), ValidationException::class);
        $this->assertCount(1, $this->usageInvoices);
        $this->postJson("/api/staff/usage-invoices/{$invoice->id}/waive", ['note' => 'x'])->assertUnprocessable();
        $this->getJson('/api/staff/usage-invoices')->assertOk()->assertJsonCount(0);
        $this->getJson('/api/staff/usage-invoices?status=invoiced')->assertOk()->assertJsonCount(1);
    }

    public function test_staff_waive_a_held_month_with_a_note(): void
    {
        $this->subscribe($this->agency);
        $this->usedLastMonth(500_000);
        $this->artisan('billing:usage')->assertSuccessful();
        $invoice = UsageInvoice::sole();
        Sanctum::actingAs($this->staffUser());

        $this->postJson("/api/staff/usage-invoices/{$invoice->id}/waive", [])->assertUnprocessable()->assertJsonValidationErrors('note');
        $this->postJson("/api/staff/usage-invoices/{$invoice->id}/waive", ['note' => 'A bot hit their site; not their doing.'])->assertOk()
            ->assertJsonPath('status', 'waived')
            ->assertJsonPath('note', 'A bot hit their site; not their doing.');
        $this->assertSame([], $this->usageInvoices);
    }

    public function test_a_stripe_error_is_left_for_staff_and_never_retried_by_itself(): void
    {
        $this->subscribe($this->agency);
        $this->usedLastMonth(60_000);
        $this->usageInvoiceFails = new RuntimeException('No such price: price_views_overage');

        $this->artisan('billing:usage')->expectsOutputToContain('1 failed')->assertSuccessful();
        $invoice = UsageInvoice::sole();
        $this->assertSame(UsageInvoiceStatus::Failed, $invoice->status);
        $this->assertStringContainsString('No such price', $invoice->note);

        $this->usageInvoiceFails = null;
        $this->artisan('billing:usage')->assertSuccessful();
        $this->assertSame([], $this->usageInvoices);

        Sanctum::actingAs($this->staffUser());
        $this->postJson("/api/staff/usage-invoices/{$invoice->id}/release")->assertOk()->assertJsonPath('status', 'invoiced');
        $this->assertCount(1, $this->usageInvoices);
    }

    public function test_nothing_used_on_the_trial_is_billed(): void
    {
        // On the trial (it ends on the 16th) until the 20th, then on Studio.
        $this->travelTo('2026-12-02 03:00:00');
        $agency = $this->agency(['name' => 'Was on trial']);
        $this->travelTo('2026-12-10 12:00:00');
        app(Usage::class)->add($agency->fresh(), Usage::VIEWS, 60_000);
        $this->travelTo('2026-12-20 12:00:00');
        $this->subscribe($agency);
        app(Usage::class)->add($agency->fresh(), Usage::VIEWS, 52_000);

        $this->assertSame([112_000, 52_000, 2000], array_values(array_intersect_key(
            app(Usage::class)->summary($agency->fresh(), Usage::VIEWS), array_flip(['used', 'billable', 'overage']))));

        $this->travelTo('2027-01-01 03:00:00');
        $this->artisan('billing:usage')->expectsOutputToContain('1 invoiced')->assertSuccessful();
        $this->assertSame(2, $this->usageInvoices[0][2]);
        $this->assertSame([52_000, 2000], [UsageInvoice::sole()->used, UsageInvoice::sole()->overage]);
    }

    public function test_a_plan_change_mid_month_is_measured_against_the_larger_allowance(): void
    {
        $this->subscribe($this->agency);
        $this->travelTo('2026-11-05 12:00:00');
        app(Usage::class)->add($this->agency->fresh(), Usage::VIEWS, 40_000);  // Studio: 50,000
        config(['billing.plans.studio.limits.views' => 20_000]);              // as if on a smaller plan now
        $this->travelTo('2026-11-25 12:00:00');
        app(Usage::class)->add($this->agency->fresh(), Usage::VIEWS, 20_000);

        $this->travelTo('2026-12-02 03:00:00');
        $this->artisan('billing:usage')->assertSuccessful();
        $this->assertSame([60_000, 50_000, 10_000], [UsageInvoice::sole()->used, UsageInvoice::sole()->included, UsageInvoice::sole()->overage]);
    }

    public function test_a_month_of_a_subscription_since_ended_is_not_charged(): void
    {
        $this->subscribe($this->agency);
        $this->usedLastMonth(60_000);
        DB::table('subscriptions')->where('agency_id', $this->agency->id)->update(['stripe_status' => 'canceled', 'ends_at' => now()->subDay()]);

        $this->artisan('billing:usage')->expectsOutputToContain('1 waived')->assertSuccessful();
        $this->assertSame(UsageInvoiceStatus::Waived, UsageInvoice::sole()->status);
        $this->assertSame([], $this->usageInvoices);
    }

    public function test_expired_entries_are_pruned_from_the_database_cache(): void
    {
        DB::table('cache')->insert([
            ['key' => 'views:seen:old', 'value' => '1', 'expiration' => now()->subMinute()->getTimestamp()],
            ['key' => 'views:seen:new', 'value' => '1', 'expiration' => now()->addHour()->getTimestamp()],
        ]);
        config(['cache.default' => 'database']);

        $this->artisan('cache:prune-database')->expectsOutputToContain('Deleted 1')->assertSuccessful();
        $this->assertSame(['views:seen:new'], DB::table('cache')->pluck('key')->all());
    }

    public function test_only_staff_review_overage_and_owners_see_only_their_own(): void
    {
        $this->subscribe($this->agency);
        $this->usedLastMonth(500_000);
        $this->artisan('billing:usage')->assertSuccessful();
        $invoice = UsageInvoice::sole();

        Sanctum::actingAs($this->ownerOf($this->agency));
        $this->getJson('/api/staff/usage-invoices')->assertForbidden();
        $this->postJson("/api/staff/usage-invoices/{$invoice->id}/release")->assertForbidden();
        $this->postJson("/api/staff/usage-invoices/{$invoice->id}/waive", ['note' => 'mine'])->assertForbidden();

        $other = $this->agency(['name' => 'Elsewhere']);
        Sanctum::actingAs($this->ownerOf($other));
        $this->getJson("/api/agencies/{$other->slug}/billing")->assertOk()->assertJsonPath('usage_invoices', []);
        $this->assertSame(UsageInvoiceStatus::Held, $invoice->refresh()->status);
    }

    public function test_the_command_takes_only_a_finished_month(): void
    {
        $this->artisan('billing:usage --period=2026-12')->assertFailed();
        $this->artisan('billing:usage --period=2026-13')->assertFailed();
        $this->artisan('billing:usage --period=2026-10')->expectsOutputToContain('no agency used a meter')->assertSuccessful();
    }
}

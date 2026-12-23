<?php

namespace Tests\Feature\Billing;

use App\Models\Agency;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\Concerns\FakesBilling;
use Tests\TestCase;

class BillingTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, FakesBilling, RefreshDatabase;

    private Agency $agency;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeBilling();
        $this->agency = $this->agency();
    }

    private function url(string $path = ''): string
    {
        return "/api/agencies/{$this->agency->slug}/billing$path";
    }

    public function test_an_owner_sees_the_trial_usage_and_the_plans(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));
        $this->workspaceIn($this->agency);

        $response = $this->getJson($this->url())->assertOk();

        $this->assertExactKeys(['status', 'plan', 'plan_name', 'interval', 'can_write', 'ends_at', 'cancelled', 'has_subscription', 'has_customer', 'usage', 'metered', 'usage_invoices', 'currency', 'plans'], $response);
        $this->assertExactKeys(['key', 'name', 'summary', 'limits', 'prices', 'fits'], $response, 'plans.0');
        $response->assertJson([
            'status' => 'trial', 'plan' => 'studio', 'can_write' => true, 'has_subscription' => false, 'has_customer' => false,
            'usage' => ['workspaces' => ['used' => 1, 'limit' => 10], 'members' => ['used' => 1, 'limit' => null]],
        ]);
        $this->assertNotNull($response->json('ends_at'));
        $this->assertSame(['solo', 'studio', 'agency', 'scale'], array_column($response->json('plans'), 'key'));
        $this->assertSame(['month' => 1900, 'year' => 19000], $response->json('plans.0.prices'));
        $this->assertNull($response->json('plans.3.prices'));
    }

    public function test_a_subscription_sets_the_plan_and_interval(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));
        $this->subscribe($this->agency, 'agency', 'year');

        $this->getJson($this->url())->assertOk()->assertJson([
            'status' => 'active', 'plan' => 'agency', 'plan_name' => 'Agency', 'interval' => 'year',
            'has_subscription' => true, 'has_customer' => true, 'cancelled' => false,
            'usage' => ['workspaces' => ['limit' => 25]],
        ]);
    }

    public function test_a_failed_payment_still_being_retried_takes_nothing_away(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));
        $this->subscribe($this->agency->forceFill(['trial_ends_at' => now()->subDay()]), 'studio', 'month', ['stripe_status' => 'past_due']);

        $this->getJson($this->url())->assertOk()->assertJson(['status' => 'past_due', 'plan' => 'studio', 'can_write' => true]);
    }

    public function test_a_cancelled_subscription_runs_to_the_end_of_its_period_then_lapses(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));
        $this->agency->forceFill(['trial_ends_at' => now()->subDay()])->save();
        $subscription = $this->subscribe($this->agency, 'studio', 'month', ['ends_at' => now()->addWeek()]);

        $this->getJson($this->url())->assertOk()->assertJson(['status' => 'active', 'cancelled' => true, 'can_write' => true]);

        $subscription->update(['stripe_status' => 'canceled', 'ends_at' => now()->subMinute()]);

        $this->getJson($this->url())->assertOk()->assertJson([
            'status' => 'lapsed', 'plan' => null, 'can_write' => false, 'has_subscription' => false, 'has_customer' => true,
        ]);
    }

    public function test_only_owners_see_billing(): void
    {
        Sanctum::actingAs($this->adminOf($this->agency));
        $this->getJson($this->url())->assertForbidden();
        $this->postJson($this->url('/checkout'), ['plan' => 'studio', 'interval' => 'month'])->assertForbidden();
        $this->postJson($this->url('/portal'))->assertForbidden();

        Sanctum::actingAs($this->ownerOf($this->agency()));
        $this->getJson($this->url())->assertNotFound();
        $this->postJson($this->url('/checkout'), ['plan' => 'studio', 'interval' => 'month'])->assertNotFound();
        $this->postJson($this->url('/portal'))->assertNotFound();
    }

    public function test_checkout_returns_the_stripe_page_for_the_price(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));

        $response = $this->postJson($this->url('/checkout'), ['plan' => 'studio', 'interval' => 'year'])->assertOk();

        $this->assertExactKeys(['url'], $response);
        $this->assertStringStartsWith('https://checkout.stripe.test/price_studio_year', $response->json('url'));
        $this->assertStringContainsString(urlencode("/a/{$this->agency->slug}/billing?checkout=done"), $response->json('url'));
    }

    public function test_checkout_works_for_a_lapsed_agency(): void
    {
        $agency = $this->agency = Agency::factory()->lapsed()->create();
        Sanctum::actingAs($this->ownerOf($agency));

        $this->postJson($this->url('/checkout'), ['plan' => 'solo', 'interval' => 'month'])->assertOk();
    }

    public function test_checkout_validates_the_plan_and_interval(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));

        $this->postJson($this->url('/checkout'), [])->assertJsonValidationErrors(['plan', 'interval']);
        $this->postJson($this->url('/checkout'), ['plan' => 'scale', 'interval' => 'month'])->assertJsonValidationErrors('plan');
        $this->postJson($this->url('/checkout'), ['plan' => 'studio', 'interval' => 'week'])->assertJsonValidationErrors('interval');
    }

    public function test_checkout_refuses_a_plan_smaller_than_the_agency(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));
        $this->adminOf($this->agency);

        $this->postJson($this->url('/checkout'), ['plan' => 'solo', 'interval' => 'month'])
            ->assertJsonValidationErrors(['plan' => 'Solo allows 3 clients and 1 person']);
        $this->getJson($this->url())->assertJsonPath('plans.0.fits', false)->assertJsonPath('plans.1.fits', true);
    }

    public function test_checkout_refuses_a_second_subscription_and_an_unconfigured_price(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));

        config(['billing.plans.agency.prices.month.id' => null]);
        $this->postJson($this->url('/checkout'), ['plan' => 'agency', 'interval' => 'month'])
            ->assertJsonValidationErrors(['plan' => 'cannot be bought yet']);

        $this->subscribe($this->agency);
        $this->postJson($this->url('/checkout'), ['plan' => 'agency', 'interval' => 'year'])
            ->assertJsonValidationErrors(['plan' => 'already has a subscription']);
    }

    public function test_the_portal_needs_a_stripe_customer(): void
    {
        Sanctum::actingAs($this->ownerOf($this->agency));

        $this->postJson($this->url('/portal'))->assertJsonValidationErrors('agency');

        $this->subscribe($this->agency);
        $this->postJson($this->url('/portal'))->assertOk()->assertExactJson(['url' => 'https://portal.stripe.test/cus_'.$this->agency->id]);
    }

    public function test_every_member_gets_a_billing_summary_on_the_agency(): void
    {
        Sanctum::actingAs($this->memberOf($this->agency));

        $response = $this->getJson("/api/agencies/{$this->agency->slug}")->assertOk();

        $this->assertExactKeys(['status', 'plan', 'plan_name', 'can_write', 'ends_at'], $response, 'billing');
        $response->assertJsonPath('billing.status', 'trial')->assertJsonPath('billing.plan_name', 'Studio');
    }

    public function test_stripes_webhook_creates_the_subscription(): void
    {
        config(['cashier.webhook.secret' => null]);
        $this->agency->forceFill(['stripe_id' => 'cus_hook', 'trial_ends_at' => now()->subDay()])->save();

        $this->postJson('/stripe/webhook', [
            'id' => 'evt_1',
            'type' => 'customer.subscription.created',
            'data' => ['object' => [
                'id' => 'sub_hook',
                'customer' => 'cus_hook',
                'status' => 'active',
                'cancel_at_period_end' => false,
                'metadata' => ['type' => 'default'],
                'items' => ['data' => [[
                    'id' => 'si_hook',
                    'quantity' => 1,
                    'price' => ['id' => 'price_studio_month', 'product' => 'prod_studio'],
                ]]],
            ]],
        ])->assertOk();

        $entitlements = $this->agency->fresh()->entitlements();
        $this->assertSame('active', $entitlements->status->value);
        $this->assertSame(['studio', 'month'], [$entitlements->plan, $entitlements->interval]);
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Billing\BillingGateway;
use App\Billing\Entitlements;
use App\Http\Controllers\Controller;
use App\Http\Requests\Billing\CheckoutRequest;
use App\Http\Resources\BillingResource;
use App\Http\Resources\RedirectResource;
use App\Models\Agency;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * An agency's plan. Owners only (AgencyPolicy::manageBilling). We hold no card details:
 * paying, changing plan, cancelling and invoices all happen on Stripe's pages, and Stripe's
 * webhooks (Cashier, POST /stripe/webhook) bring the result back.
 */
class BillingController extends Controller
{
    /**
     * Show billing
     *
     * Status, plan, usage against the plan's limits, and the plans on offer.
     */
    public function show(Agency $agency): BillingResource
    {
        Gate::authorize('manageBilling', $agency);

        return new BillingResource($agency);
    }

    /**
     * Start a subscription
     *
     * Returns the `url` of a Stripe Checkout page for the plan, billed now for the first
     * month or year. 422 when the agency already has a subscription (change it in the
     * portal), when the plan holds less than the agency already has, or when the plan is
     * not for sale yet.
     */
    public function checkout(CheckoutRequest $request, Agency $agency, BillingGateway $gateway): RedirectResource
    {
        Gate::authorize('manageBilling', $agency);

        $plan = $request->validated('plan');
        $priceId = config("billing.plans.$plan.prices.{$request->validated('interval')}.id");

        if ($agency->subscription()?->valid()) {
            throw ValidationException::withMessages(['plan' => 'This agency already has a subscription. Change or cancel it under Manage billing.']);
        }
        if (! Entitlements::fits($plan, $agency->workspaces()->count(), $agency->memberships()->count())) {
            $limits = config("billing.plans.$plan.limits");
            throw ValidationException::withMessages(['plan' => sprintf(
                '%s allows %s and %s. This agency has more: remove some first, or choose a larger plan.',
                config("billing.plans.$plan.name"),
                $limits['workspaces'] === null ? 'any number of workspaces' : "{$limits['workspaces']} workspaces",
                $limits['members'] === null ? 'any number of people' : ($limits['members'] === 1 ? '1 person' : "{$limits['members']} people"),
            )]);
        }
        if (! $priceId) {
            throw ValidationException::withMessages(['plan' => 'This plan cannot be bought yet. Contact us.']);
        }

        $page = rtrim(config('app.frontend_url'), '/')."/a/{$agency->slug}/billing";

        return new RedirectResource($gateway->checkoutUrl($agency, $priceId, "$page?checkout=done", $page));
    }

    /**
     * Open the billing portal
     *
     * Returns the `url` of Stripe's portal for this agency: card, invoices, change or cancel
     * the plan. 422 before the agency has ever started a checkout.
     */
    public function portal(Agency $agency, BillingGateway $gateway): RedirectResource
    {
        Gate::authorize('manageBilling', $agency);

        if (! $agency->hasStripeId()) {
            throw ValidationException::withMessages(['agency' => 'There is nothing to manage yet. Choose a plan first.']);
        }

        return new RedirectResource($gateway->portalUrl($agency, rtrim(config('app.frontend_url'), '/')."/a/{$agency->slug}/billing"));
    }
}

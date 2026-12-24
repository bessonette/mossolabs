<?php

namespace App\Http\Resources;

use App\Billing\BillingStatus;
use App\Billing\Entitlements;
use App\Billing\Usage;
use App\Enums\UsageMonthStatus;
use App\Models\Agency;
use App\Models\FormSubmission;
use App\Models\UsageInvoice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An agency's billing, for its owners: where it stands, what it uses against its limits,
 * and the plans it can choose. `limit: null` is unlimited. A plan with `fits: false` holds
 * less than the agency already has. `prices` are in cents; a plan with none is arranged
 * with us. `has_subscription` says whether there is anything to manage in Stripe's portal.
 *
 * @mixin Agency
 */
class BillingResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   status: BillingStatus,
     *   plan: ?string,
     *   plan_name: ?string,
     *   interval: ?string,
     *   can_write: bool,
     *   ends_at: ?string,
     *   cancelled: bool,
     *   has_subscription: bool,
     *   has_customer: bool,
     *   usage: array{
     *     workspaces: array{used: int, limit: ?int},
     *     members: array{used: int, limit: ?int},
     *     submissions: array{used: int, limit: ?int},
     *   },
     *   metered: array<array{meter: string, name: string, period: string, from: string, to: string, used: int, billable: int, included: ?int, overage: int, per: int, unit_amount: int, units: int, amount: int, billed: bool, review_at: ?int}>,
     *   usage_invoices: array<array{id: int, meter: string, period: string, used: int, included: int, overage: int, units: int, amount: int, currency: string, status: UsageMonthStatus}>,
     *   currency: string,
     *   plans: array<array{
     *     key: string,
     *     name: string,
     *     summary: string,
     *     limits: array{workspaces: ?int, members: ?int, views: ?int, submissions: ?int},
     *     prices: array{month: int, year: int}|null,
     *     fits: bool,
     *   }>,
     * }
     */
    public function toArray(Request $request): array
    {
        $e = $this->entitlements();
        $subscription = $this->subscription();
        $workspaces = $this->workspaces()->count();
        $members = $this->memberships()->count();

        return [
            'status' => $e->status->value,
            'plan' => $e->plan,
            'plan_name' => $e->planName(),
            'interval' => $e->interval,
            'can_write' => $e->canWrite(),
            'ends_at' => $e->endsAt?->toJSON(),
            'cancelled' => (bool) $subscription?->onGracePeriod(),
            'has_subscription' => (bool) $subscription?->valid(),
            'has_customer' => $this->hasStripeId(),
            'usage' => [
                'workspaces' => ['used' => $workspaces, 'limit' => $e->limit('workspaces')],
                'members' => ['used' => $members, 'limit' => $e->limit('members')],
                // Sign-ups from pop-up forms this month (UTC): past the limit they are kept but held back.
                'submissions' => ['used' => FormSubmission::where('agency_id', $this->id)->where('created_at', '>=', now()->utc()->startOfMonth())->count(), 'limit' => $e->limit('submissions')],
            ],
            // This month so far (UTC), against what the plan includes.
            'metered' => collect(array_keys(config('billing.meters')))->map(fn (string $meter) => app(Usage::class)->summary($this->resource, $meter, null, $e))->all(),
            // The last year of months that went over.
            'usage_invoices' => UsageMonthResource::collection(UsageInvoice::where('agency_id', $this->id)->latest('period')->limit(12)->get())->resolve($request),
            'currency' => config('billing.currency'),
            'plans' => collect(config('billing.plans'))->map(fn (array $plan, string $key) => [
                'key' => $key,
                'name' => $plan['name'],
                'summary' => $plan['summary'],
                'limits' => $plan['limits'],
                'prices' => $plan['prices'] ? ['month' => $plan['prices']['month']['amount'], 'year' => $plan['prices']['year']['amount']] : null,
                'fits' => Entitlements::fits($key, $workspaces, $members),
            ])->values()->all(),
        ];
    }
}

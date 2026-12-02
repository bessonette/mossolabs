<?php

namespace App\Http\Resources;

use App\Billing\BillingStatus;
use App\Billing\Entitlements;
use App\Models\Agency;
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
     *   },
     *   currency: string,
     *   plans: array<array{
     *     key: string,
     *     name: string,
     *     summary: string,
     *     limits: array{workspaces: ?int, members: ?int},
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
            ],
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

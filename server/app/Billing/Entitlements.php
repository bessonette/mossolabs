<?php

namespace App\Billing;

use App\Models\Agency;
use App\Models\Grant;
use Illuminate\Support\Carbon;

/**
 * What an agency may do right now, and why. The one place plans, subscriptions, trials and
 * staff grants are read: everything else asks this (`$agency->entitlements()`).
 *
 * In order: a staff grant with a plan wins; then a Stripe subscription; then the trial;
 * otherwise the agency has lapsed and is read-only (people can open and export their work
 * and delete things, not create or edit). A grant's `limits` raise limits on top of
 * whichever of those applies.
 */
final readonly class Entitlements
{
    /**
     * @param  array<string, int|null>  $limits  null = unlimited
     */
    public function __construct(
        public BillingStatus $status,
        public ?string $plan,
        public ?string $interval,
        public array $limits,
        /** When this state ends by itself: trial end, grant end, or the end of a cancelled subscription. */
        public ?Carbon $endsAt,
        public ?Grant $grant,
    ) {}

    public static function for(Agency $agency): self
    {
        $grant = $agency->grants()->active()->latest('id')->first();
        $subscription = $agency->subscription();

        [$status, $plan, $interval, $endsAt] = match (true) {
            $grant?->plan !== null => [BillingStatus::Comped, $grant->plan, null, $grant->ends_at],
            $subscription?->valid() => [
                $subscription->pastDue() ? BillingStatus::PastDue : BillingStatus::Active,
                ...(self::planForPrice($subscription->stripe_price) ?? [null, null]),
                $subscription->ends_at,
            ],
            $agency->onGenericTrial() => [BillingStatus::Trial, config('billing.trial_plan'), null, $agency->trial_ends_at],
            default => [BillingStatus::Lapsed, null, null, null],
        };

        $limits = match (true) {
            $plan !== null => config("billing.plans.$plan.limits", []),
            // Paying for a price this config does not list (a retired plan, a bad env):
            // never lock a paying customer out over our own configuration.
            $status !== BillingStatus::Lapsed => ['workspaces' => null, 'members' => null, 'views' => null, 'submissions' => null],
            default => ['workspaces' => 0, 'members' => 0, 'views' => 0, 'submissions' => 0],
        };
        foreach ($grant?->limits ?? [] as $key => $value) {
            // A grant only ever raises a limit.
            if (array_key_exists($key, $limits) && $limits[$key] !== null) {
                $limits[$key] = max($limits[$key], (int) $value);
            }
        }

        return new self($status, $plan, $interval, $limits, $endsAt, $grant);
    }

    /** @return array{0: string, 1: string}|null [plan, interval] */
    public static function planForPrice(?string $priceId): ?array
    {
        foreach (config('billing.plans') as $key => $plan) {
            foreach ($plan['prices'] as $interval => $price) {
                if ($priceId !== null && $price['id'] === $priceId) {
                    return [$key, $interval];
                }
            }
        }

        return null;
    }

    public function planName(): ?string
    {
        return $this->plan ? config("billing.plans.{$this->plan}.name") : null;
    }

    public function canWrite(): bool
    {
        return $this->status !== BillingStatus::Lapsed;
    }

    /** Whether run-time features work: a plan, not the trial (see ensureCanRun). */
    public function canRun(): bool
    {
        return $this->canWrite() && $this->status !== BillingStatus::Trial;
    }

    /** Whether metered overage is charged: a Stripe subscription, not a staff grant (comped is on its terms). */
    public function billsUsage(): bool
    {
        return in_array($this->status, [BillingStatus::Active, BillingStatus::PastDue], true);
    }

    public function limit(string $key): ?int
    {
        return $this->limits[$key] ?? null;
    }

    /** @throws BillingException */
    public function ensureWritable(): void
    {
        if (! $this->canWrite()) {
            throw new BillingException('This agency has no active plan, so it is read-only. An owner can choose a plan under Billing.', BillingException::READ_ONLY);
        }
    }

    /**
     * Run-time features (a pop-up live on a client's site; later, sending) are metered and
     * never part of a trial: building and previewing are.
     *
     * @throws BillingException
     */
    public function ensureCanRun(string $what = 'Publishing to a website'): void
    {
        $this->ensureWritable();

        if ($this->status === BillingStatus::Trial) {
            throw new BillingException("{$what} starts when you choose a plan. On the trial you can build and preview. An owner can choose a plan under Billing.", BillingException::NOT_ON_TRIAL);
        }
    }

    /**
     * There must be room for one more of $key ("workspaces", "members") when $used exist.
     *
     * @throws BillingException
     */
    public function ensureRoom(string $key, int $used): void
    {
        $this->ensureWritable();
        $limit = $this->limit($key);

        if ($limit !== null && $used >= $limit) {
            $what = $key === 'members' ? ($limit === 1 ? 'person' : 'people') : ($limit === 1 ? 'client' : 'clients');
            throw new BillingException("The {$this->planName()} plan allows $limit $what. An owner can change the plan under Billing.", BillingException::LIMIT_REACHED);
        }
    }

    /** Whether $plan would hold what the agency already has. */
    public static function fits(string $plan, int $workspaces, int $members): bool
    {
        $limits = config("billing.plans.$plan.limits");

        return ($limits['workspaces'] === null || $workspaces <= $limits['workspaces'])
            && ($limits['members'] === null || $members <= $limits['members']);
    }
}

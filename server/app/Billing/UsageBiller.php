<?php

namespace App\Billing;

use App\Enums\UsageInvoiceStatus;
use App\Models\Agency;
use App\Models\UsageInvoice;
use App\Models\User;
use Closure;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Bills a finished month's metered overage (config billing.meters), once per agency, meter
 * and month (usage_invoices is unique on them). Within the allowance nothing is written.
 *
 * Over it: with a Stripe subscription, an invoice of its own, unless the overage is past
 * `review_multiple` x the allowance, which is held for staff (views come from browsers, so a
 * spike may be someone sending fake ones). A staff grant (comped) is never charged here.
 * A Stripe error leaves the row `failed` and is never retried by itself: Stripe may have made
 * the invoice anyway, so staff look before they release it again.
 *
 * The month is judged on the terms of its days (Usage::billable): only what was used on a paid
 * subscription, against the most generous allowance it had. Whatever touches Stripe for a row
 * holds that row's lock and checks its status again inside it, so two releases at once (or a
 * release during the scheduled run) invoice once.
 */
class UsageBiller
{
    public function __construct(private readonly Usage $usage, private readonly BillingGateway $gateway) {}

    /** The previous calendar month (UTC), the one the schedule bills. */
    public static function lastPeriod(): string
    {
        return now()->utc()->startOfMonth()->subMonth()->format('Y-m');
    }

    public function bill(Agency $agency, string $meter, string $period): ?UsageInvoice
    {
        if (UsageInvoice::where(['agency_id' => $agency->id, 'meter' => $meter, 'period' => $period])->exists()) {
            return null;
        }
        $e = $agency->entitlements();
        $s = $this->usage->summary($agency, $meter, $period, $e);
        if ($s['overage'] === 0) {
            return null;
        }

        [$status, $note] = match (true) {
            $e->status === BillingStatus::Comped => [UsageInvoiceStatus::Waived, 'Comped: overage is on the grant’s terms.'],
            ! $e->billsUsage() => [UsageInvoiceStatus::Waived, 'No subscription when the month was billed.'],
            $s['overage'] > $s['review_at'] => [UsageInvoiceStatus::Held, sprintf('Over %d× the allowance: check the numbers before invoicing.', config('billing.review_multiple'))],
            ! config("billing.meters.$meter.price.id") => [UsageInvoiceStatus::Held, 'There is no Stripe price for this meter yet.'],
            default => [null, null],
        };

        try {
            $invoice = UsageInvoice::create([
                'agency_id' => $agency->id, 'meter' => $meter, 'period' => $period, 'plan' => $e->plan,
                'used' => $s['billable'], 'included' => $s['included'] ?? 0, 'overage' => $s['overage'],
                'units' => $s['units'], 'amount' => $s['amount'], 'currency' => config('billing.currency'),
                // Until Stripe answers: a run that dies here is left for staff, never invoiced twice.
                'status' => $status ?? UsageInvoiceStatus::Failed,
                'note' => $note ?? 'Invoicing did not finish.',
            ]);
        } catch (UniqueConstraintViolationException) {
            return null; // another run got there first
        }

        if ($status === null) {
            $this->locked($invoice, function () use ($invoice, $agency) {
                // Unless staff got to it between the insert and the lock.
                if ($invoice->status === UsageInvoiceStatus::Failed && $invoice->decided_at === null) {
                    $this->charge($invoice, $agency);
                }
            });
        }

        return $invoice;
    }

    /** Staff: invoice what was held, or try a failed one again (after checking Stripe). */
    public function release(UsageInvoice $invoice, User $staff): UsageInvoice
    {
        return $this->locked($invoice, function () use ($invoice, $staff) {
            $this->ensureOpen($invoice);
            if (! $invoice->agency->hasStripeId() || ! config("billing.meters.{$invoice->meter}.price.id")) {
                throw ValidationException::withMessages(['usage_invoice' => 'This agency has no Stripe customer, or the meter has no Stripe price. Waive it instead.']);
            }

            $invoice->forceFill(['decided_by' => $staff->id, 'decided_at' => now()])->save();
            $this->charge($invoice, $invoice->agency);
            $this->log($invoice, $staff, 'released');

            return $invoice;
        });
    }

    /** Staff: not charged. */
    public function waive(UsageInvoice $invoice, User $staff, string $note): UsageInvoice
    {
        return $this->locked($invoice, function () use ($invoice, $staff, $note) {
            $this->ensureOpen($invoice);
            $invoice->forceFill(['status' => UsageInvoiceStatus::Waived, 'note' => $note, 'decided_by' => $staff->id, 'decided_at' => now()])->save();
            $this->log($invoice, $staff, 'waived');

            return $invoice;
        });
    }

    /**
     * Runs $fn holding the row's lock, with the row read again inside it.
     *
     * @template T
     *
     * @param  Closure(): T  $fn
     * @return T
     */
    private function locked(UsageInvoice $invoice, Closure $fn): mixed
    {
        try {
            // Longer than a Stripe call can take, so the lock never lapses mid-invoice.
            return Cache::lock("usage-invoice:{$invoice->id}", 120)->block(10, function () use ($invoice, $fn) {
                $invoice->refresh();

                return $fn();
            });
        } catch (LockTimeoutException) {
            throw ValidationException::withMessages(['usage_invoice' => 'Someone else is deciding this month. Reload to see what they did.']);
        }
    }

    private function charge(UsageInvoice $invoice, Agency $agency): void
    {
        $meter = config("billing.meters.{$invoice->meter}");
        [$from] = Usage::month($invoice->period);
        $description = sprintf('%s over the allowance, %s: %s used, %s included (%d × %s)',
            $meter['name'], $from->format('F Y'), number_format($invoice->used), number_format($invoice->included),
            $invoice->units, number_format($meter['per']));

        try {
            $id = $this->gateway->invoiceUsage($agency, $meter['price']['id'], $invoice->units, $description, [
                'usage_invoice_id' => (string) $invoice->id, 'meter' => $invoice->meter, 'period' => $invoice->period,
            ]);
            $invoice->forceFill(['status' => UsageInvoiceStatus::Invoiced, 'stripe_invoice_id' => $id, 'note' => null])->save();
        } catch (Throwable $e) {
            report($e);
            $invoice->forceFill(['status' => UsageInvoiceStatus::Failed, 'note' => 'Stripe: '.str($e->getMessage())->limit(300)])->save();
        }
    }

    private function ensureOpen(UsageInvoice $invoice): void
    {
        if (! in_array($invoice->status, [UsageInvoiceStatus::Held, UsageInvoiceStatus::Failed], true)) {
            throw ValidationException::withMessages(['usage_invoice' => 'Only a held or failed month can be released or waived.']);
        }
    }

    private function log(UsageInvoice $invoice, User $staff, string $event): void
    {
        activity()->performedOn($invoice->agency)->causedBy($staff)->event($event)
            ->withProperties(['usage_invoice_id' => $invoice->id, 'meter' => $invoice->meter, 'period' => $invoice->period, 'amount' => $invoice->amount, 'status' => $invoice->status->value])
            ->log("{$event} {$invoice->meter} overage for {$invoice->period}");
    }
}

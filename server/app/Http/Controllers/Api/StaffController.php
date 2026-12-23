<?php

namespace App\Http\Controllers\Api;

use App\Billing\UsageBiller;
use App\Enums\UsageInvoiceStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Billing\StaffUsageInvoiceIndexRequest;
use App\Http\Requests\Billing\StoreGrantRequest;
use App\Http\Requests\Billing\WaiveUsageInvoiceRequest;
use App\Http\Requests\Staff\StaffAgencyIndexRequest;
use App\Http\Requests\Staff\StaffUserIndexRequest;
use App\Http\Requests\Staff\StoreInviteRequest;
use App\Http\Requests\Staff\UpdateStaffUserRequest;
use App\Http\Resources\GrantResource;
use App\Http\Resources\InviteResource;
use App\Http\Resources\StaffAgencyResource;
use App\Http\Resources\StaffOverviewResource;
use App\Http\Resources\StaffUserResource;
use App\Http\Resources\UsageInvoiceResource;
use App\Models\Agency;
use App\Models\Grant;
use App\Models\Invite;
use App\Models\UsageInvoice;
use App\Models\User;
use App\Services\StaffAccess;
use DomainException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * The staff back office (`users.is_staff`, `staff` middleware): counts, users, agencies
 * and the invites that let a new agency sign up. Being staff grants no access to an
 * agency's workspaces or content (AgencyPolicy, WorkspacePolicy); this controller only
 * shows who owns an agency and how big it is.
 */
class StaffController extends Controller
{
    public function __construct(private StaffAccess $staffAccess) {}

    /**
     * Staff overview
     *
     * Installation-wide counts. `pending_invites` = staff invites that can still be used.
     */
    public function overview(): StaffOverviewResource
    {
        return new StaffOverviewResource([
            'users' => User::count(),
            'staff' => User::where('is_staff', true)->count(),
            'pending_invites' => Invite::usable()->whereNull('agency_id')->count(),
            'agencies' => Agency::count(),
        ]);
    }

    /**
     * List users
     *
     * Newest first. `q` matches the name or email, case-insensitively.
     */
    public function users(StaffUserIndexRequest $request)
    {
        $q = trim((string) $request->validated('q', ''));

        $users = User::query()
            ->with('agencies')
            ->when($q !== '', fn ($query) => $query->where(fn ($w) => $w
                ->whereLike('name', "%{$q}%")
                ->orWhereLike('email', "%{$q}%")))
            ->latest()
            ->orderByDesc('id')
            ->get();

        return StaffUserResource::collection($users);
    }

    /**
     * Grant or revoke staff access
     *
     * You can't remove your own staff access, and the last staff user can't be demoted
     * (both 422 on `is_staff`). Each change is logged.
     */
    public function updateUser(UpdateStaffUserRequest $request, User $user): StaffUserResource
    {
        $staff = $request->user();

        if ($request->boolean('is_staff')) {
            $this->staffAccess->grant($user, $staff);
        } else {
            if ($user->is($staff)) {
                throw ValidationException::withMessages(['is_staff' => ["You can't remove your own staff access."]]);
            }

            try {
                $this->staffAccess->revoke($user, $staff);
            } catch (DomainException $e) {
                throw ValidationException::withMessages(['is_staff' => [$e->getMessage()]]);
            }
        }

        return new StaffUserResource($user->fresh()->load('agencies'));
    }

    /**
     * List agencies
     *
     * Newest first, with owners and sizes. `q` matches the agency name, case-insensitively.
     */
    public function agencies(StaffAgencyIndexRequest $request)
    {
        $q = trim((string) $request->validated('q', ''));

        $agencies = Agency::query()
            ->with('owners')
            ->withCount(['memberships', 'workspaces'])
            ->when($q !== '', fn ($query) => $query->whereLike('name', "%{$q}%"))
            ->latest()
            ->orderByDesc('id')
            ->get();

        return StaffAgencyResource::collection($agencies);
    }

    /**
     * List staff invites
     *
     * The invites that let someone sign up and found a new agency, newest first, with
     * their `status` (pending / used / expired / revoked). An agency's own invites are
     * not listed here.
     */
    public function invites()
    {
        return InviteResource::collection(
            Invite::whereNull('agency_id')->with('creator')->latest()->orderByDesc('id')->get()
        );
    }

    /**
     * Create a staff invite
     *
     * Whoever signs up with it founds a new agency and owns it. `email` (optional)
     * restricts sign-up to that address and must not have an account yet; `max_uses`
     * 1–1000 (default 1); `expires_in_days` 1–90 (default 14). No email is sent: hand the
     * returned `url` to the invitee.
     */
    public function storeInvite(StoreInviteRequest $request)
    {
        $invite = Invite::issue($request->user(), [
            'email' => $request->validated('email'),
            'max_uses' => $request->validated('max_uses'),
            'days' => $request->expiresInDays(),
        ]);

        activity()
            ->performedOn($invite)
            ->causedBy($request->user())
            ->event('invite_created')
            ->withProperties(['email' => $invite->email, 'max_uses' => $invite->max_uses])
            ->log('Invite created');

        return (new InviteResource($invite->load('creator')))->response()->setStatusCode(201);
    }

    /**
     * Revoke a staff invite
     *
     * Its link stops working at once; the row stays (status `revoked`). Revoking a revoked
     * invite changes nothing. An agency's own invite: 404 (its admins revoke it).
     */
    public function destroyInvite(Request $request, Invite $invite): InviteResource
    {
        abort_if($invite->joinsAgency(), 404);

        if ($invite->revoke()) {
            activity()
                ->performedOn($invite)
                ->causedBy($request->user())
                ->event('invite_revoked')
                ->withProperties(['email' => $invite->email])
                ->log('Invite revoked');
        }

        return new InviteResource($invite->load('creator'));
    }

    /**
     * List an agency's grants
     *
     * Newest first, ended and revoked ones included.
     */
    public function grants(Agency $agency)
    {
        return GrantResource::collection($agency->grants()->with('grantedBy')->latest('id')->get());
    }

    /**
     * Grant a plan or limits
     *
     * Puts the agency on `plan` without Stripe (a comped account, a custom deal, a longer
     * trial) and/or raises `limits` above its plan's, until `ends_at` (null = until
     * revoked). `note` says why. It replaces the agency's current grant, if any.
     */
    public function storeGrant(StoreGrantRequest $request, Agency $agency)
    {
        $grant = DB::transaction(function () use ($request, $agency) {
            $agency->grants()->active()->update(['revoked_at' => now()]);

            return $agency->grants()->create([
                'plan' => $request->validated('plan'),
                'limits' => array_filter($request->validated('limits') ?? [], fn ($v) => $v !== null) ?: null,
                'note' => $request->validated('note'),
                'ends_at' => $request->validated('ends_at'),
                'granted_by' => $request->user()->id,
            ]);
        });

        activity()->performedOn($agency)->causedBy($request->user())->event('grant_created')
            ->withProperties(['plan' => $grant->plan, 'limits' => $grant->limits, 'ends_at' => $grant->ends_at?->toJSON(), 'note' => $grant->note])
            ->log('Plan granted by staff');

        return (new GrantResource($grant->load('grantedBy')))->response()->setStatusCode(201);
    }

    /**
     * Revoke a grant
     *
     * It stops applying at once: the agency falls back to its subscription, its trial, or
     * read-only. Returns the grant.
     */
    public function revokeGrant(Request $request, Agency $agency, Grant $grant): GrantResource
    {
        if ($grant->isActive()) {
            $grant->update(['revoked_at' => now()]);

            activity()->performedOn($agency)->causedBy($request->user())->event('grant_revoked')
                ->withProperties(['plan' => $grant->plan])->log('Staff grant revoked');
        }

        return new GrantResource($grant->load('grantedBy'));
    }

    /**
     * List metered overage
     *
     * Months billed for metered use, newest first. By default the ones waiting for staff:
     * `held` (past the review limit) and `failed` (Stripe refused; check Stripe first).
     */
    public function usageInvoices(StaffUsageInvoiceIndexRequest $request)
    {
        $status = $request->validated('status');

        return UsageInvoiceResource::collection(UsageInvoice::with(['agency', 'decider'])
            ->whereIn('status', $status ? [$status] : [UsageInvoiceStatus::Held, UsageInvoiceStatus::Failed])
            ->latest('period')->latest('id')->limit(200)->get());
    }

    /**
     * Release metered overage
     *
     * Invoices a held month, or tries a failed one again. Check Stripe before releasing a
     * failed one: it may have made the invoice. 422 unless held or failed.
     */
    public function releaseUsageInvoice(Request $request, UsageInvoice $usageInvoice, UsageBiller $biller): UsageInvoiceResource
    {
        return new UsageInvoiceResource($biller->release($usageInvoice, $request->user())->load(['agency', 'decider']));
    }

    /**
     * Waive metered overage
     *
     * Not charged; `note` says why. 422 unless held or failed.
     */
    public function waiveUsageInvoice(WaiveUsageInvoiceRequest $request, UsageInvoice $usageInvoice, UsageBiller $biller): UsageInvoiceResource
    {
        return new UsageInvoiceResource($biller->waive($usageInvoice, $request->user(), $request->validated('note'))->load(['agency', 'decider']));
    }
}

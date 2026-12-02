<?php

namespace App\Http\Resources;

use App\Billing\BillingStatus;
use App\Billing\BillingSummary;
use App\Models\Agency;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An agency as the staff portal lists it (GET /staff/agencies): who owns it and how big
 * it is, nothing of its content. Load `owners` and the counts (`memberships`, `workspaces`).
 *
 * @mixin Agency
 */
class StaffAgencyResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   slug: string,
     *   owners: array<array{id: int, name: string, email: string}>,
     *   members_count: int,
     *   workspaces_count: int,
     *   billing: array{status: BillingStatus, plan: ?string, plan_name: ?string, can_write: bool, ends_at: ?string},
     *   created_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'owners' => $this->owners->map(fn ($user) => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ])->values()->all(),
            'members_count' => (int) $this->memberships_count,
            'workspaces_count' => (int) $this->workspaces_count,
            'billing' => BillingSummary::for($this->resource),
            'created_at' => $this->created_at?->toJSON(),
        ];
    }
}

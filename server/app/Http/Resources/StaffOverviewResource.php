<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * GET /staff/overview. Array-backed (installation-wide counts); `pending_invites`
 * counts invites that can still be used.
 */
class StaffOverviewResource extends JsonResource
{
    /**
     * @param  array{users: int, staff: int, pending_invites: int, projects: int}  $counts
     */
    public function __construct(array $counts)
    {
        parent::__construct($counts);
    }

    /**
     * @scramble-return array{
     *   users: int,
     *   staff: int,
     *   pending_invites: int,
     *   projects: int,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'users' => (int) $this->resource['users'],
            'staff' => (int) $this->resource['staff'],
            'pending_invites' => (int) $this->resource['pending_invites'],
            'projects' => (int) $this->resource['projects'],
        ];
    }
}

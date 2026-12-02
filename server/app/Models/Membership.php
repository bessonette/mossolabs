<?php

namespace App\Models;

use App\Enums\AgencyRole;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One user's place in one agency (`agency_user`), with their role there.
 *
 * @property int $id
 * @property int $agency_id
 * @property int $user_id
 * @property AgencyRole $role
 */
#[Table('agency_user')]
#[Fillable(['user_id', 'role'])]
class Membership extends Model
{
    protected function casts(): array
    {
        return [
            'role' => AgencyRole::class,
        ];
    }

    /** @return BelongsTo<Agency, $this> */
    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}

<?php

namespace App\Models;

use App\Enums\InviteStatus;
use Database\Factories\InviteFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * A sign-up link (accounts are invite-only). Staff create them (POST /staff/invites) and
 * send `FRONTEND_URL/invites/{token}` by hand; the app sends no email. Usable while not
 * revoked, not expired and `uses < max_uses`. Registering with it grants `role`.
 *
 * @property int $id
 * @property string $token
 * @property string|null $email
 * @property string $role
 * @property int $max_uses
 * @property int $uses
 * @property Carbon $expires_at
 * @property Carbon|null $revoked_at
 * @property int|null $created_by
 */
class Invite extends Model
{
    /** @use HasFactory<InviteFactory> */
    use HasFactory;

    public const DEFAULT_DAYS = 14;

    protected $fillable = ['email', 'role', 'max_uses', 'expires_at'];

    protected function casts(): array
    {
        return [
            'max_uses' => 'integer',
            'uses' => 'integer',
            'expires_at' => 'datetime',
            'revoked_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (Invite $invite) {
            $invite->token ??= Str::random(48);
        });
    }

    /** @return BelongsTo<User, $this> */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * Invites that can still be used.
     *
     * @param  Builder<Invite>  $query
     */
    public function scopeUsable(Builder $query): void
    {
        $query->whereNull('revoked_at')
            ->where('expires_at', '>', now())
            ->whereColumn('uses', '<', 'max_uses');
    }

    public function status(): InviteStatus
    {
        return match (true) {
            $this->revoked_at !== null => InviteStatus::Revoked,
            $this->uses >= $this->max_uses => InviteStatus::Used,
            $this->expires_at->isPast() => InviteStatus::Expired,
            default => InviteStatus::Pending,
        };
    }

    public function isValid(): bool
    {
        return $this->status() === InviteStatus::Pending;
    }

    /** The link to hand to the invitee: the SPA's sign-up page. */
    public function url(): string
    {
        return rtrim((string) config('app.frontend_url'), '/').'/invites/'.$this->token;
    }

    /**
     * Use the invite for $user: grant its role and count the use. Call inside the
     * transaction that holds this row's lock (AuthController::register).
     */
    public function accept(User $user): void
    {
        $user->assignRole($this->role);
        $this->increment('uses');
    }
}

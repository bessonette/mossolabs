<?php

namespace App\Models;

use App\Enums\AgencyRole;
use App\Enums\InviteStatus;
use Database\Factories\InviteFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * An invite link, `FRONTEND_URL/invites/{token}`, handed over by hand (the app sends no
 * email). Two kinds, told apart by `agency_id`:
 *
 * - staff invite (`agency_id` null, POST /staff/invites): the person signs up and founds a
 *   NEW agency as its owner. This is how agencies get in while sign-up is not open.
 * - agency invite (`agency_id` set, POST /agencies/{agency}/invites): the person joins that
 *   agency with `role`, by signing up or, if they already have an account, by accepting it.
 *
 * Usable while not revoked, not expired and `uses < max_uses`.
 *
 * @property int $id
 * @property string $token
 * @property string|null $email
 * @property int|null $agency_id
 * @property AgencyRole|null $role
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
            'role' => AgencyRole::class,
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

    /**
     * Create an invite. $agency null: a staff invite (founds a new agency). Otherwise an
     * invite to join $agency with $role.
     *
     * @param  array{email?: ?string, max_uses?: ?int, days?: ?int}  $options
     */
    public static function issue(User $by, array $options = [], ?Agency $agency = null, ?AgencyRole $role = null): self
    {
        $invite = new self([
            'email' => $options['email'] ?? null,
            'role' => $agency ? ($role ?? AgencyRole::Member) : null,
            'max_uses' => (int) ($options['max_uses'] ?? 1),
            'expires_at' => now()->addDays((int) ($options['days'] ?? self::DEFAULT_DAYS)),
        ]);
        $invite->agency()->associate($agency);
        $invite->creator()->associate($by);
        $invite->save();

        return $invite;
    }

    /** Stop the link working. Returns false when it was already revoked. */
    public function revoke(): bool
    {
        if ($this->revoked_at !== null) {
            return false;
        }

        return $this->forceFill(['revoked_at' => now()])->save();
    }

    /** @return BelongsTo<Agency, $this> */
    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }

    public function joinsAgency(): bool
    {
        return $this->agency_id !== null;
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
     * Use the invite for $user: join its agency with its role, or (staff invite) found a new
     * agency named $agencyName. Counts the use. Call inside the transaction that holds this
     * row's lock (AuthController::register, InviteController::accept).
     */
    public function accept(User $user, ?string $agencyName = null): Agency
    {
        if ($this->joinsAgency()) {
            // The plan may have filled up (or ended) since the invite was made.
            $this->agency->entitlements()->ensureRoom('members', $this->agency->memberships()->count());
            $agency = tap($this->agency, fn (Agency $agency) => $agency->addMember($user, $this->role ?? AgencyRole::Member));
        } else {
            $agency = Agency::found((string) $agencyName, $user);
        }
        $this->increment('uses');

        return $agency;
    }
}

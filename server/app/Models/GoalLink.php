<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * A private link a client uses to change one goal's total and supporter count without an
 * account: `FRONTEND_URL/u#{secret}`. The secret sits after the `#`, so no server ever receives it
 * in an address (nor any log or Referer); the page sends it in the Authorization header, as an
 * integration does. Only its sha256 is stored, so it is shown once, when it is made.
 *
 * @property int $id
 * @property int $goal_id
 * @property string $name
 * @property string $token_hash
 * @property int|null $created_by
 * @property Carbon|null $expires_at
 * @property Carbon|null $last_used_at
 */
class GoalLink extends Model
{
    protected $fillable = ['name', 'expires_at'];

    /** Makes a link and returns it with its secret (the only time the secret exists). */
    public static function issue(Goal $goal, string $name, ?Carbon $expiresAt, User $by): array
    {
        $secret = Str::random(40);
        $link = new self(['name' => $name, 'expires_at' => $expiresAt]);
        $link->forceFill(['goal_id' => $goal->id, 'token_hash' => self::hash($secret), 'created_by' => $by->id])->save();

        return [$link, $secret];
    }

    public static function hash(string $secret): string
    {
        return hash('sha256', $secret);
    }

    /** The link a secret names, or null. Expired links are found (the page says so). */
    public static function findBySecret(string $secret): ?self
    {
        return $secret === '' || strlen($secret) > 200 ? null : self::where('token_hash', self::hash($secret))->first();
    }

    /** Where the client opens it. */
    public static function url(string $secret): string
    {
        return rtrim((string) config('app.frontend_url'), '/').'/u#'.$secret;
    }

    public function hasExpired(): bool
    {
        return $this->expires_at !== null && $this->expires_at->isPast();
    }

    /** @return BelongsTo<Goal, $this> */
    public function goal(): BelongsTo
    {
        return $this->belongsTo(Goal::class);
    }

    /** @return BelongsTo<User, $this> */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    protected function casts(): array
    {
        return ['expires_at' => 'datetime', 'last_used_at' => 'datetime'];
    }
}

<?php

namespace App\Models;

use App\Enums\AgencyRole;
use Database\Factories\AgencyFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;

/**
 * The tenant: a marketing agency, and (later) the billable account. Users belong to it
 * through a Membership that carries their role; its client work lives in Workspaces.
 * Routes bind it by `slug` (/agencies/{agency}), which is set once and never changes.
 *
 * Everything an agency owns must be reached THROUGH it (`$agency->workspaces()`, scoped
 * route bindings), never by a bare id, so one agency can't read another's rows.
 *
 * @property int $id
 * @property string $name
 * @property string $slug
 */
#[Fillable(['name'])]
class Agency extends Model
{
    /** @use HasFactory<AgencyFactory> */
    use HasFactory, LogsActivity;

    protected static function booted(): void
    {
        static::creating(function (Agency $agency) {
            $agency->slug ??= self::uniqueSlug($agency->name);
        });
    }

    public function getRouteKeyName(): string
    {
        return 'slug';
    }

    /** "Northwind Studio" → `northwind-studio`, then `northwind-studio-2` … if taken. */
    public static function uniqueSlug(string $name): string
    {
        $base = Str::limit(Str::slug($name) ?: 'agency', 120, '');
        $slug = $base;
        for ($i = 2; self::where('slug', $slug)->exists(); $i++) {
            $slug = "{$base}-{$i}";
        }

        return $slug;
    }

    /** Create an agency with $owner as its first owner. Call inside a transaction. */
    public static function found(string $name, User $owner): self
    {
        $agency = self::create(['name' => $name]);
        $agency->addMember($owner, AgencyRole::Owner);

        return $agency;
    }

    /** @return HasMany<Membership, $this> */
    public function memberships(): HasMany
    {
        return $this->hasMany(Membership::class);
    }

    /** @return BelongsToMany<User, $this> */
    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class)->withPivot('role')->withTimestamps();
    }

    /** @return BelongsToMany<User, $this> */
    public function owners(): BelongsToMany
    {
        return $this->users()->wherePivot('role', AgencyRole::Owner->value);
    }

    /** @return HasMany<Workspace, $this> */
    public function workspaces(): HasMany
    {
        return $this->hasMany(Workspace::class);
    }

    /** @return HasMany<Invite, $this> */
    public function invites(): HasMany
    {
        return $this->hasMany(Invite::class);
    }

    public function addMember(User $user, AgencyRole $role): Membership
    {
        return $this->memberships()->create(['user_id' => $user->id, 'role' => $role]);
    }

    /** $user's role here, or null when they are not a member. */
    public function roleOf(User $user): ?AgencyRole
    {
        return $this->memberships()->where('user_id', $user->id)->first()?->role;
    }

    public function ownersCount(): int
    {
        return $this->memberships()->where('role', AgencyRole::Owner)->count();
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly(['name'])
            ->logOnlyDirty()
            ->dontLogEmptyChanges();
    }
}

<?php

namespace App\Models;

use Database\Factories\WorkspaceFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;
use Spatie\Activitylog\Models\Activity;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;

/**
 * A client workspace inside an agency: one per client (or per internal team). It owns the
 * email builder's templates, blocks and styles. Owners and admins of the agency see every workspace; a
 * `member` sees the ones they are assigned to (`user_workspace`).
 *
 * Bound in routes by `slug`, scoped to the agency: /agencies/{agency}/workspaces/{workspace}.
 * The slug is unique within the agency and never changes.
 *
 * @property int $id
 * @property int $agency_id
 * @property string $name
 * @property string $slug
 * @property string|null $image_base_url
 */
#[Fillable(['name', 'image_base_url'])]
class Workspace extends Model
{
    /** @use HasFactory<WorkspaceFactory> */
    use HasFactory, LogsActivity;

    protected static function booted(): void
    {
        // The rows go with the workspace (foreign key); their files have to be removed here.
        static::deleted(fn (Workspace $workspace) => Asset::disk()->deleteDirectory(Asset::workspaceDirectory($workspace->id)));

        static::creating(function (Workspace $workspace) {
            $workspace->slug ??= self::uniqueSlug($workspace->agency_id, $workspace->name);
        });
    }

    public function getRouteKeyName(): string
    {
        return 'slug';
    }

    public static function uniqueSlug(int $agencyId, string $name): string
    {
        $base = Str::limit(Str::slug($name) ?: 'workspace', 120, '');
        $slug = $base;
        for ($i = 2; self::where('agency_id', $agencyId)->where('slug', $slug)->exists(); $i++) {
            $slug = "{$base}-{$i}";
        }

        return $slug;
    }

    /** @return BelongsTo<Agency, $this> */
    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }

    /** The `member`-role users assigned to this workspace. @return BelongsToMany<User, $this> */
    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class);
    }

    /** @return HasMany<Template, $this> */
    public function templates(): HasMany
    {
        return $this->hasMany(Template::class);
    }

    /** @return HasMany<Block, $this> */
    public function blocks(): HasMany
    {
        return $this->hasMany(Block::class);
    }

    /** Images hosted while emails are built. @return HasMany<Asset, $this> */
    public function assets(): HasMany
    {
        return $this->hasMany(Asset::class);
    }

    /** The brand style and the overlays. @return HasMany<Style, $this> */
    public function styles(): HasMany
    {
        return $this->hasMany(Style::class);
    }

    /** The workspace's one base style, made the first time it is asked for. */
    public function brand(): Style
    {
        return $this->styles()->where('is_base', true)->first()
            ?? tap($this->styles()->make(['name' => 'Brand'])->forceFill(['is_base' => true]))->save();
    }

    /**
     * Workspaces of an agency that $user may open. Mirrors WorkspacePolicy::view.
     *
     * @param  Builder<Workspace>  $query
     */
    public function scopeVisibleTo(Builder $query, User $user, Agency $agency): void
    {
        if (! $agency->roleOf($user)?->canManage()) {
            $query->whereHas('users', fn ($q) => $q->whereKey($user->id));
        }
    }

    /**
     * Stamp every log entry about this workspace with its agency, so the agency's activity
     * (AgencyController::activity) still finds the entries after the workspace is deleted.
     */
    public function beforeActivityLogged(Activity $activity, string $event): void
    {
        $activity->properties = collect($activity->properties)->put('agency_id', $this->agency_id);
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly(['name'])
            ->logOnlyDirty()
            ->dontLogEmptyChanges();
    }
}

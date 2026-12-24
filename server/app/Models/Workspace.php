<?php

namespace App\Models;

use App\Enums\AgencyRole;
use Database\Factories\WorkspaceFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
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
 * @property string $embed_key
 * @property list<string> $embed_domains
 * @property list<array{tag: string, value: string}> $preview_data
 * @property string|null $turnstile_site_key
 * @property string|null $turnstile_secret
 */
#[Fillable(['name', 'image_base_url', 'preview_data', 'embed_domains'])]
#[Hidden(['turnstile_secret'])]
class Workspace extends Model
{
    /** @use HasFactory<WorkspaceFactory> */
    use HasFactory, LogsActivity;

    /** @return array<string, string> */
    protected function casts(): array
    {
        // The client's Turnstile secret: encrypted with the app key, never returned (TurnstileController).
        return ['turnstile_secret' => 'encrypted'];
    }

    /**
     * Whether its sign-up forms ask Cloudflare Turnstile (both keys set). Reads the stored column,
     * so a list of workspaces decrypts nothing (and a secret that no longer decrypts breaks nothing).
     */
    public function hasTurnstile(): bool
    {
        return $this->turnstile_site_key !== null && ($this->getAttributes()['turnstile_secret'] ?? null) !== null;
    }

    protected static function booted(): void
    {
        // The rows go with the workspace (foreign key); their files have to be removed here.
        static::deleted(fn (Workspace $workspace) => Asset::disk()->deleteDirectory(Asset::workspaceDirectory($workspace->id)));

        static::creating(function (Workspace $workspace) {
            $workspace->slug ??= self::uniqueSlug($workspace->agency_id, $workspace->name);
            $workspace->embed_key ??= Str::lower(Str::random(24));
        });
    }

    /**
     * Sample values for ESP tags, for previews only: [{tag: "{{ first_name }}", value: "Ada"}].
     * Always a list; an emptied value (which arrives as null) is the empty string.
     *
     * @return Attribute<list<array{tag: string, value: string}>, array<array-key, mixed>|null>
     */
    protected function previewData(): Attribute
    {
        return Attribute::make(
            get: fn (?string $json) => $json === null ? [] : json_decode($json, true),
            set: fn (?array $list) => $list ? json_encode(array_values(array_map(
                fn (array $d) => ['tag' => (string) $d['tag'], 'value' => (string) ($d['value'] ?? '')],
                $list,
            )), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null,
        );
    }

    /**
     * The client's websites (hostnames) allowed to load its pop-ups: `example.com`, or
     * `*.example.com` for the domain and every subdomain. Always a list, lowercase, unique.
     *
     * @return Attribute<list<string>, array<array-key, mixed>|null>
     */
    protected function embedDomains(): Attribute
    {
        return Attribute::make(
            get: fn (?string $json) => $json === null ? [] : json_decode($json, true),
            set: function (?array $list) {
                $domains = array_values(array_unique(array_map(fn ($d) => Str::lower(trim((string) $d)), $list ?? [])));

                return $domains ? json_encode($domains, JSON_UNESCAPED_SLASHES) : null;
            },
        );
    }

    /**
     * Whether a page at $origin (`https://www.example.com`, from the Origin header) may load
     * this workspace's pop-ups: its host is listed, or under a listed `*.` domain.
     */
    public function allowsOrigin(?string $origin): bool
    {
        $parts = $origin ? parse_url($origin) : false;
        if (! is_array($parts) || ! in_array($parts['scheme'] ?? null, ['http', 'https'], true) || ! isset($parts['host'])) {
            return false;
        }
        $host = Str::lower($parts['host']);

        foreach ($this->embed_domains as $domain) {
            if ($host === $domain) {
                return true;
            }
            if (str_starts_with($domain, '*.') && ($host === substr($domain, 2) || str_ends_with($host, substr($domain, 1)))) {
                return true;
            }
        }

        return false;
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

    /** @return HasMany<Popup, $this> */
    public function popups(): HasMany
    {
        return $this->hasMany(Popup::class);
    }

    /** @return HasMany<FormSubmission, $this> */
    public function submissions(): HasMany
    {
        return $this->hasMany(FormSubmission::class);
    }

    /** @return HasMany<Countdown, $this> */
    public function countdowns(): HasMany
    {
        return $this->hasMany(Countdown::class);
    }

    /** @return HasMany<Goal, $this> */
    public function goals(): HasMany
    {
        return $this->hasMany(Goal::class);
    }

    /** The client's knowledge: notes and docs in Markdown. @return HasMany<Doc, $this> */
    public function docs(): HasMany
    {
        return $this->hasMany(Doc::class);
    }

    /** @return HasMany<Font, $this> */
    public function fonts(): HasMany
    {
        return $this->hasMany(Font::class);
    }

    /** @return HasMany<Look, $this> */
    public function looks(): HasMany
    {
        return $this->hasMany(Look::class);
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

    /** @return HasMany<Project, $this> */
    public function projects(): HasMany
    {
        return $this->hasMany(Project::class);
    }

    /**
     * Everyone who can open this workspace: the agency's owners and admins, and the members
     * assigned to it. Who a project, deliverable or task can be given to.
     *
     * @return Builder<User>
     */
    public function people(): Builder
    {
        return User::query()
            ->where(fn ($q) => $q
                ->whereIn('id', Membership::query()->where('agency_id', $this->agency_id)->whereIn('role', [AgencyRole::Owner, AgencyRole::Admin])->select('user_id'))
                ->orWhereIn('id', $this->users()->select('users.id')))
            ->orderBy('name')->orderBy('id');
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

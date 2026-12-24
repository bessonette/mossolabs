<?php

namespace App\Models;

use App\Enums\PopupKind;
use App\Enums\PopupStatus;
use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\PopupFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * A pop-up or bar for a client's website, built in the Puck editor.
 * `rules` say when and where the draft shows (PopupRules); publishing (a manager,
 * PopupPublisher) renders the draft into `published_*`, which is all the embed ever serves. `data` is the Puck document
 * ({root, content}) and is its source of truth, as MJML is an email's: stored as sent, never
 * evaluated or rendered by PHP. What it may contain is checked by PuckDocument; turning it into
 * HTML is client/src/lib/popups, run in Node when it is published.
 *
 * @property int $id
 * @property int $workspace_id
 * @property string $name
 * @property PopupKind $kind
 * @property PopupStatus $status
 * @property array{root: array<string, mixed>, content: list<array<string, mixed>>} $data
 * @property array<string, mixed> $rules
 * @property string|null $published_html
 * @property string|null $published_css
 * @property array<string, mixed>|null $published_rules
 * @property PopupKind|null $published_kind
 * @property array{countdowns?: list<int>, goals?: list<int>}|null $published_refs
 * @property array{id: string, fields: list<array{id: string, type: string, label: string, required: bool, options: list<string>}>}|null $published_form the form's fields as published (FormSchema), null without one
 * @property list<array{family: string, url: string, weight: int}>|null $published_fonts the fonts of ours it loads on the site (Fonts::forSite)
 * @property string|null $published_hash
 * @property int $version
 * @property Carbon|null $published_at
 * @property int|null $published_by
 */
#[Fillable(['name', 'kind', 'data', 'rules'])]
class Popup extends Model
{
    /** @use HasFactory<PopupFactory> */
    use BelongsToWorkspace, HasFactory;

    /**
     * The components a pop-up may use: the keys of the Puck config in client/src/lib/popups/config.tsx.
     * Keep the two in step (the client's test reads this list).
     */
    public const COMPONENTS = ['Heading', 'Text', 'Button', 'Image', 'Spacer', 'Columns', 'Countdown', 'Goal', 'Form', 'EmailField', 'TextField', 'SelectField', 'CheckboxField', 'ConsentField'];

    /**
     * Display rules, as every pop-up has them: a missing key is its default.
     * trigger/pages/devices/frequency are PopupTrigger, PopupPages, PopupDevices, PopupFrequency.
     */
    public const DEFAULT_RULES = [
        'trigger' => 'delay',
        'delay' => 5,
        'scroll' => 50,
        'pages' => 'all',
        'paths' => [],
        'devices' => 'all',
        'frequency' => 'days',
        'frequency_days' => 7,
        'starts_at' => null,
        'ends_at' => null,
    ];

    /** An empty document: what a pop-up starts as when none is sent. */
    public const EMPTY = ['root' => ['props' => []], 'content' => []];

    protected $attributes = ['status' => 'draft'];

    /** Trimmed here: pop-up routes skip the TrimStrings middleware, which would trim the document too. */
    protected function name(): Attribute
    {
        return Attribute::make(set: fn (string $name) => trim($name));
    }

    /**
     * The document as sent, but without Puck's `zones` (always empty: PuckDocument refuses any),
     * so what is saved is `{root, content}` and reads back the same.
     *
     * @return Attribute<array<string, mixed>, array<string, mixed>>
     */
    protected function data(): Attribute
    {
        return Attribute::make(
            get: fn (?string $json) => $json === null ? self::EMPTY : json_decode($json, true),
            set: fn (array $doc) => json_encode(array_diff_key($doc, ['zones' => true]), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION),
        );
    }

    /**
     * Always every rule (defaults for what was never set); only known keys are stored.
     *
     * @return Attribute<array<string, mixed>, array<string, mixed>|null>
     */
    protected function rules(): Attribute
    {
        $complete = function (?array $rules) {
            $rules = [...self::DEFAULT_RULES, ...array_intersect_key($rules ?? [], self::DEFAULT_RULES)];
            // The pop-up routes keep "" (bootstrap/app.php): an empty date is no date.
            foreach (['starts_at', 'ends_at'] as $date) {
                $rules[$date] = filled($rules[$date]) ? $rules[$date] : null;
            }

            return $rules;
        };

        return Attribute::make(
            get: fn (?string $json) => $complete($json === null ? null : json_decode($json, true)),
            set: fn (?array $rules) => json_encode($complete($rules), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        );
    }

    /** What a publish ships: document, kind and rules. A different hash = unpublished changes. */
    public function draftHash(): string
    {
        return hash('sha256', json_encode([$this->data, $this->kind->value, $this->rules], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }

    /** Published, and the draft has changed since. */
    public function hasUnpublishedChanges(): bool
    {
        return $this->published_hash !== null && $this->published_hash !== $this->draftHash();
    }

    /**
     * Live pop-ups whose dates (as published) do not rule them out now.
     *
     * @param  Builder<Popup>  $query
     */
    public function scopeServable(Builder $query): void
    {
        $query->where('status', PopupStatus::Live)->whereNotNull('published_html');
    }

    /** Past the end date it was published with: the embed no longer shows it. */
    public function hasEnded(): bool
    {
        $end = $this->published_rules['ends_at'] ?? null;

        return $end !== null && strtotime($end) !== false && strtotime($end) <= time();
    }

    /** @return HasMany<PopupStat, $this> */
    public function stats(): HasMany
    {
        return $this->hasMany(PopupStat::class);
    }

    /** @return HasMany<FormSubmission, $this> */
    public function submissions(): HasMany
    {
        return $this->hasMany(FormSubmission::class);
    }

    /** @return BelongsTo<User, $this> */
    public function publisher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'published_by');
    }

    protected function casts(): array
    {
        return [
            'kind' => PopupKind::class,
            'status' => PopupStatus::class,
            'published_kind' => PopupKind::class,
            'published_rules' => 'array',
            'published_refs' => 'array',
            'published_form' => 'array',
            'published_fonts' => 'array',
            'published_at' => 'datetime',
            'version' => 'integer',
        ];
    }
}

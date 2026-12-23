<?php

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\TemplateFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * An email: MJML source, stored as written. The server never compiles or evaluates it;
 * the client assembles it (blocks, brand style, overlay) and compiles it in the browser.
 * `style_id` is the overlay it wears on top of the workspace's brand style, if any.
 * `variables` are its own values for `var(--name)`: they win over the styles' and reach the
 * blocks it includes (a CTA link set once, used by the email and its button block).
 * `utm` is its campaign tracking: utm_ parameters the render adds to every link.
 *
 * @property int $id
 * @property int $workspace_id
 * @property int|null $style_id
 * @property string $name
 * @property string|null $subject
 * @property string|null $preheader
 * @property string $mjml
 * @property list<array{name: string, value: string}> $variables
 * @property array<string, string> $utm
 */
#[Fillable(['name', 'subject', 'preheader', 'mjml', 'style_id', 'variables', 'utm'])]
class Template extends Model
{
    /** @use HasFactory<TemplateFactory> */
    use BelongsToWorkspace, HasFactory;

    public const UTM_KEYS = ['source', 'medium', 'campaign', 'term', 'content'];

    /**
     * Always a list of {name, value}, whatever was stored or sent: null is no variables, and
     * an emptied value (which arrives as null) is the empty string.
     *
     * @return Attribute<list<array{name: string, value: string}>, array<array-key, mixed>|null>
     */
    protected function variables(): Attribute
    {
        return Attribute::make(
            get: fn (?string $json) => $json === null ? [] : json_decode($json, true),
            set: fn (?array $list) => json_encode(array_values(array_map(
                fn (array $v) => ['name' => (string) $v['name'], 'value' => (string) ($v['value'] ?? '')],
                $list ?? [],
            )), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        );
    }

    /**
     * The utm_ parameters that have a value, by key (source, medium, campaign, term, content).
     *
     * @return Attribute<array<string, string>, array<string, mixed>|null>
     */
    protected function utm(): Attribute
    {
        return Attribute::make(
            get: fn (?string $json) => $json === null ? [] : json_decode($json, true),
            set: function (?array $utm) {
                $set = array_filter(array_map(fn ($v) => trim((string) $v), array_intersect_key($utm ?? [], array_flip(self::UTM_KEYS))), fn ($v) => $v !== '');

                return $set === [] ? null : json_encode($set, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            },
        );
    }

    /** @return BelongsTo<Style, $this> */
    public function style(): BelongsTo
    {
        return $this->belongsTo(Style::class);
    }
}

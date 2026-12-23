<?php

namespace App\Models;

use App\Enums\PopupKind;
use App\Enums\PopupStatus;
use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\PopupFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * A pop-up or bar for a client's website, built in the Puck editor. `data` is the Puck document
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
 */
#[Fillable(['name', 'kind', 'data'])]
class Popup extends Model
{
    /** @use HasFactory<PopupFactory> */
    use BelongsToWorkspace, HasFactory;

    /**
     * The components a pop-up may use: the keys of the Puck config in client/src/lib/popups/config.tsx.
     * Keep the two in step (the client's test reads this list).
     */
    public const COMPONENTS = ['Heading', 'Text', 'Button', 'Image', 'Spacer', 'Columns'];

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

    protected function casts(): array
    {
        return [
            'kind' => PopupKind::class,
            'status' => PopupStatus::class,
        ];
    }
}

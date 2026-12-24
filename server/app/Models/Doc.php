<?php

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\DocFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Spatie\Activitylog\Support\LogOptions;

/**
 * A page of a client's knowledge: brand voice, sending details, contacts, how-tos. The body is
 * Markdown, stored as written and never evaluated; the client renders it with raw HTML off.
 * Agents read it through the MCP server (`list-docs`, `read-doc`) and cannot write it.
 *
 * @property int $id
 * @property int $workspace_id
 * @property string $title
 * @property string $body
 * @property int|null $created_by
 * @property int|null $updated_by
 */
#[Fillable(['title', 'body'])]
class Doc extends Model
{
    /** @use HasFactory<DocFactory> */
    use BelongsToWorkspace, HasFactory;

    /** The longest body taken, in characters: a long handbook fits. */
    public const MAX_BODY = 100_000;

    protected $attributes = ['body' => ''];

    /** @return BelongsTo<User, $this> */
    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** @return BelongsTo<User, $this> */
    public function editor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    /** Create, rename and delete, like the builder's records; never the body. */
    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logOnly(['title'])->logOnlyDirty()->dontLogEmptyChanges();
    }
}

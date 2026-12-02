<?php

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\BlockFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * A reusable MJML fragment. Templates and other blocks pull it in by slug:
 * `<mj-include path="footer" />`. The slug is unique within the workspace and never
 * changes (renaming it would break every include).
 *
 * @property int $id
 * @property int $workspace_id
 * @property string $name
 * @property string $slug
 * @property string|null $description
 * @property string $mjml
 */
#[Fillable(['name', 'slug', 'description', 'mjml'])]
class Block extends Model
{
    /** @use HasFactory<BlockFactory> */
    use BelongsToWorkspace, HasFactory;

    public const SLUG_PATTERN = '/^[a-z0-9][a-z0-9_-]*$/';

    protected static function booted(): void
    {
        static::creating(function (Block $block) {
            $block->slug ??= self::uniqueSlug($block->workspace_id, $block->name);
        });
    }

    public static function uniqueSlug(int $workspaceId, string $name): string
    {
        $base = Str::limit(Str::slug($name) ?: 'block', 80, '');
        $slug = $base;
        for ($i = 2; self::where('workspace_id', $workspaceId)->where('slug', $slug)->exists(); $i++) {
            $slug = "{$base}-{$i}";
        }

        return $slug;
    }
}

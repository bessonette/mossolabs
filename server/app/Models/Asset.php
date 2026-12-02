<?php

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\AssetFactory;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;

/**
 * An image hosted for a workspace WHILE its emails are built. MJML refers to it by name
 * (`src="asset:hero.png"`) and never by URL. Two files are kept:
 *
 * - the clean original, served only through a signed link that lasts an hour (`cleanUrl()`):
 *   what the editor's preview and the zip download use;
 * - a copy with a band across the bottom (App\Services\ImageBander), served at a public,
 *   lasting URL (`publicUrl()`): what a server render (a test send, an agent's check) gets.
 *
 * So nothing sent to real recipients can lean on us for images: the only URL that lasts is
 * visibly marked. Exports rewrite `asset:` to `workspaces.image_base_url` instead.
 *
 * @property int $id
 * @property int $workspace_id
 * @property string $name
 * @property string $public_id
 * @property string $mime
 * @property int $size
 * @property int $width
 * @property int $height
 */
class Asset extends Model
{
    /** @use HasFactory<AssetFactory> */
    use BelongsToWorkspace, HasFactory;

    /** mime => extension. Raster only: an SVG can carry script. */
    public const TYPES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/gif' => 'gif', 'image/webp' => 'webp'];

    public const CLEAN_URL_MINUTES = 60;

    protected $guarded = [];

    protected static function booted(): void
    {
        static::deleted(fn (Asset $asset) => self::disk()->deleteDirectory($asset->directory()));
    }

    public static function disk(): Filesystem
    {
        return Storage::disk(config('builder.assets_disk'));
    }

    public static function workspaceDirectory(int $workspaceId): string
    {
        return config('builder.assets_prefix')."/$workspaceId";
    }

    public function directory(): string
    {
        return self::workspaceDirectory($this->workspace_id)."/{$this->public_id}";
    }

    public function path(string $variant): string
    {
        return $this->directory()."/$variant.".self::TYPES[$this->mime];
    }

    /**
     * When a clean link made now stops working: an hour on, rounded up to ten minutes, so
     * the link is the same for every request in that window and a browser keeps its cache.
     */
    public static function cleanUrlExpiry(): Carbon
    {
        return now()->addMinutes(self::CLEAN_URL_MINUTES)->ceilMinutes(10);
    }

    public function cleanUrl(): string
    {
        return URL::temporarySignedRoute('assets.clean', self::cleanUrlExpiry(), ['asset' => $this->id, 'v' => $this->public_id]);
    }

    public function publicUrl(): string
    {
        return route('assets.public', ['publicId' => $this->public_id, 'name' => $this->name]);
    }
}

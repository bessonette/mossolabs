<?php

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\FontFactory;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * A client's own font file, uploaded by a manager who confirmed the agency holds a licence for
 * it. Kept on the assets disk with a WOFF2 copy made on the queue (MakeWebFont); served to sites
 * at /f/{public_id}.woff2, or the original's /f/{public_id}.{format} until the copy is there (a
 * pop-up names it by its family, `Mosso F{id}`), and drawn in email images (a look names it `u:{id}`).
 *
 * @property int $id
 * @property int $workspace_id
 * @property string $name
 * @property int $weight
 * @property string $format ttf or otf
 * @property int $size
 * @property int|null $web_size the WOFF2 copy's size, null until MakeWebFont has made it
 * @property string $public_id
 * @property int|null $licence_confirmed_by
 * @property Carbon $licence_confirmed_at
 */
#[Fillable(['name', 'weight'])]
class Font extends Model
{
    /** @use HasFactory<FontFactory> */
    use BelongsToWorkspace, HasFactory;

    /** The most fonts a client holds, and the largest file. */
    public const MAX_PER_WORKSPACE = 20;

    public const MAX_KB = 2048;

    public const FORMATS = ['ttf' => 'font/ttf', 'otf' => 'font/otf'];

    /**
     * Where it is used (FontUsage), set by the controller for the resource.
     *
     * @var array{popups: list<array{id: int, name: string, live: bool}>, countdowns: list<array{id: int, name: string}>, goals: list<array{id: int, name: string}>}
     */
    public array $usedBy = ['popups' => [], 'countdowns' => [], 'goals' => []];

    protected static function booted(): void
    {
        static::creating(fn (Font $font) => $font->public_id ??= Str::lower(Str::random(24)));
        static::deleted(fn (Font $font) => self::disk()->delete([$font->path(), $font->webPath()]));
    }

    public static function disk(): Filesystem
    {
        return Storage::disk(config('builder.assets_disk'));
    }

    public function path(): string
    {
        return Asset::workspaceDirectory($this->workspace_id)."/fonts/{$this->public_id}.{$this->format}";
    }

    /** How a pop-up's CSS names it. */
    public function family(): string
    {
        return "Mosso F{$this->id}";
    }

    /** How an email image's look names it. */
    public function key(): string
    {
        return "u:{$this->id}";
    }

    /** Where its WOFF2 copy is kept. */
    public function webPath(): string
    {
        return Asset::workspaceDirectory($this->workspace_id)."/fonts/{$this->public_id}.woff2";
    }

    /** Where sites load it: the WOFF2 copy once there is one, else the original. */
    public function url(): string
    {
        return route('font.file', [$this->public_id, $this->web_size !== null ? 'woff2' : $this->format]);
    }

    /** @return BelongsTo<User, $this> */
    public function confirmedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'licence_confirmed_by');
    }

    protected function casts(): array
    {
        return ['weight' => 'integer', 'size' => 'integer', 'web_size' => 'integer', 'licence_confirmed_at' => 'datetime'];
    }
}

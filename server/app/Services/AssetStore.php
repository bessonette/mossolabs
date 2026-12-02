<?php

namespace App\Services;

use App\Models\Asset;
use App\Models\Workspace;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Puts an uploaded image into a workspace: the clean original and its banded public copy.
 * Used by the HTTP API and by the agent upload route, so both apply the same naming,
 * quota and replace rules.
 */
class AssetStore
{
    public function __construct(private ImageBander $bander) {}

    /** `hero image.PNG` + image/png -> `hero-image.png`. The extension follows the real type. */
    public static function nameFor(string $wanted, string $mime): string
    {
        $base = Str::limit(Str::slug(pathinfo($wanted, PATHINFO_FILENAME)) ?: 'image', 90, '');

        return $base.'.'.Asset::TYPES[$mime];
    }

    public function store(Workspace $workspace, UploadedFile $file, ?string $name = null, bool $replace = false): Asset
    {
        $bytes = $file->getContent();
        $mime = $file->getMimeType();
        [$width, $height] = getimagesizefromstring($bytes) ?: throw ValidationException::withMessages(['file' => 'The image could not be read.']);
        $name = self::nameFor($name ?: $file->getClientOriginalName(), $mime);

        return DB::transaction(function () use ($workspace, $bytes, $mime, $width, $height, $name, $replace) {
            // One upload at a time per workspace: the name check and the quota are read-then-write.
            Workspace::whereKey($workspace->id)->lockForUpdate()->first();

            $existing = $workspace->assets()->where('name', $name)->first();
            if ($existing && ! $replace) {
                throw ValidationException::withMessages(['name' => "An image named $name already exists. Replace it, or use another name."]);
            }

            $used = (int) $workspace->assets()->when($existing, fn ($q) => $q->whereKeyNot($existing->id))->sum('size');
            $quota = config('builder.asset_quota_mb') * 1024 * 1024;
            if ($used + strlen($bytes) > $quota) {
                $left = max(0, round(($quota - $used) / 1048576, 1));
                throw ValidationException::withMessages(['file' => 'This workspace holds '.config('builder.asset_quota_mb')." MB of images and has $left MB left. Delete some first."]);
            }

            $existing?->delete(); // also removes its files

            $asset = $workspace->assets()->make([
                'name' => $name,
                'public_id' => Str::random(40),
                'mime' => $mime,
                'size' => strlen($bytes),
                'width' => $width,
                'height' => $height,
            ]);
            Asset::disk()->put($asset->path('clean'), $bytes);
            Asset::disk()->put($asset->path('public'), $this->bander->band($bytes, $mime));
            $asset->save();

            return $asset;
        });
    }
}

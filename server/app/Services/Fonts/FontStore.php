<?php

namespace App\Services\Fonts;

use App\Jobs\MakeWebFont;
use App\Models\Font;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Keeps a client's font file: checks it is a font GD can draw with (the extension says nothing),
 * records who confirmed the licence and when, and puts it on the assets disk. Its WOFF2 copy for
 * websites is made on the queue once the upload is saved (MakeWebFont).
 */
class FontStore
{
    /** The first four bytes of a TrueType or OpenType file. */
    private const MAGIC = ["\x00\x01\x00\x00" => 'ttf', 'true' => 'ttf', 'OTTO' => 'otf'];

    public function store(Workspace $workspace, UploadedFile $file, string $name, int $weight, User $by): Font
    {
        $bytes = (string) file_get_contents($file->getRealPath());
        $format = self::MAGIC[substr($bytes, 0, 4)] ?? null;
        if ($format === null || ! $this->drawable($file->getRealPath())) {
            throw ValidationException::withMessages(['file' => 'This is not a font file we can use. Upload a TTF or OTF file.']);
        }

        return DB::transaction(function () use ($workspace, $bytes, $format, $name, $weight, $by) {
            // Counted under a lock on the client, so two uploads at once cannot both take the last place.
            Workspace::whereKey($workspace->id)->lockForUpdate()->first();
            if ($workspace->fonts()->count() >= Font::MAX_PER_WORKSPACE) {
                throw ValidationException::withMessages(['file' => 'This client has '.Font::MAX_PER_WORKSPACE.' fonts, the most it can hold. Delete one first.']);
            }
            $font = new Font(['name' => $name, 'weight' => $weight]);
            $font->forceFill([
                'workspace_id' => $workspace->id,
                'format' => $format,
                'size' => strlen($bytes),
                'licence_confirmed_by' => $by->id,
                'licence_confirmed_at' => now(),
            ])->save();
            Font::disk()->put($font->path(), $bytes);
            MakeWebFont::dispatch($font)->afterCommit();

            return $font;
        });
    }

    /** Whether FreeType reads it and can measure text with it. */
    private function drawable(string $path): bool
    {
        $box = @imagettfbbox(20, 0, $path, 'Ag');

        return is_array($box) && $box[2] > $box[0];
    }
}

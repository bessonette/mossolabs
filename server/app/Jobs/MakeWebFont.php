<?php

namespace App\Jobs;

use App\Models\Font;
use App\Services\Fonts\WebFont;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use RuntimeException;

/**
 * Makes an upload's WOFF2 copy for websites. Until it is there (or if it cannot be made), sites
 * get the original TTF or OTF: nothing waits on this, and a failure only costs file size.
 */
class MakeWebFont implements ShouldBeUnique, ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    /** A font deleted before the job runs needs nothing. */
    public bool $deleteWhenMissingModels = true;

    public int $timeout = WebFont::TIMEOUT + 30;

    public int $tries = 1;

    public function __construct(public Font $font) {}

    public function uniqueId(): string
    {
        return (string) $this->font->id;
    }

    public function handle(WebFont $webFont): void
    {
        if ($this->font->web_size !== null) {
            return;
        }
        $bytes = Font::disk()->get($this->font->path());
        if ($bytes === null) {
            return;
        }
        try {
            $woff2 = $webFont->convert($bytes);
        } catch (RuntimeException $e) {
            Log::warning("Font {$this->font->id}: {$e->getMessage()}");

            return;
        }
        Font::disk()->put($this->font->webPath(), $woff2);
        // Not a change anyone made: no activity, no timestamps moved.
        $this->font->forceFill(['web_size' => strlen($woff2)])->saveQuietly();
    }
}

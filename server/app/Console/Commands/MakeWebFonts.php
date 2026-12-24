<?php

namespace App\Console\Commands;

use App\Jobs\MakeWebFont;
use App\Models\Font;
use Illuminate\Console\Command;

/**
 * Queues the WOFF2 copy of every upload that has none: those uploaded before copies were made,
 * or whose conversion failed. Safe to run again: a font with a copy is left alone.
 */
class MakeWebFonts extends Command
{
    protected $signature = 'fonts:web';

    protected $description = 'Queue WOFF2 copies of uploaded fonts that have none';

    public function handle(): int
    {
        $count = 0;
        Font::whereNull('web_size')->orderBy('id')->each(function (Font $font) use (&$count) {
            MakeWebFont::dispatch($font);
            $count++;
        });
        $this->info("Queued {$count} ".($count === 1 ? 'font' : 'fonts').'.');

        return self::SUCCESS;
    }
}

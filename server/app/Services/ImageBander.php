<?php

namespace App\Services;

use GdImage;
use RuntimeException;

/**
 * Makes the public copy of a hosted image: the same picture, same size and type, with a
 * solid band across the bottom saying it is a preview. The band is the point. It lets a
 * client approve the layout and the photo from a test send, and makes the image impossible
 * to ship by mistake, so the public URL is no use as production hosting.
 *
 * An animated GIF becomes its first frame (GD reads one).
 */
class ImageBander
{
    public const LABEL = 'PREVIEW IMAGE - HOSTED BY MOSSO LABS';

    private const SHORT_LABELS = ['PREVIEW - MOSSO LABS', 'PREVIEW'];

    /** Returns the banded image's bytes, encoded as $mime. */
    public function band(string $bytes, string $mime): string
    {
        $image = @imagecreatefromstring($bytes) ?: throw new RuntimeException('The image could not be read.');
        imagepalettetotruecolor($image);
        imagealphablending($image, true);
        imagesavealpha($image, true);

        $this->drawBand($image);

        ob_start();
        match ($mime) {
            'image/jpeg' => imagejpeg($image, null, 88),
            'image/png' => imagepng($image),
            'image/gif' => imagegif($image),
            'image/webp' => imagewebp($image, null, 88),
            default => throw new RuntimeException("Unsupported image type: $mime"),
        };

        return (string) ob_get_clean();
    }

    /** How tall the band is on an image $height pixels tall. */
    public static function bandHeight(int $height): int
    {
        return min($height, max(20, min(64, (int) round($height * 0.12))));
    }

    /** Draws the band across the bottom of $image (a countdown GIF's frames get it too). */
    public function drawBand(GdImage $image): void
    {
        $width = imagesx($image);
        $height = imagesy($image);
        $bandHeight = self::bandHeight($height);
        $top = $height - $bandHeight;

        imagefilledrectangle($image, 0, $top, $width, $height, imagecolorallocate($image, 0x16, 0x17, 0x1A));

        // GD's built-in font is a 9x15 bitmap: draw it small, then scale it up in whole steps
        // (no font file to ship, crisp at any size). Use the longest label that fits.
        foreach ([self::LABEL, ...self::SHORT_LABELS] as $label) {
            $textWidth = strlen($label) * imagefontwidth(5);
            $scale = (int) min(floor(($bandHeight - 4) / imagefontheight(5)), floor(($width - 8) / $textWidth));
            if ($scale >= 1) {
                $this->drawLabel($image, $label, $scale, $width, $top, $bandHeight);
                break;
            }
        }
    }

    private function drawLabel(GdImage $image, string $label, int $scale, int $width, int $top, int $bandHeight): void
    {
        $w = strlen($label) * imagefontwidth(5);
        $h = imagefontheight(5);
        $text = imagecreatetruecolor($w, $h);
        imagefill($text, 0, 0, imagecolorallocate($text, 0x16, 0x17, 0x1A));
        imagestring($text, 5, 0, 0, $label, imagecolorallocate($text, 0xFF, 0xFF, 0xFF));

        imagecopyresized(
            $image, $text,
            (int) (($width - $w * $scale) / 2), $top + (int) (($bandHeight - $h * $scale) / 2), 0, 0,
            $w * $scale, $h * $scale, $w, $h,
        );
    }
}

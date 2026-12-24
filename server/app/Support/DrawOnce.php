<?php

namespace App\Support;

use Closure;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Support\Facades\Cache;

/**
 * An image drawn once and shared: the email images (countdown GIFs, goal PNGs) are fetched by
 * every reader of a send at once, and a drawing costs up to a few hundred milliseconds. The first
 * request to miss takes a lock and draws; the others wait for its copy instead of drawing their
 * own (without the lock, every request in those milliseconds would draw).
 */
final class DrawOnce
{
    /**
     * How long a request waits for another's drawing before it draws one itself (a drawing takes
     * well under a second), and how long a drawing may hold the lock before it is presumed stuck.
     */
    private const WAIT = 2;

    private const HOLD = 10;

    /**
     * A key part naming a record as it is stored now: every column but the timestamps, hashed. A
     * save that changes what an image is drawn from gives a new key, so a drawing of the old values
     * that finishes after the save is kept where no one asks (`updated_at` alone could not tell two
     * saves in the same second apart).
     *
     * @param  array<string, mixed>  $attributes  the model's raw attributes (`getAttributes()`, or
     *                                            `getRawOriginal()` for the values before a save)
     */
    public static function fingerprint(array $attributes): string
    {
        unset($attributes['created_at'], $attributes['updated_at']);
        ksort($attributes);

        return substr(md5(json_encode($attributes, JSON_THROW_ON_ERROR)), 0, 16);
    }

    /**
     * The bytes kept under `$key`, drawn by `$draw` when there are none.
     *
     * @param  Closure(): string  $draw
     */
    public static function remember(string $key, int $ttl, Closure $draw): string
    {
        $kept = Cache::get($key);
        if (is_string($kept)) {
            return base64_decode($kept);
        }

        try {
            return Cache::lock("{$key}:drawing", self::HOLD)->block(self::WAIT, function () use ($key, $ttl, $draw): string {
                // Drawn by the request this one waited for.
                $kept = Cache::get($key);
                if (is_string($kept)) {
                    return base64_decode($kept);
                }
                $bytes = $draw();
                Cache::put($key, base64_encode($bytes), $ttl);

                return $bytes;
            });
        } catch (LockTimeoutException) {
            // The drawing it waited for is stuck: draw here and keep it, so the requests after this
            // one find a copy instead of each waiting out the lock.
            $bytes = $draw();
            Cache::put($key, base64_encode($bytes), $ttl);

            return $bytes;
        }
    }
}

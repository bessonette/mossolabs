<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * Whether a visitor is new today for something that is billed per view (a pop-up's view, a
 * countdown image's open). A visitor is an IPv4 address, or the IPv6 /64 it is in, which one
 * machine usually holds whole, so sending fake views from one machine costs the client nothing
 * past the first. The address is never stored: a hash with a salt that changes every day, kept
 * in the cache until the day is over.
 *
 * Mail clients that fetch images through a proxy (Gmail, Apple Mail) send many readers from
 * few addresses, so email opens count low here: the error is in the client's favour.
 */
class Visitors
{
    /**
     * Whether this visitor has not been counted for $item today (and now is). Null: no address,
     * always new. $v6Prefix: how much of an IPv6 address is one visitor (64 bits by default; an
     * email open, whose URL anyone with the email can request, uses 48).
     */
    public function firstToday(?string $ip, string $item, int $v6Prefix = 64): bool
    {
        if ($ip === null) {
            return true;
        }
        $day = now()->utc()->toDateString();
        $salt = Cache::remember("views:salt:$day", now()->addDays(2), fn () => Str::random(40));
        $key = 'views:seen:'.$day.':'.substr(hash_hmac('sha256', self::visitor($ip, $v6Prefix).'|'.$item, $salt), 0, 40);

        // Atomic: of two requests at once, one wins. Gone once the day is over.
        return Cache::add($key, 1, now()->utc()->endOfDay()->addHour());
    }

    /** Who a visitor is, for the dedupe: an IPv4 address, or the /64 (or /$v6Prefix, in whole bytes) an IPv6 one is in. */
    public static function visitor(string $ip, int $v6Prefix = 64): string
    {
        $bytes = @inet_pton($ip);
        if ($bytes === false || strlen($bytes) !== 16) {
            return $ip;
        }
        // IPv4 written as IPv6 (::ffff:a.b.c.d) is one IPv4 address, not a /64.
        if (str_starts_with($bytes, str_repeat("\0", 10)."\xff\xff")) {
            return inet_ntop(substr($bytes, 12));
        }

        $bytesKept = intdiv(max(8, min(128, $v6Prefix)), 8);

        return bin2hex(substr($bytes, 0, $bytesKept)).'::/'.($bytesKept * 8);
    }
}

<?php

namespace Tests\Feature\Popups;

use App\Support\DrawOnce;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class DrawOnceTest extends TestCase
{
    public function test_it_draws_once_and_keeps_the_copy(): void
    {
        $draws = 0;
        $draw = function () use (&$draws) {
            $draws++;

            return "\x89PNG bytes";
        };

        $this->assertSame("\x89PNG bytes", DrawOnce::remember('image:1', 60, $draw));
        $this->assertSame("\x89PNG bytes", DrawOnce::remember('image:1', 60, $draw));
        $this->assertSame(1, $draws);
    }

    public function test_a_stuck_drawing_is_waited_out_once(): void
    {
        // Another request holds the lock and never finishes.
        $this->assertTrue(Cache::lock('image:2:drawing', 10)->get());
        $draws = 0;
        $draw = function () use (&$draws) {
            $draws++;

            return 'bytes';
        };

        $started = microtime(true);
        $this->assertSame('bytes', DrawOnce::remember('image:2', 60, $draw));
        $this->assertLessThan(5, microtime(true) - $started);
        // Drawn here and kept: the next request finds it without waiting.
        $started = microtime(true);
        $this->assertSame('bytes', DrawOnce::remember('image:2', 60, $draw));
        $this->assertLessThan(0.5, microtime(true) - $started);
        $this->assertSame(1, $draws);
    }

    public function test_the_fingerprint_ignores_timestamps_and_order(): void
    {
        $this->assertSame(
            DrawOnce::fingerprint(['id' => 1, 'current' => 40, 'updated_at' => '2026-12-24 12:00:00']),
            DrawOnce::fingerprint(['current' => 40, 'id' => 1, 'updated_at' => '2026-12-24 12:00:01']),
        );
        $this->assertNotSame(DrawOnce::fingerprint(['current' => 40]), DrawOnce::fingerprint(['current' => 48]));
    }
}

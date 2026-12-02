<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // Links the API hands out (reset, invites) are asserted against this.
        config(['app.frontend_url' => 'https://app.mossolabs.test']);
    }
}

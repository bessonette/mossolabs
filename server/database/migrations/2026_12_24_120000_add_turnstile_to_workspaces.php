<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cloudflare Turnstile on a client's sign-up forms, with the client's own widget: its site key
 * (public, sent to the page) and its secret (encrypted, never returned).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('workspaces', function (Blueprint $table) {
            $table->string('turnstile_site_key', 100)->nullable();
            $table->text('turnstile_secret')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('workspaces', function (Blueprint $table) {
            $table->dropColumn(['turnstile_site_key', 'turnstile_secret']);
        });
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Publishing pop-ups to a client's website.
 * - popups.rules: when and where the draft shows (trigger, pages, devices, frequency, dates).
 * - popups.published_*: the snapshot the embed serves, rendered when a manager publishes;
 *   editing the draft never changes it. `version` counts publishes.
 * - workspaces.embed_key: the public id in the client's snippet; embed_domains: the sites
 *   (hostnames) allowed to load it.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('popups', function (Blueprint $table) {
            $table->json('rules')->nullable();
            $table->longText('published_html')->nullable();
            $table->longText('published_css')->nullable();
            $table->json('published_rules')->nullable();
            $table->string('published_kind')->nullable();
            $table->string('published_hash', 64)->nullable();
            $table->unsignedInteger('version')->default(0);
            $table->timestamp('published_at')->nullable();
            $table->foreignId('published_by')->nullable()->constrained('users')->nullOnDelete();
            $table->index(['workspace_id', 'status']);
        });

        Schema::table('workspaces', function (Blueprint $table) {
            $table->string('embed_key', 32)->nullable()->unique();
            $table->json('embed_domains')->nullable();
        });

        foreach (DB::table('workspaces')->whereNull('embed_key')->pluck('id') as $id) {
            DB::table('workspaces')->where('id', $id)->update(['embed_key' => Str::lower(Str::random(24))]);
        }
    }

    public function down(): void
    {
        Schema::table('workspaces', function (Blueprint $table) {
            $table->dropUnique(['embed_key']);
            $table->dropColumn(['embed_key', 'embed_domains']);
        });
        Schema::table('popups', function (Blueprint $table) {
            $table->dropIndex(['workspace_id', 'status']);
            $table->dropConstrainedForeignId('published_by');
            $table->dropColumn(['rules', 'published_html', 'published_css', 'published_rules', 'published_kind', 'published_hash', 'version', 'published_at']);
        });
    }
};

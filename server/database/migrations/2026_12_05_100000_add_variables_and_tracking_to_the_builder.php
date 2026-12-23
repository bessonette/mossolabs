<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * - templates.variables: the email's own variables. [{name: "cta-url", value: "https://…"}]
 *   is var(--cta-url) in the email and in every block it includes. Null means none.
 * - templates.utm: campaign tracking added to the email's links ({source, medium, campaign,
 *   term, content}; set keys only). Null means none.
 * - workspaces.preview_data: sample values for ESP tags, shown in previews only
 *   ([{tag: "{{ first_name }}", value: "Ada"}]). A workspace is one client, so one ESP.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('templates', function (Blueprint $table) {
            $table->json('variables')->nullable();
            $table->json('utm')->nullable();
        });
        Schema::table('workspaces', function (Blueprint $table) {
            $table->json('preview_data')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('templates', function (Blueprint $table) {
            $table->dropColumn(['variables', 'utm']);
        });
        Schema::table('workspaces', function (Blueprint $table) {
            $table->dropColumn('preview_data');
        });
    }
};

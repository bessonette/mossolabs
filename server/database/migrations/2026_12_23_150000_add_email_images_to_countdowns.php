<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Countdowns in emails: a slug for MJML (`countdown:slug`), a random public id for the image's
 * URL (/c/{public_id}.gif), the image's look, and opens a day.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('countdowns', function (Blueprint $table) {
            $table->string('slug', 100)->nullable();
            $table->string('public_id', 32)->nullable();
            $table->json('gif')->nullable();
        });

        // Countdowns made before this: a slug from the name, unique in the workspace.
        $taken = [];
        foreach (DB::table('countdowns')->orderBy('id')->get(['id', 'workspace_id', 'name']) as $row) {
            $base = rtrim(Str::limit(Str::slug($row->name) ?: 'countdown', 80, ''), '-');
            $slug = $base;
            for ($i = 2; isset($taken[$row->workspace_id][$slug]); $i++) {
                $slug = "{$base}-{$i}";
            }
            $taken[$row->workspace_id][$slug] = true;
            DB::table('countdowns')->where('id', $row->id)->update(['slug' => $slug, 'public_id' => Str::lower(Str::random(24))]);
        }

        Schema::table('countdowns', function (Blueprint $table) {
            $table->unique(['workspace_id', 'slug']);
            $table->unique('public_id');
        });

        Schema::create('countdown_stats', function (Blueprint $table) {
            $table->id();
            $table->foreignId('countdown_id')->constrained()->cascadeOnDelete();
            $table->date('day');
            $table->unsignedInteger('opens')->default(0);
            $table->unique(['countdown_id', 'day']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('countdown_stats');
        Schema::table('countdowns', function (Blueprint $table) {
            $table->dropUnique(['workspace_id', 'slug']);
            $table->dropUnique(['public_id']);
            $table->dropColumn(['slug', 'public_id', 'gif']);
        });
    }
};

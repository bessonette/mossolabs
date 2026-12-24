<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A client's own font files (TTF or OTF), uploaded by a manager who confirms the agency holds a
 * licence for them: used on its website's pop-ups (served at /f/{public_id}.{format}) and in its
 * email images. And the fonts a published pop-up loads.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('fonts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('name', 80);
            $table->unsignedSmallInteger('weight')->default(400);
            $table->string('format', 8);
            $table->unsignedInteger('size');
            $table->string('public_id', 32)->unique();
            $table->foreignId('licence_confirmed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('licence_confirmed_at');
            $table->timestamps();
            $table->unique(['workspace_id', 'name', 'weight']);
        });

        Schema::table('popups', function (Blueprint $table) {
            $table->json('published_fonts')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('popups', function (Blueprint $table) {
            $table->dropColumn('published_fonts');
        });
        Schema::dropIfExists('fonts');
    }
};

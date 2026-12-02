<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Images a workspace's emails use while they are being built. `name` is what MJML refers
 * to (`asset:hero.png`), unique in the workspace. `public_id` is the unguessable part of
 * the public (banded) URL and of the storage folder; it changes when the file is replaced.
 * `workspaces.image_base_url` is where the client really hosts images: exports point there.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('public_id', 40)->unique();
            $table->string('mime');
            $table->unsignedInteger('size');
            $table->unsignedInteger('width');
            $table->unsignedInteger('height');
            $table->timestamps();
            $table->unique(['workspace_id', 'name']);
        });

        Schema::table('workspaces', function (Blueprint $table) {
            $table->string('image_base_url', 500)->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('assets');
        Schema::table('workspaces', fn (Blueprint $table) => $table->dropColumn('image_base_url'));
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The email builder, all owned by a workspace:
 * - styles: the workspace's brand style (is_base, exactly one) and its overlays;
 * - blocks: reusable MJML fragments, included by `slug`;
 * - templates: the emails. `style_id` is the overlay a template wears (null = brand only).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('styles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->boolean('is_base')->default(false);
            $table->json('settings');
            $table->text('css')->nullable();
            $table->timestamps();
            $table->index(['workspace_id', 'is_base']);
        });

        Schema::create('blocks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('slug');
            $table->string('description')->nullable();
            $table->longText('mjml');
            $table->timestamps();
            $table->unique(['workspace_id', 'slug']);
        });

        Schema::create('templates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignId('style_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name');
            $table->string('subject')->nullable();
            $table->string('preheader')->nullable();
            $table->longText('mjml');
            $table->timestamps();
            $table->index(['workspace_id', 'updated_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('templates');
        Schema::dropIfExists('blocks');
        Schema::dropIfExists('styles');
    }
};

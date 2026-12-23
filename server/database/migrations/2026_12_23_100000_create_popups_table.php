<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Pop-ups and bars for a client's website, owned by a workspace. `data` is the Puck document
 * (JSON, stored as sent, never evaluated by PHP). `kind` is how it sits on the page; `status`
 * only leaves `draft` by publishing (phase 2).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('popups', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('kind');
            $table->string('status')->default('draft');
            $table->json('data');
            $table->timestamps();
            $table->index(['workspace_id', 'updated_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('popups');
    }
};

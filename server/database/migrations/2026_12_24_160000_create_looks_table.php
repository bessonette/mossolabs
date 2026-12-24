<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A client's saved looks: a countdown's style, named, to copy onto a pop-up's countdown or a
 * countdown's email image. Copied, not linked: changing a look changes nothing already styled.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('looks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 20);
            $table->string('name', 80);
            $table->json('settings');
            $table->timestamps();

            $table->unique(['workspace_id', 'kind', 'name']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('looks');
    }
};

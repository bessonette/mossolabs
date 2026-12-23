<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Live elements: data a pop-up shows that changes without a publish. A published
        // pop-up holds only a placeholder; the embed config sends their values as they are now.
        Schema::create('countdowns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('mode');                         // CountdownMode
            $table->timestamp('ends_at')->nullable();       // deadline
            $table->string('timezone', 64)->default('UTC'); // what ends_at was entered in, for editing
            $table->unsignedInteger('duration')->nullable(); // evergreen: seconds from a visitor's first view
            $table->string('after');                        // CountdownAfter
            $table->string('ended_text')->nullable();
            $table->timestamps();
        });

        Schema::create('goals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->unsignedBigInteger('current')->default(0);
            $table->unsignedBigInteger('target');
            $table->string('format');                       // GoalFormat
            $table->string('currency', 3)->nullable();
            $table->timestamps();
        });

        // The live elements the published snapshot uses: {countdowns: [ids], goals: [ids]}.
        Schema::table('popups', function (Blueprint $table) {
            $table->json('published_refs')->nullable()->after('published_kind');
        });
    }

    public function down(): void
    {
        Schema::table('popups', fn (Blueprint $table) => $table->dropColumn('published_refs'));
        Schema::dropIfExists('goals');
        Schema::dropIfExists('countdowns');
    }
};

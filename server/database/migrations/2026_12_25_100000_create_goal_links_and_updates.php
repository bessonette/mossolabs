<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A private link a client uses to change a goal's numbers without an account (GoalLink).
        Schema::create('goal_links', function (Blueprint $table) {
            $table->id();
            $table->foreignId('goal_id')->constrained()->cascadeOnDelete();
            $table->string('name', 80);                    // who it is for, e.g. "Food bank office"
            $table->char('token_hash', 64)->unique();      // sha256 of the secret; the secret is never stored
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('last_used_at')->nullable();
            $table->timestamps();
        });

        // Each change made through a link, or a restore in the app: what the numbers were and became.
        Schema::create('goal_updates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('goal_id')->constrained()->cascadeOnDelete();
            $table->foreignId('goal_link_id')->nullable()->constrained()->nullOnDelete();
            $table->string('link_name', 80)->nullable();   // kept after the link is turned off
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->unsignedBigInteger('current_before');
            $table->unsignedBigInteger('current_after');
            $table->unsignedBigInteger('supporters_before')->nullable();
            $table->unsignedBigInteger('supporters_after')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->index(['goal_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('goal_updates');
        Schema::dropIfExists('goal_links');
    }
};

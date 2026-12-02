<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * What staff give an agency outside Stripe: a plan (a comped account, a custom deal, a
 * longer trial) and/or raised limits, until `ends_at` (null = until revoked).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('agency_grants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
            $table->string('plan')->nullable();
            $table->json('limits')->nullable();
            $table->string('note');
            $table->timestamp('ends_at')->nullable();
            $table->timestamp('revoked_at')->nullable();
            $table->foreignId('granted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['agency_id', 'revoked_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('agency_grants');
    }
};

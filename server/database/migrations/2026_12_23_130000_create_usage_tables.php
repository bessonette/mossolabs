<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The meter: what an agency used per day (UTC), whatever happens to the pop-up, the
        // email or the client it came from. Only Usage::add writes it. A month is billed on
        // the terms of each day, not of the day it is billed: `billable` is what was used on a
        // paid subscription (not the trial, not a comped plan), `included` the month's
        // allowance that day (null: unlimited).
        Schema::create('agency_usage', function (Blueprint $table) {
            $table->id();
            $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
            $table->string('meter', 32);
            $table->date('day');
            $table->unsignedBigInteger('quantity')->default(0);
            $table->unsignedBigInteger('billable')->default(0);
            $table->unsignedBigInteger('included')->nullable();

            $table->unique(['agency_id', 'meter', 'day']);
        });

        // One row per agency, meter and month that went over its allowance: what was charged,
        // or why not. Written by UsageBiller; staff release or waive what it held.
        Schema::create('usage_invoices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
            $table->string('meter', 32);
            $table->string('period', 7); // YYYY-MM
            $table->string('plan')->nullable();
            $table->unsignedBigInteger('used');
            $table->unsignedBigInteger('included');
            $table->unsignedBigInteger('overage');
            $table->unsignedInteger('units');
            $table->unsignedInteger('amount'); // cents, from config: Stripe's price is what is charged
            $table->string('currency', 3);
            $table->string('status');
            $table->string('stripe_invoice_id')->nullable();
            $table->text('note')->nullable();
            $table->foreignId('decided_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('decided_at')->nullable();
            $table->timestamps();

            $table->unique(['agency_id', 'meter', 'period']);
            $table->index('status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('usage_invoices');
        Schema::dropIfExists('agency_usage');
    }
};

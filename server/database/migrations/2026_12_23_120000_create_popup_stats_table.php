<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * What visitors did with a published pop-up, one row per pop-up per day (UTC). The embed
     * script's events add to it directly (PopupStats::record); no raw events are kept. The
     * workspace is here too so a client's or an agency's views add up without a join to popups.
     */
    public function up(): void
    {
        Schema::create('popup_stats', function (Blueprint $table) {
            $table->id();
            $table->foreignId('popup_id')->constrained()->cascadeOnDelete();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->date('day');
            $table->unsignedInteger('views')->default(0);
            $table->unsignedInteger('clicks')->default(0);
            $table->unsignedInteger('closes')->default(0);

            $table->unique(['popup_id', 'day']);
            $table->index(['workspace_id', 'day']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('popup_stats');
    }
};

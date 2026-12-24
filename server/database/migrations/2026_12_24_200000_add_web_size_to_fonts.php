<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The upload's WOFF2 copy for websites, made on the queue (MakeWebFont): its size, or null
        // while there is none (sites get the original file until then).
        Schema::table('fonts', fn (Blueprint $table) => $table->unsignedInteger('web_size')->nullable()->after('size'));
    }

    public function down(): void
    {
        Schema::table('fonts', fn (Blueprint $table) => $table->dropColumn('web_size'));
    }
};

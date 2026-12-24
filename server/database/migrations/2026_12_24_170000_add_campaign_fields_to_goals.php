<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A goal as a campaign has it: where the thermometer starts (`start`), how many have given
 * (`supporters`), the marks along the way (`milestones`, [{amount, label}]) and the targets after
 * the first (`stretch`, ascending). All shown live, without a publish.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('goals', function (Blueprint $table) {
            $table->unsignedBigInteger('start')->default(0)->after('target');
            $table->unsignedBigInteger('supporters')->nullable()->after('start');
            $table->json('milestones')->nullable()->after('supporters');
            $table->json('stretch')->nullable()->after('milestones');
        });
    }

    public function down(): void
    {
        Schema::table('goals', function (Blueprint $table) {
            $table->dropColumn(['start', 'supporters', 'milestones', 'stretch']);
        });
    }
};

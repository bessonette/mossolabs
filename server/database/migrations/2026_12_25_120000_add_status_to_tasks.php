<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // TaskStatus: the task board's column. Done stays `done_at` too (who and when).
        Schema::table('tasks', function (Blueprint $table) {
            $table->string('status', 32)->default('todo')->after('title');
            $table->index(['project_id', 'status']);
        });
        DB::table('tasks')->whereNotNull('done_at')->update(['status' => 'done']);
    }

    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->dropIndex(['project_id', 'status']);
            $table->dropColumn('status');
        });
    }
};

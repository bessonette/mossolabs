<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Sign-up forms in pop-ups. A published pop-up keeps its form's fields
     * (`popups.published_form`: what a submission may carry); each sign-up is a row of
     * `form_submissions`, kept 12 months (FormSubmission::prunable).
     *
     * `agency_id` is there to count an agency's month without a join (the plan's
     * `submissions` limit): `month_seq` is the sign-up's place in that month, and `included`
     * whether it was within the limit when it came in. One over the limit is kept but not
     * shown until the plan allows it (FormSubmission::scopeVisible).
     */
    public function up(): void
    {
        Schema::table('popups', function (Blueprint $table) {
            $table->json('published_form')->nullable()->after('published_refs');
        });

        Schema::table('popup_stats', function (Blueprint $table) {
            $table->unsignedInteger('submits')->default(0);
        });

        Schema::create('form_submissions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
            // Kept when the pop-up is deleted: the sign-ups are the client's, not the pop-up's.
            $table->foreignId('popup_id')->nullable()->constrained()->nullOnDelete();
            $table->string('popup_name');
            $table->unsignedInteger('popup_version');
            $table->string('email', 254);
            $table->json('fields');
            $table->text('consent_text')->nullable();
            $table->timestamp('consented_at')->nullable();
            $table->string('page', 500)->nullable();
            $table->unsignedInteger('month_seq');
            $table->boolean('included');
            $table->timestamps();

            $table->index(['workspace_id', 'created_at']);
            $table->index(['agency_id', 'created_at']);
            $table->index(['popup_id', 'email', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('form_submissions');
        Schema::table('popup_stats', fn (Blueprint $table) => $table->dropColumn('submits'));
        Schema::table('popups', fn (Blueprint $table) => $table->dropColumn('published_form'));
    }
};

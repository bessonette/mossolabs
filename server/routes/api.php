<?php

use App\Http\Controllers\Api\AgencyController;
use App\Http\Controllers\Api\AgencyInviteController;
use App\Http\Controllers\Api\AgencyMemberController;
use App\Http\Controllers\Api\AgencyTaskController;
use App\Http\Controllers\Api\ApiTokenController;
use App\Http\Controllers\Api\AssetController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BillingController;
use App\Http\Controllers\Api\BlockController;
use App\Http\Controllers\Api\CountdownController;
use App\Http\Controllers\Api\DeliverableController;
use App\Http\Controllers\Api\DocController;
use App\Http\Controllers\Api\FontController;
use App\Http\Controllers\Api\FormSubmissionController;
use App\Http\Controllers\Api\GoalController;
use App\Http\Controllers\Api\GoalLinkController;
use App\Http\Controllers\Api\GoalUpdateController;
use App\Http\Controllers\Api\InviteController;
use App\Http\Controllers\Api\LinkCheckController;
use App\Http\Controllers\Api\LookController;
use App\Http\Controllers\Api\PopupController;
use App\Http\Controllers\Api\ProjectController;
use App\Http\Controllers\Api\PublicGoalController;
use App\Http\Controllers\Api\StaffController;
use App\Http\Controllers\Api\StyleController;
use App\Http\Controllers\Api\TaskController;
use App\Http\Controllers\Api\TemplateController;
use App\Http\Controllers\Api\TurnstileController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\WorkspaceController;
use App\Http\Controllers\Api\WorkspaceTaskController;
use Illuminate\Support\Facades\Route;

// Every route is a controller method with a docblock (never a closure): its summary names
// the OpenAPI operation, and so the generated Bruno request.

// Authentication — throttled per IP (credential stuffing / enumeration), see AppServiceProvider.
Route::middleware('throttle:auth')->group(function () {
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
    Route::post('/reset-password', [AuthController::class, 'resetPassword']);
});

// Invite preview for the sign-up page — public, the token is the credential.
Route::get('/invites/{invite:token}', [InviteController::class, 'show'])->middleware('throttle:60,1');

// Image files. No token: the clean one needs a signed link (an hour), the public one an
// unguessable id and carries the preview band. See App\Models\Asset.
Route::get('/assets/{asset}/clean', [AssetController::class, 'clean'])->middleware('signed')->name('assets.clean');
Route::get('/i/{publicId}/{name}', [AssetController::class, 'public'])->name('assets.public');

// `app-token`: an API token made for an agent works on the MCP server only (routes/ai.php).
Route::middleware(['auth:sanctum', 'app-token'])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);

    Route::get('/user', [UserController::class, 'show']);
    Route::put('/user', [UserController::class, 'update']);
    Route::put('/user/password', [UserController::class, 'updatePassword']);

    // API tokens for agents (the MCP server). The plain token is shown once, on creation.
    Route::get('/user/tokens', [ApiTokenController::class, 'index']);
    Route::post('/user/tokens', [ApiTokenController::class, 'store']);
    Route::delete('/user/tokens/{token}', [ApiTokenController::class, 'destroy']);

    // An existing user uses an invite (signing up with one is POST /register).
    Route::post('/invites/{invite:token}/accept', [InviteController::class, 'accept'])->middleware('throttle:auth');

    Route::get('/agencies', [AgencyController::class, 'index']);

    // Everything an agency owns hangs off /agencies/{agency} (bound by slug) and is bound
    // THROUGH it (scopeBindings: a workspace or invite of another agency is a 404). Each
    // method authorizes against the user's membership in that agency (AgencyPolicy,
    // WorkspacePolicy); a non-member gets a 404.
    // `writable`: an agency with no plan is read-only (402 on anything but GET and DELETE).
    Route::prefix('agencies/{agency}')->scopeBindings()->middleware('writable')->group(function () {
        Route::get('/', [AgencyController::class, 'show']);
        Route::patch('/', [AgencyController::class, 'update']);
        Route::get('activity', [AgencyController::class, 'activity']);

        // Owners only. Paying and managing the plan happen on Stripe's pages.
        Route::get('billing', [BillingController::class, 'show'])->name('billing.show');
        Route::post('billing/checkout', [BillingController::class, 'checkout'])->name('billing.checkout');
        Route::post('billing/portal', [BillingController::class, 'portal'])->name('billing.portal');

        Route::get('members', [AgencyMemberController::class, 'index']);
        Route::patch('members/{user}', [AgencyMemberController::class, 'update'])->withoutScopedBindings();
        Route::delete('members/{user}', [AgencyMemberController::class, 'destroy'])->withoutScopedBindings();

        Route::get('invites', [AgencyInviteController::class, 'index']);
        Route::post('invites', [AgencyInviteController::class, 'store']);
        Route::delete('invites/{invite}', [AgencyInviteController::class, 'destroy']);

        // Projects across every workspace the user can open.
        Route::get('projects', [ProjectController::class, 'all']);
        // Tasks across every workspace the user can open: the agency's task board.
        Route::get('tasks', [AgencyTaskController::class, 'index']);

        Route::get('workspaces', [WorkspaceController::class, 'index']);
        Route::post('workspaces', [WorkspaceController::class, 'store']);
        Route::get('workspaces/{workspace}', [WorkspaceController::class, 'show']);
        Route::patch('workspaces/{workspace}', [WorkspaceController::class, 'update']);
        Route::delete('workspaces/{workspace}', [WorkspaceController::class, 'destroy']);
        Route::put('workspaces/{workspace}/members', [WorkspaceController::class, 'syncMembers']);
        Route::put('workspaces/{workspace}/preview-data', [WorkspaceController::class, 'previewData']);
        Route::put('workspaces/{workspace}/turnstile', [TurnstileController::class, 'update']);
        Route::delete('workspaces/{workspace}/turnstile', [TurnstileController::class, 'destroy']);

        // The email builder: everything a workspace owns, bound through it (by id).
        Route::prefix('workspaces/{workspace}')->group(function () {
            Route::get('assets', [AssetController::class, 'index']);
            Route::post('assets', [AssetController::class, 'store']);
            Route::get('assets/zip', [AssetController::class, 'zip']);
            Route::delete('assets/{asset}', [AssetController::class, 'destroy']);
            // The server fetches addresses a user names: see LinkChecker for what it refuses.
            Route::post('link-checks', [LinkCheckController::class, 'store'])->middleware('throttle:30,1');

            // Project management: deliverables and tasks are bound through their project.
            Route::get('people', [ProjectController::class, 'people']);
            Route::get('projects', [ProjectController::class, 'index']);
            Route::get('tasks', [WorkspaceTaskController::class, 'index']);
            Route::post('projects', [ProjectController::class, 'store']);
            Route::get('projects/{project}', [ProjectController::class, 'show']);
            Route::patch('projects/{project}', [ProjectController::class, 'update']);
            Route::delete('projects/{project}', [ProjectController::class, 'destroy']);
            Route::post('projects/{project}/clone', [ProjectController::class, 'clone']);
            Route::post('projects/{project}/deliverables', [DeliverableController::class, 'store']);
            Route::patch('projects/{project}/deliverables/{deliverable}', [DeliverableController::class, 'update']);
            Route::delete('projects/{project}/deliverables/{deliverable}', [DeliverableController::class, 'destroy']);
            Route::post('projects/{project}/tasks', [TaskController::class, 'store']);
            Route::patch('projects/{project}/tasks/{task}', [TaskController::class, 'update']);
            Route::delete('projects/{project}/tasks/{task}', [TaskController::class, 'destroy']);

            // Pop-ups: the CRUD is in the loop below; going live is a manager's.
            Route::post('popups/{popup}/publish', [PopupController::class, 'publish'])->name('popups.publish');
            Route::post('popups/{popup}/pause', [PopupController::class, 'pause'])->name('popups.pause');
            Route::get('popups/{popup}/stats', [PopupController::class, 'stats'])->name('popups.stats');
            Route::post('countdowns/preview', [CountdownController::class, 'preview'])->name('countdowns.preview');
            Route::post('goals/preview', [GoalController::class, 'preview'])->name('goals.preview');
            // A goal's update links (a client changes its numbers without an account) and its history.
            Route::get('goals/{goal}/links', [GoalLinkController::class, 'index'])->name('goals.links.index');
            Route::post('goals/{goal}/links', [GoalLinkController::class, 'store'])->name('goals.links.store');
            Route::delete('goals/{goal}/links/{link}', [GoalLinkController::class, 'destroy'])->name('goals.links.destroy');
            Route::get('goals/{goal}/updates', [GoalUpdateController::class, 'index'])->name('goals.updates.index');
            Route::post('goals/{goal}/updates/{update}/restore', [GoalUpdateController::class, 'restore'])->name('goals.updates.restore');
            Route::get('fonts', [FontController::class, 'index']);
            Route::post('fonts', [FontController::class, 'store']);
            Route::delete('fonts/{font}', [FontController::class, 'destroy']);

            // Sign-ups from pop-up forms: everyone who builds sees them, managers export and delete.
            Route::get('submissions', [FormSubmissionController::class, 'index'])->name('submissions.index');
            Route::get('submissions/overview', [FormSubmissionController::class, 'overview'])->name('submissions.overview');
            Route::get('submissions/export', [FormSubmissionController::class, 'export'])->name('submissions.export');
            Route::delete('submissions', [FormSubmissionController::class, 'destroyEmail'])->name('submissions.destroy-email');
            Route::delete('submissions/{submission}', [FormSubmissionController::class, 'destroy'])->name('submissions.destroy');

            foreach (['templates' => TemplateController::class, 'blocks' => BlockController::class, 'styles' => StyleController::class, 'popups' => PopupController::class, 'countdowns' => CountdownController::class, 'goals' => GoalController::class, 'docs' => DocController::class, 'looks' => LookController::class] as $name => $controller) {
                $key = '{'.rtrim($name, 's').'}';
                Route::get($name, [$controller, 'index']);
                Route::post($name, [$controller, 'store']);
                Route::get("$name/$key", [$controller, 'show']);
                Route::patch("$name/$key", [$controller, 'update']);
                Route::delete("$name/$key", [$controller, 'destroy']);
            }
        });
    });
});

// A client's update link for a goal: public, the secret in the Authorization header (PublicGoalController).
Route::middleware('throttle:goal-link')->group(function () {
    Route::get('goal-link', [PublicGoalController::class, 'show'])->name('goal-link.show');
    Route::put('goal-link', [PublicGoalController::class, 'update'])->name('goal-link.update');
});

// Staff back office (global users.is_staff; EnsureStaff → 403 "Staff only.").
Route::prefix('staff')->middleware(['auth:sanctum', 'app-token', 'staff'])->group(function () {
    Route::get('overview', [StaffController::class, 'overview']);
    Route::get('users', [StaffController::class, 'users']);
    Route::patch('users/{user}', [StaffController::class, 'updateUser']);
    Route::get('agencies', [StaffController::class, 'agencies']);
    Route::get('agencies/{agency}/grants', [StaffController::class, 'grants']);
    Route::post('agencies/{agency}/grants', [StaffController::class, 'storeGrant']);
    Route::delete('agencies/{agency}/grants/{grant}', [StaffController::class, 'revokeGrant'])->scopeBindings();
    Route::get('usage-invoices', [StaffController::class, 'usageInvoices']);
    Route::post('usage-invoices/{usageInvoice}/release', [StaffController::class, 'releaseUsageInvoice']);
    Route::post('usage-invoices/{usageInvoice}/waive', [StaffController::class, 'waiveUsageInvoice']);
    Route::get('invites', [StaffController::class, 'invites']);
    Route::post('invites', [StaffController::class, 'storeInvite']);
    Route::delete('invites/{invite}', [StaffController::class, 'destroyInvite']);
});

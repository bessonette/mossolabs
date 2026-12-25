<?php

namespace App\Providers;

use App\Billing\BillingGateway;
use App\Billing\StripeGateway;
use App\Models\Agency;
use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Laravel\Cashier\Cashier;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(BillingGateway::class, StripeGateway::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Resources render bare (`{...}` / `[...]`), not `{data: ...}`. A paginated
        // collection (`?per_page=`) still gets Laravel's `{data, links, meta}` envelope.
        JsonResource::withoutWrapping();

        // The agency is the Stripe customer. A failed payment that Stripe is still retrying
        // (past_due) takes nothing away; the subscription ending does.
        Cashier::useCustomerModel(Agency::class);
        Cashier::keepPastDueSubscriptionsActive();

        // `throttle:auth` on login/register/forgot/reset (routes/api.php).
        RateLimiter::for('auth', fn (Request $request) => Limit::perMinute(10)->by($request->ip()));

        // `throttle:embed` on a site's pop-up config (routes/embed.php). Browsers cache it for a
        // minute, so one visitor asks about once a minute; the limit is per IP and site, and an IP
        // can be a whole office or a mobile carrier's NAT, so it is high: it stops a flood, not
        // visitors. A CDN in front of /e is the answer to real volume.
        RateLimiter::for('embed', fn (Request $request) => Limit::perMinute(600)->by($request->ip().'|'.$request->route('key')));
        // `throttle:embed-events`: a visitor sends a few events per pop-up shown. Same reasoning.
        RateLimiter::for('embed-events', fn (Request $request) => Limit::perMinute(600)->by($request->ip().'|'.$request->route('key')));
        // Sign-up forms (EmbedFormController), per IP and site. A token is fetched each time a
        // pop-up with a form shows; a sign-up is a person typing, so a few a minute is plenty even
        // for an office behind one address. Throttle keys are hashed before they are stored.
        RateLimiter::for('embed-form-token', fn (Request $request) => Limit::perMinute(120)->by($request->ip().'|'.$request->route('key')));
        RateLimiter::for('embed-form', fn (Request $request) => [
            Limit::perMinute(10)->by('m|'.$request->ip().'|'.$request->route('key')),
            Limit::perHour(60)->by('h|'.$request->ip().'|'.$request->route('key')),
        ]);
        // `throttle:countdown-image`: an email's countdown, fetched at each open. Gmail and Apple
        // Mail fetch through proxies, many readers from one address, so this is per IP and high:
        // it stops a flood, not a send. Drawing is cached by the second (CountdownImageController).
        RateLimiter::for('countdown-image', fn (Request $request) => Limit::perMinute(1200)->by($request->ip()));
        // `throttle:goal-image`: the same for a goal's image (drawn once while the goal is unchanged).
        RateLimiter::for('goal-image', fn (Request $request) => Limit::perMinute(1200)->by($request->ip()));
        // `throttle:goal-link`: a client's update link, per IP and link (a person saving a number now
        // and then, or an integration on each donation), and per IP for any link, which bounds guessing.
        RateLimiter::for('goal-link', fn (Request $request) => [
            Limit::perMinute(30)->by('l|'.$request->ip().'|'.hash('sha256', (string) $request->bearerToken())),
            Limit::perMinute(120)->by('i|'.$request->ip()),
        ]);
        // `throttle:font-file`: fonts for pop-ups on clients' sites; browsers cache them a year.
        RateLimiter::for('font-file', fn (Request $request) => Limit::perMinute(600)->by($request->ip()));

        // Reset links open the SPA (FRONTEND_URL/reset-password), which posts to /api/reset-password.
        // The API has no `password.reset` route, so Laravel's default link would throw.
        ResetPassword::createUrlUsing(fn ($user, string $token) => rtrim((string) config('app.frontend_url'), '/')
            .'/reset-password?token='.$token.'&email='.urlencode($user->getEmailForPasswordReset()));

        // Scramble docs (/docs/api). Scramble opens them in APP_ENV=local unconditionally;
        // everywhere else this gate decides. Allow the envs listed in SCRAMBLE_DOCS_ENVS
        // (default: staging) — the docs UI uses the web guard, which this API doesn't
        // log into, so a per-user rule would never match in production.
        Gate::define('viewApiDocs', function (?User $user = null) {
            $envs = array_map('trim', explode(',', (string) config('scramble.allowed_envs', 'staging')));

            return app()->environment($envs);
        });
    }
}

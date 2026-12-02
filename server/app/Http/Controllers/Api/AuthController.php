<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ForgotPasswordRequest;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Http\Resources\AuthTokenResource;
use App\Http\Resources\MessageResource;
use App\Models\Agency;
use App\Models\Invite;
use App\Models\User;
use App\Rules\UsableInviteToken;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

use function Illuminate\Support\defer;

class AuthController extends Controller
{
    /** The one answer POST /forgot-password ever gives to a well-formed email. */
    public const RESET_LINK_MESSAGE = "If an account exists for that email, we've sent a link to reset the password.";

    public const RESET_TOKEN_INVALID_MESSAGE = 'This reset link is invalid or has expired. Ask for a new one.';

    public const INVITE_EMAIL_MISMATCH_MESSAGE = 'This invite is for a different email address.';

    /**
     * Log in
     *
     * Returns a bearer token for `Authorization: Bearer …`. Wrong email or password: 422 on
     * `email`. Throttled to 10 requests a minute per IP (429).
     */
    public function login(LoginRequest $request): AuthTokenResource
    {
        $user = User::where('email', $request->validated('email'))->first();

        if (! $user || ! Hash::check($request->validated('password'), $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials are incorrect.'],
            ]);
        }

        // Drop this user's expired tokens so a login per page-load doesn't pile them up.
        if ($minutes = config('sanctum.expiration')) {
            $user->tokens()->where('created_at', '<', now()->subMinutes($minutes))->delete();
        }

        return new AuthTokenResource($user, $user->createToken('auth_token')->plainTextToken);
    }

    /**
     * Log out
     *
     * Revokes the token used for this request.
     */
    public function logout(Request $request): MessageResource
    {
        $request->user()->currentAccessToken()->delete();

        return new MessageResource('Logged out.');
    }

    /**
     * Register
     *
     * `invite_token` is the last segment of an invite link. An agency invite makes the new
     * user a member of that agency with the invite's role. A staff invite lets them found a
     * new agency, named `agency_name`, as its owner. Without a token the request is a 403
     * unless self-serve sign-up is open, in which case it also founds `agency_name`. The
     * user is logged in (201, same body as login).
     *
     * An unknown, expired, revoked or used-up token: 422 on `invite_token`. An email that
     * already has an account, or that differs from the one the invite names: 422 on `email`.
     */
    public function register(RegisterRequest $request)
    {
        $data = $request->validated();

        $user = DB::transaction(function () use ($data) {
            $invite = null;

            if (filled($data['invite_token'] ?? null)) {
                // Re-read under a row lock so two sign-ups can't both take a single-use invite.
                $invite = Invite::where('token', $data['invite_token'])->lockForUpdate()->first();

                if (! $invite?->isValid()) {
                    throw ValidationException::withMessages(['invite_token' => [UsableInviteToken::MESSAGE]]);
                }

                if ($invite->email !== null && Str::lower($invite->email) !== Str::lower($data['email'])) {
                    throw ValidationException::withMessages(['email' => [self::INVITE_EMAIL_MISMATCH_MESSAGE]]);
                }
            }

            $user = User::create([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => $data['password'],
            ]);

            // Join the invite's agency, or found one (staff invite, or open sign-up).
            $invite
                ? $invite->accept($user, $data['agency_name'] ?? null)
                : Agency::found($data['agency_name'], $user);

            return $user;
        });

        // Reload so the response carries every column (defaults included), like login.
        $user->refresh();

        return (new AuthTokenResource($user, $user->createToken('auth_token')->plainTextToken))
            ->response()
            ->setStatusCode(201);
    }

    /**
     * Send a password reset link
     *
     * Always 200 with the same neutral message, whether or not an account uses the email
     * (and whether or not the broker throttled a repeat request), so the endpoint can't be
     * used to find out who has an account. Only a malformed email is a 422. The lookup and
     * the email itself run after the response is sent, so known and unknown addresses also
     * answer in the same time. The link opens the client's /reset-password page and expires
     * after `auth.passwords.users.expire` minutes.
     */
    public function forgotPassword(ForgotPasswordRequest $request): MessageResource
    {
        $credentials = $request->only('email');

        // Deferred: runs once the response has gone out. A failure is reported, never shown.
        defer(fn () => Password::sendResetLink($credentials));

        return new MessageResource(self::RESET_LINK_MESSAGE);
    }

    /**
     * Reset the password
     *
     * Takes the `token` and `email` from the reset link plus the new password (10+
     * characters, confirmed). On success every API token of the user is revoked (they log
     * in again) and the reset token is used up. An unknown, expired or used token, or an
     * email it was not issued for: 422 on `token`.
     */
    public function resetPassword(ResetPasswordRequest $request): MessageResource
    {
        $status = Password::reset(
            $request->only('email', 'password', 'password_confirmation', 'token'),
            function (User $user, string $password) {
                DB::transaction(function () use ($user, $password) {
                    $user->forceFill([
                        'password' => Hash::make($password),
                        'remember_token' => Str::random(60),
                    ])->save();

                    $user->tokens()->delete();
                });

                event(new PasswordReset($user));
            }
        );

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages(['token' => [self::RESET_TOKEN_INVALID_MESSAGE]]);
        }

        return new MessageResource('Your password has been changed. Log in with the new one.');
    }
}

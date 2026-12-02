<?php

namespace Tests\Feature\Auth;

use App\Http\Controllers\Api\AuthController;
use App\Models\User;
use App\Notifications\ResetPasswordNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

/**
 * POST /forgot-password and POST /reset-password: neutral answers (no account
 * enumeration) and a link into the SPA.
 */
class PasswordResetTest extends TestCase
{
    use RefreshDatabase;

    private const NEW_PASSWORD = 'a-new-password';

    public function test_forgot_password_sends_a_link_into_the_spa(): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'ana+reset@example.test']);

        $this->postJson('/api/forgot-password', ['email' => $user->email])
            ->assertOk()
            ->assertExactJson(['message' => AuthController::RESET_LINK_MESSAGE]);

        Notification::assertSentTo($user, ResetPasswordNotification::class, function (ResetPasswordNotification $n) use ($user) {
            $mail = $n->toMail($user);
            $expected = 'https://app.mossolabs.test/reset-password?token='.$n->token.'&email='.urlencode($user->email);

            return $mail->viewData['url'] === $expected
                && $mail->subject === 'Reset your '.config('app.name').' password'
                && Password::tokenExists($user, $n->token);
        });
    }

    public function test_the_reset_email_renders(): void
    {
        $user = User::factory()->create();
        $html = (string) (new ResetPasswordNotification('a-token'))->toMail($user)->render();

        $this->assertStringContainsString('Reset your password', $html);
        $this->assertStringContainsString('https://app.mossolabs.test/reset-password?token=a-token', $html);
    }

    public function test_forgot_password_for_an_unknown_email_answers_the_same_and_sends_nothing(): void
    {
        Notification::fake();
        User::factory()->create(['email' => 'known@example.test']);

        $this->postJson('/api/forgot-password', ['email' => 'nobody@example.test'])
            ->assertOk()
            ->assertExactJson(['message' => AuthController::RESET_LINK_MESSAGE]);

        Notification::assertNothingSent();
        $this->assertDatabaseCount('password_reset_tokens', 0);
    }

    public function test_forgot_password_rejects_a_malformed_email(): void
    {
        $this->postJson('/api/forgot-password', ['email' => 'not-an-email'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email');
    }

    public function test_reset_with_a_valid_token_changes_the_password_and_revokes_tokens(): void
    {
        $user = User::factory()->create();
        $user->createToken('auth_token');
        $token = Password::createToken($user);

        $this->postJson('/api/reset-password', [
            'token' => $token,
            'email' => $user->email,
            'password' => self::NEW_PASSWORD,
            'password_confirmation' => self::NEW_PASSWORD,
        ])->assertOk()->assertJsonStructure(['message']);

        $user->refresh();
        $this->assertTrue(Hash::check(self::NEW_PASSWORD, $user->password));
        $this->assertSame(0, $user->tokens()->count());
        $this->assertDatabaseCount('password_reset_tokens', 0);

        $this->postJson('/api/login', ['email' => $user->email, 'password' => self::NEW_PASSWORD])->assertOk();

        // The link works once.
        $this->postJson('/api/reset-password', [
            'token' => $token,
            'email' => $user->email,
            'password' => 'another-password',
            'password_confirmation' => 'another-password',
        ])->assertUnprocessable()->assertJsonValidationErrors(['token' => AuthController::RESET_TOKEN_INVALID_MESSAGE]);
    }

    public function test_reset_with_a_bad_token_or_another_email_is_a_422_on_token(): void
    {
        $user = User::factory()->create();
        $other = User::factory()->create();
        $token = Password::createToken($user);

        foreach ([
            ['token' => 'not-the-token', 'email' => $user->email],
            ['token' => $token, 'email' => $other->email],
            ['token' => $token, 'email' => 'nobody@example.test'],
        ] as $body) {
            $this->postJson('/api/reset-password', $body + [
                'password' => self::NEW_PASSWORD,
                'password_confirmation' => self::NEW_PASSWORD,
            ])->assertUnprocessable()->assertJsonValidationErrors('token');
        }

        $this->assertFalse(Hash::check(self::NEW_PASSWORD, $user->fresh()->password));
    }

    public function test_reset_validates_the_new_password(): void
    {
        $user = User::factory()->create();

        $this->postJson('/api/reset-password', [
            'token' => Password::createToken($user),
            'email' => $user->email,
            'password' => 'short',
            'password_confirmation' => 'short',
        ])->assertUnprocessable()->assertJsonValidationErrors('password');
    }
}

<?php

namespace App\Notifications;

use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Notifications\Messages\MailMessage;

/**
 * The password reset email (resources/views/mail/password-reset.blade.php, Laravel's
 * default mail theme). The link itself comes from ResetPassword::createUrlUsing
 * (AppServiceProvider): the SPA's /reset-password page, never an API route (this app
 * has no `password.reset` route).
 */
class ResetPasswordNotification extends ResetPassword
{
    protected function buildMailMessage($url): MailMessage
    {
        $broker = config('auth.defaults.passwords');

        return (new MailMessage)
            ->subject('Reset your '.config('app.name').' password')
            ->markdown('mail.password-reset', [
                'url' => $url,
                'expires' => (int) config("auth.passwords.{$broker}.expire"),
            ]);
    }
}

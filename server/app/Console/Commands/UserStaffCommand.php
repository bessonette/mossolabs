<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Services\StaffAccess;
use DomainException;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

/**
 * Bootstrap / manage staff users without the API (e.g. `cloud command:run` on
 * production). Never prompts.
 */
class UserStaffCommand extends Command
{
    protected $signature = 'user:staff
        {email : The user\'s email}
        {--create : Create the user when no account has this email (prints a generated password once)}
        {--name= : Name for a created user (default: the email\'s local part)}
        {--revoke : Remove staff access instead of granting it}';

    protected $description = 'Grant (or --revoke) global staff access; --create makes the user if missing';

    public function handle(StaffAccess $staffAccess): int
    {
        $email = trim((string) $this->argument('email'));

        if ($this->option('revoke') && $this->option('create')) {
            $this->error('--create and --revoke cannot be combined.');

            return self::FAILURE;
        }

        if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $this->error("\"{$email}\" is not a valid email address.");

            return self::FAILURE;
        }

        $user = User::where('email', $email)->first();

        if ($this->option('revoke')) {
            if (! $user) {
                $this->error("No user with email {$email}.");

                return self::FAILURE;
            }

            try {
                $changed = $staffAccess->revoke($user);
            } catch (DomainException $e) {
                $this->error("Refusing to revoke {$email}: {$e->getMessage()}");

                return self::FAILURE;
            }

            $this->info($changed ? "Staff access revoked from {$email}." : "{$email} was not staff; nothing changed.");

            return self::SUCCESS;
        }

        $password = null;
        if (! $user) {
            if (! $this->option('create')) {
                $this->error("No user with email {$email}. Pass --create to create one.");

                return self::FAILURE;
            }

            $password = Str::password(24, symbols: false);
            $user = User::create([
                'name' => filled($this->option('name')) ? $this->option('name') : Str::before($email, '@'),
                'email' => $email,
                'password' => $password,
            ]);
            $this->info("Created user {$email}.");
        }

        $changed = $staffAccess->grant($user);
        $this->info($changed ? "Staff access granted to {$email}." : "{$email} is already staff; nothing changed.");

        if ($password !== null) {
            $this->newLine();
            $this->line("Password (shown once): {$password}");
            $this->warn('Log in and change this password now (account settings); it is not stored anywhere else.');
        }

        return self::SUCCESS;
    }
}

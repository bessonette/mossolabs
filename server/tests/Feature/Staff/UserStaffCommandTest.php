<?php

namespace Tests\Feature\Staff;

use App\Models\User;
use App\Services\StaffAccess;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;
use Spatie\Activitylog\Models\Activity;
use Tests\TestCase;

/** php artisan user:staff {email} [--create [--name=]] [--revoke] */
class UserStaffCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_grants_staff_to_an_existing_user_and_logs_it(): void
    {
        $user = User::factory()->create(['email' => 'ana@example.test']);

        $this->artisan('user:staff', ['email' => 'ana@example.test'])
            ->expectsOutput('Staff access granted to ana@example.test.')
            ->assertSuccessful();

        $this->assertTrue($user->fresh()->is_staff);
        $entry = Activity::query()->forSubject($user)->where('event', 'staff_granted')->sole();
        $this->assertNull($entry->causer_id);
        $this->assertSame('console', $entry->properties['via']);
    }

    public function test_granting_twice_changes_nothing(): void
    {
        User::factory()->staff()->create(['email' => 'ana@example.test']);

        $this->artisan('user:staff', ['email' => 'ana@example.test'])
            ->expectsOutput('ana@example.test is already staff; nothing changed.')
            ->assertSuccessful();
    }

    public function test_an_unknown_email_fails_without_create(): void
    {
        $this->artisan('user:staff', ['email' => 'nobody@example.test'])->assertFailed();

        $this->assertDatabaseCount('users', 0);
    }

    public function test_create_makes_a_staff_user_and_prints_a_usable_password_once(): void
    {
        $exit = Artisan::call('user:staff', ['email' => 'boss@example.test', '--create' => true, '--name' => 'The Boss']);
        $output = Artisan::output();

        $this->assertSame(0, $exit);
        $this->assertSame(1, preg_match('/Password \(shown once\): (\S+)/', $output, $m));

        $user = User::where('email', 'boss@example.test')->firstOrFail();
        $this->assertSame('The Boss', $user->name);
        $this->assertTrue($user->is_staff);
        $this->assertTrue(Hash::check($m[1], $user->password));

        $this->postJson('/api/login', ['email' => 'boss@example.test', 'password' => $m[1]])
            ->assertOk()
            ->assertJsonPath('user.is_staff', true);
    }

    public function test_create_defaults_the_name_to_the_local_part(): void
    {
        $this->artisan('user:staff', ['email' => 'ops@example.test', '--create' => true])->assertSuccessful();

        $this->assertSame('ops', User::where('email', 'ops@example.test')->value('name'));
    }

    public function test_revoke_removes_staff_but_never_the_last_one(): void
    {
        User::factory()->staff()->create(['email' => 'a@example.test']);
        $b = User::factory()->staff()->create(['email' => 'b@example.test']);

        $this->artisan('user:staff', ['email' => 'b@example.test', '--revoke' => true])
            ->expectsOutput('Staff access revoked from b@example.test.')
            ->assertSuccessful();
        $this->assertFalse($b->fresh()->is_staff);

        $this->artisan('user:staff', ['email' => 'a@example.test', '--revoke' => true])
            ->expectsOutput('Refusing to revoke a@example.test: '.StaffAccess::LAST_STAFF_MESSAGE)
            ->assertFailed();
        $this->assertSame(1, User::where('is_staff', true)->count());
    }

    public function test_bad_input_fails(): void
    {
        $this->artisan('user:staff', ['email' => 'not-an-email'])->assertFailed();
        $this->artisan('user:staff', ['email' => 'a@example.test', '--create' => true, '--revoke' => true])->assertFailed();
        $this->artisan('user:staff', ['email' => 'nobody@example.test', '--revoke' => true])->assertFailed();

        $this->assertDatabaseCount('users', 0);
    }
}

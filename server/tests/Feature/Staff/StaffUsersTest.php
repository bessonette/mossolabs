<?php

namespace Tests\Feature\Staff;

use App\Models\User;
use App\Services\StaffAccess;
use DomainException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

/** GET /staff/users, PATCH /staff/users/{user}. */
class StaffUsersTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    public function test_users_are_listed_newest_first_with_their_agencies(): void
    {
        $staff = $this->staffUser(['created_at' => now()->subDay()]);
        $agency = $this->agency(['name' => 'Northwind Studio']);
        $admin = $this->adminOf($agency);
        Sanctum::actingAs($staff);

        $response = $this->getJson('/api/staff/users')
            ->assertOk()
            ->assertJsonCount(2)
            ->assertJsonPath('0.id', $admin->id)
            ->assertJsonPath('0.agencies', [['id' => $agency->id, 'name' => 'Northwind Studio', 'slug' => 'northwind-studio', 'role' => 'admin']])
            ->assertJsonPath('1.agencies', [])
            ->assertJsonPath('1.is_staff', true);

        $this->assertExactKeys(['id', 'name', 'email', 'is_staff', 'agencies', 'created_at'], $response, '0');
    }

    public function test_q_matches_name_or_email_case_insensitively(): void
    {
        Sanctum::actingAs($this->staffUser(['name' => 'Staff', 'email' => 'staff@example.test']));
        $byName = User::factory()->create(['name' => 'Ana Lima', 'email' => 'a@example.test']);
        $byEmail = User::factory()->create(['name' => 'Bo', 'email' => 'LIMA.bo@example.test']);
        User::factory()->create(['name' => 'Cy', 'email' => 'cy@example.test']);

        $ids = $this->getJson('/api/staff/users?q=lima')->assertOk()->json('*.id');

        $this->assertEqualsCanonicalizing([$byName->id, $byEmail->id], $ids);
    }

    public function test_granting_staff_access_is_logged(): void
    {
        $staff = $this->staffUser();
        $user = User::factory()->create();
        Sanctum::actingAs($staff);

        $this->patchJson("/api/staff/users/{$user->id}", ['is_staff' => true])
            ->assertOk()
            ->assertJsonPath('is_staff', true);

        $this->assertTrue($user->fresh()->is_staff);
        $entry = Activity::query()->forSubject($user)->where('event', 'staff_granted')->sole();
        $this->assertSame($staff->id, $entry->causer_id);
        $this->assertSame('Staff access granted', $entry->description);
    }

    public function test_revoking_another_staff_user_is_logged(): void
    {
        $staff = $this->staffUser();
        $other = $this->staffUser();
        Sanctum::actingAs($staff);

        $this->patchJson("/api/staff/users/{$other->id}", ['is_staff' => false])
            ->assertOk()
            ->assertJsonPath('is_staff', false);

        $this->assertFalse($other->fresh()->is_staff);
        $this->assertSame(1, Activity::query()->forSubject($other)->where('event', 'staff_revoked')->count());
    }

    public function test_a_no_op_change_logs_nothing(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($this->staffUser());

        $this->patchJson("/api/staff/users/{$user->id}", ['is_staff' => false])->assertOk();

        $this->assertSame(0, Activity::query()->forSubject($user)->whereIn('event', ['staff_granted', 'staff_revoked'])->count());
    }

    public function test_you_cannot_remove_your_own_staff_access(): void
    {
        $staff = $this->staffUser();
        $this->staffUser();
        Sanctum::actingAs($staff);

        $this->patchJson("/api/staff/users/{$staff->id}", ['is_staff' => false])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['is_staff' => "You can't remove your own staff access."]);

        $this->assertTrue($staff->fresh()->is_staff);
    }

    public function test_the_last_staff_user_cannot_be_revoked(): void
    {
        $only = $this->staffUser();

        $this->expectException(DomainException::class);
        $this->expectExceptionMessage(StaffAccess::LAST_STAFF_MESSAGE);

        try {
            app(StaffAccess::class)->revoke($only);
        } finally {
            $this->assertTrue($only->fresh()->is_staff);
        }
    }

    public function test_is_staff_is_required_and_boolean(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($this->staffUser());

        $this->patchJson("/api/staff/users/{$user->id}", [])->assertUnprocessable()->assertJsonValidationErrors('is_staff');
        $this->patchJson("/api/staff/users/{$user->id}", ['is_staff' => 'yes please'])->assertUnprocessable()->assertJsonValidationErrors('is_staff');
    }

    public function test_is_staff_is_not_mass_assignable(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $this->putJson('/api/user', ['name' => 'Me', 'email' => $user->email, 'is_staff' => true])->assertOk();

        $this->assertFalse($user->fresh()->is_staff);
    }
}

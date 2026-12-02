<?php

namespace Tests\Feature\Auth;

use App\Enums\Role;
use App\Models\Invite;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\AssertsJsonKeys;
use Tests\TestCase;

/** GET /invites/{token}: what the sign-up page shows. Public. */
class InvitePreviewTest extends TestCase
{
    use AssertsJsonKeys, RefreshDatabase;

    public function test_a_usable_invite_previews_as_valid(): void
    {
        $invite = Invite::factory()->role(Role::Admin)->create(['email' => 'ana@example.test']);

        $response = $this->getJson("/api/invites/{$invite->token}")
            ->assertOk()
            ->assertJsonPath('email', 'ana@example.test')
            ->assertJsonPath('role', 'admin')
            ->assertJsonPath('valid', true);

        $this->assertExactKeys(['email', 'role', 'expires_at', 'valid'], $response);
    }

    public function test_an_unusable_invite_previews_as_invalid(): void
    {
        foreach ([Invite::factory()->expired()->create(), Invite::factory()->revoked()->create(), Invite::factory()->usedUp()->create()] as $invite) {
            $this->getJson("/api/invites/{$invite->token}")
                ->assertOk()
                ->assertJsonPath('valid', false);
        }
    }

    public function test_an_unknown_token_is_a_404(): void
    {
        $this->getJson('/api/invites/not-a-real-token')->assertNotFound();
    }

    public function test_the_numeric_id_is_not_a_token(): void
    {
        $invite = Invite::factory()->create();

        $this->getJson("/api/invites/{$invite->id}")->assertNotFound();
    }
}

<?php

namespace Tests\Feature\Tokens;

use App\Http\Middleware\EnsureAppToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AssertsJsonKeys;
use Tests\Concerns\CreatesUsers;
use Tests\TestCase;

class ApiTokensTest extends TestCase
{
    use AssertsJsonKeys, CreatesUsers, RefreshDatabase;

    public function test_create_list_and_revoke(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);
        $user = $this->memberOf($agency);
        $session = $user->issueSessionToken();

        $created = $this->withToken($session)->postJson('/api/user/tokens', ['name' => 'Claude Code', 'agency' => 'northwind-studio'])
            ->assertCreated()
            ->assertJsonPath('name', 'Claude Code')
            ->assertJsonPath('agency', ['name' => 'Northwind Studio', 'slug' => 'northwind-studio']);
        $this->assertExactKeys(['id', 'name', 'agency', 'token', 'last_used_at', 'expires_at', 'created_at'], $created);
        $this->assertNotEmpty($created->json('token'));
        $this->assertEqualsWithDelta(now()->addDays(90)->timestamp, strtotime($created->json('expires_at')), 5);

        // The list has the API token only (not the login token), and never the secret.
        $this->getJson('/api/user/tokens')->assertOk()->assertJsonCount(1)->assertJsonPath('0.name', 'Claude Code')->assertJsonPath('0.token', null);

        $this->deleteJson('/api/user/tokens/'.$created->json('id'))->assertNoContent();
        $this->getJson('/api/user/tokens')->assertJsonCount(0);
        $this->assertSame(1, $user->tokens()->count()); // the login token is untouched
    }

    public function test_validation_and_ownership(): void
    {
        $agency = $this->agency(['name' => 'Mine']);
        $this->agency(['name' => 'Theirs']);
        $user = $this->memberOf($agency);
        $other = $this->memberOf($agency);
        $theirToken = $other->createToken('x', ['mcp', "agency:{$agency->id}"])->accessToken;
        $session = $user->issueSessionToken();
        $this->withToken($session);

        $this->postJson('/api/user/tokens', [])->assertJsonValidationErrors(['name', 'agency']);
        $this->postJson('/api/user/tokens', ['name' => 'X', 'agency' => 'theirs'])->assertJsonValidationErrors('agency');
        $this->postJson('/api/user/tokens', ['name' => 'X', 'agency' => 'mine', 'expires_in_days' => 9999])->assertJsonValidationErrors('expires_in_days');
        $this->postJson('/api/user/tokens', ['name' => 'X', 'agency' => 'mine', 'expires_in_days' => 365])->assertCreated();

        // Someone else's token, and my own login token, cannot be revoked here.
        $this->deleteJson("/api/user/tokens/{$theirToken->id}")->assertNotFound();
        $this->deleteJson('/api/user/tokens/'.$user->tokens()->where('name', 'auth_token')->value('id'))->assertNotFound();
        $this->assertSame(1, $other->tokens()->count());
    }

    public function test_an_api_token_does_not_open_the_apps_own_api(): void
    {
        $agency = $this->agency(['name' => 'Northwind Studio']);
        $user = $this->ownerOf($agency);
        $staff = $this->staffUser();
        $api = $user->createToken('agent', ['mcp', "agency:{$agency->id}"])->plainTextToken;
        $staffApi = $staff->createToken('agent', ['mcp', "agency:{$agency->id}"])->plainTextToken;

        foreach ([
            ['getJson', '/api/user'],
            ['getJson', '/api/agencies'],
            ['getJson', '/api/agencies/northwind-studio/workspaces'],
            ['postJson', '/api/user/tokens'],
            ['putJson', '/api/user/password'],
            ['postJson', '/api/logout'],
        ] as [$method, $url]) {
            $this->forgetAuth();
            $this->withToken($api)->{$method}($url)->assertForbidden()->assertJsonPath('message', EnsureAppToken::MESSAGE);
        }
        $this->forgetAuth();
        $this->withToken($staffApi)->getJson('/api/staff/overview')->assertForbidden()->assertJsonPath('message', EnsureAppToken::MESSAGE);
    }

    public function test_tokens_expire_by_their_own_date(): void
    {
        $user = $this->memberOf($this->agency());
        $session = $user->issueSessionToken();
        $this->assertEqualsWithDelta(now()->addMinutes(config('sanctum.session_minutes'))->timestamp, $user->tokens()->first()->expires_at->timestamp, 5);

        $this->withToken($session)->getJson('/api/user')->assertOk();
        $this->forgetAuth();
        $this->travel(config('sanctum.session_minutes') + 1)->minutes();
        $this->withToken($session)->getJson('/api/user')->assertUnauthorized();
    }

    public function test_guests_cannot_reach_tokens(): void
    {
        $this->getJson('/api/user/tokens')->assertUnauthorized();
        Sanctum::actingAs($this->memberOf($this->agency()));
        $this->getJson('/api/user/tokens')->assertOk()->assertExactJson([]);
    }
}

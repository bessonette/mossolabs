<?php

namespace App\Mcp;

use App\Billing\BillingException;
use App\Http\Middleware\EnsureMcpToken;
use App\Models\Agency;
use App\Models\Style;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * Who an MCP request acts as and where. The agency comes from the token (`agency:{id}`),
 * never from a tool argument, and the user must still be a member of it; workspaces are
 * then reached through that agency and WorkspacePolicy::build, exactly as over HTTP.
 */
class McpContext
{
    public const ABILITY = 'mcp';

    /** @return list<string> */
    public static function abilitiesFor(Agency $agency): array
    {
        return [self::ABILITY, "agency:{$agency->id}"];
    }

    /** The agency id an API token is bound to, or null when it is not an API token. */
    public static function agencyIdOf(PersonalAccessToken $token): ?int
    {
        $abilities = $token->abilities ?? [];
        $bound = collect($abilities)->first(fn ($a) => is_string($a) && str_starts_with($a, 'agency:'));

        return in_array(self::ABILITY, $abilities, true) && $bound ? (int) substr($bound, 7) : null;
    }

    public function user(): ?User
    {
        // The route's auth:sanctum makes sanctum the default guard for the request.
        return auth()->user();
    }

    /** The token's agency, when the user is (still) a member of it. */
    public function agency(): ?Agency
    {
        $user = $this->user();
        $token = $user?->currentAccessToken();
        $id = $token instanceof PersonalAccessToken ? self::agencyIdOf($token) : null;
        $agency = $id ? Agency::find($id) : null;

        return $agency && $agency->roleOf($user) !== null ? $agency : null;
    }

    public function requireAgency(): Agency
    {
        return $this->agency() ?? throw new AuthorizationException(EnsureMcpToken::MESSAGE);
    }

    /** A workspace of the token's agency that the user may build in, by slug. */
    public function workspace(?string $slug): Workspace
    {
        $workspace = $this->requireAgency()->workspaces()->where('slug', (string) $slug)->first();

        if (! $workspace || Gate::forUser($this->user())->denies('build', $workspace)) {
            throw ValidationException::withMessages([
                'workspace' => "No workspace \"$slug\" here. Call list-workspaces for the ones you can use.",
            ]);
        }

        return $workspace;
    }

    /** For tools that change something: the agency must have a plan. */
    public function ensureWritable(): void
    {
        try {
            $this->requireAgency()->entitlements()->ensureWritable();
        } catch (BillingException $e) {
            throw new AuthorizationException($e->getMessage());
        }
    }

    /** An overlay of the workspace by name or id; null for none. */
    public function overlay(Workspace $workspace, string|int|null $overlay): ?Style
    {
        if ($overlay === null || $overlay === '') {
            return null;
        }

        return $workspace->styles()->where('is_base', false)
            ->where(fn ($q) => $q->where('name', (string) $overlay)->when(is_numeric($overlay), fn ($q) => $q->orWhere('id', (int) $overlay)))
            ->first()
            ?? throw ValidationException::withMessages(['overlay' => "No overlay \"$overlay\" in this workspace. Call get-brand for its overlays."]);
    }

    public function editorUrl(Workspace $workspace, string $path = ''): string
    {
        return rtrim(config('app.frontend_url'), '/')."/a/{$workspace->agency->slug}/w/{$workspace->slug}{$path}";
    }
}

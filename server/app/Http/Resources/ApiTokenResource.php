<?php

namespace App\Http\Resources;

use App\Mcp\McpContext;
use App\Models\Agency;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * An API token for an agent, bound to one agency. `token` is the secret itself and is
 * present only in the answer to its creation; it cannot be read again.
 *
 * @mixin PersonalAccessToken
 */
class ApiTokenResource extends JsonResource
{
    private ?string $plainTextToken = null;

    /** Only for the answer to a creation. (Not a constructor argument: collections pass the key there.) */
    public function withPlainTextToken(string $token): static
    {
        $this->plainTextToken = $token;

        return $this;
    }

    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   agency: array{name: string, slug: string}|null,
     *   token: ?string,
     *   last_used_at: ?string,
     *   expires_at: ?string,
     *   created_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        $agency = Agency::find(McpContext::agencyIdOf($this->resource));

        return [
            'id' => $this->id,
            'name' => $this->name,
            'agency' => $agency ? ['name' => $agency->name, 'slug' => $agency->slug] : null,
            'token' => $this->plainTextToken,
            'last_used_at' => $this->last_used_at?->toJSON(),
            'expires_at' => $this->expires_at?->toJSON(),
            'created_at' => $this->created_at?->toJSON(),
        ];
    }
}

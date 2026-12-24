<?php

namespace App\Models;

use App\Enums\LookKind;
use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\LookFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * A saved look: how a countdown is styled, named, for a client. The settings are the shared
 * schema of lib/looks (camelCase), set keys only; the client fills and guards the rest. Using a
 * look copies it (onto a pop-up's countdown, or a countdown's email image, mapped to its keys),
 * so changing or deleting one changes nothing already styled.
 *
 * @property int $id
 * @property int $workspace_id
 * @property LookKind $kind
 * @property string $name
 * @property array<string, mixed> $settings
 */
#[Fillable(['kind', 'name', 'settings'])]
class Look extends Model
{
    /** @use HasFactory<LookFactory> */
    use BelongsToWorkspace, HasFactory;

    protected function casts(): array
    {
        return [
            'kind' => LookKind::class,
            'settings' => 'array',
        ];
    }
}

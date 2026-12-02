<?php

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\StyleFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * A stylesheet for a workspace's emails: `settings` (colours, fonts, sizes; the client
 * turns them into variables and MJML defaults) plus hand-written `css`.
 *
 * Each workspace has exactly one base style, its brand (Workspace::brand()), applied to
 * every email. The others are overlays: a template may wear one on top of the brand (a
 * holiday series), and an overlay only holds what it changes. `settings` keeps set keys
 * only, so "not set" always means "inherit".
 *
 * @property int $id
 * @property int $workspace_id
 * @property string $name
 * @property bool $is_base
 * @property array<string, mixed> $settings
 * @property string|null $css
 */
#[Fillable(['name', 'settings', 'css'])]
class Style extends Model
{
    /** @use HasFactory<StyleFactory> */
    use BelongsToWorkspace, HasFactory;

    protected $attributes = ['settings' => '{}', 'is_base' => false];

    protected function casts(): array
    {
        return ['is_base' => 'boolean', 'settings' => 'array'];
    }

    /**
     * Drop nulls, empty strings and emptied groups, so only what is set is stored.
     *
     * @param  array<string, mixed>  $settings
     * @return array<string, mixed>
     */
    public static function compact(array $settings): array
    {
        $out = [];
        foreach ($settings as $key => $value) {
            if (is_array($value)) {
                $value = self::compact($value);
                if ($value === []) {
                    continue;
                }
                $value = array_is_list($value) ? array_values($value) : $value;
            } elseif ($value === null || $value === '') {
                continue;
            }
            $out[$key] = $value;
        }

        return $out;
    }
}

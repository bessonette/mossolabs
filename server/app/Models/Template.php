<?php

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\TemplateFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * An email: MJML source, stored as written. The server never compiles or evaluates it;
 * the client assembles it (blocks, brand style, overlay) and compiles it in the browser.
 * `style_id` is the overlay it wears on top of the workspace's brand style, if any.
 *
 * @property int $id
 * @property int $workspace_id
 * @property int|null $style_id
 * @property string $name
 * @property string|null $subject
 * @property string|null $preheader
 * @property string $mjml
 */
#[Fillable(['name', 'subject', 'preheader', 'mjml', 'style_id'])]
class Template extends Model
{
    /** @use HasFactory<TemplateFactory> */
    use BelongsToWorkspace, HasFactory;

    /** @return BelongsTo<Style, $this> */
    public function style(): BelongsTo
    {
        return $this->belongsTo(Style::class);
    }
}

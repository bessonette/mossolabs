<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * One countdown's day (UTC) in emails: how many times its image was opened. Written only by
 * CountdownOpens::record.
 *
 * @property int $id
 * @property int $countdown_id
 * @property Carbon $day
 * @property int $opens
 */
class CountdownStat extends Model
{
    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return ['opens' => 'integer'];
    }
}

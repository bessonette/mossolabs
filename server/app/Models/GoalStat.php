<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * One goal's day (UTC) in emails: how many times its image was opened. Written only by
 * GoalOpens::record.
 *
 * @property int $id
 * @property int $goal_id
 * @property Carbon $day
 * @property int $opens
 */
class GoalStat extends Model
{
    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return ['opens' => 'integer'];
    }
}

<?php

namespace App\Enums;

/**
 * A deliverable's own state, apart from its tasks: finishing every task never approves it.
 * Anyone who works in the workspace moves it as far as `in_review`; `approved` and
 * `delivered` are a sign-off (WorkspacePolicy::signOff), and so is taking one back.
 */
enum DeliverableStatus: string
{
    case Planned = 'planned';
    case InProgress = 'in_progress';
    case InReview = 'in_review';
    case Approved = 'approved';
    case Delivered = 'delivered';

    /** Approved or delivered: what "deliverables done" counts. */
    public function signedOff(): bool
    {
        return $this === self::Approved || $this === self::Delivered;
    }
}

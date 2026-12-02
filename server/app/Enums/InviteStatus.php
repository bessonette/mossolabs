<?php

namespace App\Enums;

/** Derived from an Invite's columns (Invite::status()); never stored. */
enum InviteStatus: string
{
    case Pending = 'pending';
    case Used = 'used';
    case Expired = 'expired';
    case Revoked = 'revoked';
}

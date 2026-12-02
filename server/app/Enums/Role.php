<?php

namespace App\Enums;

/**
 * The application roles (spatie/laravel-permission, guard `web`). RolesSeeder creates one
 * row per case; an invite grants exactly one. Only `admin` is checked by code (it sees
 * every project); add a case here and re-seed to add a role.
 */
enum Role: string
{
    case Admin = 'admin';
    case Member = 'member';
}

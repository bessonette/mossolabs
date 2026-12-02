<?php

/*
 * Where `php artisan boost:update` writes for Claude Code. Merged over Boost's own config
 * (vendor/laravel/boost/config/boost.php), so only the paths live here. Paths are
 * relative to server/: skills go to the repo-root .claude/skills/ (committed, shared with
 * the client side), guidelines to server/AGENTS.md. The root .mcp.json is hand-written.
 */
return [
    'agents' => [
        'claude_code' => [
            'guidelines_path' => 'AGENTS.md',
            'skills_path' => '../.claude/skills',
        ],
    ],
];

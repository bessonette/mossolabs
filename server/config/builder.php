<?php

return [
    // The server-side render (App\Services\EmailRenderer) runs resources/render/render.cjs
    // with Node. Rebuild that file with `npm run build:render` in client/.
    'node' => env('NODE_BINARY', 'node'),
    'render_timeout' => (int) env('RENDER_TIMEOUT_SECONDS', 15),

    // Hosted images (App\Models\Asset). The disk is private: files are only ever served by
    // AssetController. Use an object storage disk in production.
    'assets_disk' => env('ASSETS_DISK', 'local'),
    // Folder on that disk. The e2e stack uses its own, so reseeding it never touches dev files.
    'assets_prefix' => env('ASSETS_PREFIX', 'assets'),
    'asset_max_kb' => (int) env('ASSET_MAX_KB', 2048),
    'asset_quota_mb' => (int) env('ASSET_QUOTA_MB', 50),
];

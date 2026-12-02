<?php

return [
    // The server-side render (App\Services\EmailRenderer) runs resources/render/render.cjs
    // with Node. Rebuild that file with `npm run build:render` in client/.
    'node' => env('NODE_BINARY', 'node'),
    'render_timeout' => (int) env('RENDER_TIMEOUT_SECONDS', 15),
];

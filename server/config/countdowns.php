<?php

return [
    /*
    | How many seconds one drawing of a countdown's email GIF serves. Each GIF runs a minute; every
    | open within the same window (clock-aligned, so every app instance shares it) gets the same
    | one, drawn as of the window's start. 60 means at most one drawing a minute per countdown
    | (and per banded or live copy); a reader may see a time up to that many seconds behind, which
    | mail clients' own image caching makes moot. A save or delete clears the copy (CountdownGif::forget).
    */
    'gif_window' => max(1, (int) env('COUNTDOWN_GIF_WINDOW', 60)),
];

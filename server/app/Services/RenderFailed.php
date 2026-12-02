<?php

namespace App\Services;

use RuntimeException;

/** The render process could not run or did not answer (Node missing, timeout, crash). */
class RenderFailed extends RuntimeException {}

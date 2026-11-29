<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';
require_auth();
try {
    $path = clean_relative_path((string)($_GET['path'] ?? ''));
    json_response(['path' => $path, 'items' => list_music($path)]);
} catch (Throwable $e) {
    json_response(['error' => $e->getMessage()], 400);
}

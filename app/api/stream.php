<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';
require_auth();

try {
    $relative = clean_relative_path((string)($_GET['path'] ?? ''));
    $file = music_path($relative);
    $real = realpath($file);
    $root = realpath(MUSIC_ROOT);
    if ($real === false || !is_file($real) || !str_starts_with($real, $root . DIRECTORY_SEPARATOR)) {
        http_response_code(404);
        exit;
    }
    $size = filesize($real);
    $start = 0;
    $end = $size - 1;
    header('Content-Type: ' . (mime_content_type($real) ?: 'application/octet-stream'));
    header('Accept-Ranges: bytes');
    header('Content-Disposition: inline; filename="' . rawurlencode(basename($real)) . '"');
    header('Cache-Control: private, max-age=0, no-cache');
    if (isset($_SERVER['HTTP_RANGE']) && preg_match('/bytes=(\d*)-(\d*)/', $_SERVER['HTTP_RANGE'], $matches)) {
        if ($matches[1] === '' && $matches[2] === '') {
            http_response_code(416);
            header("Content-Range: bytes */$size");
            exit;
        }
        if ($matches[1] === '') {
            $suffix = (int)$matches[2];
            $start = max(0, $size - $suffix);
        } else {
            $start = (int)$matches[1];
        }
        if ($matches[2] !== '' && $matches[1] !== '') $end = min($end, (int)$matches[2]);
        if ($start > $end || $start >= $size) {
            http_response_code(416);
            header("Content-Range: bytes */$size");
            exit;
        }
        http_response_code(206);
        header("Content-Range: bytes $start-$end/$size");
    }
    $length = $end - $start + 1;
    header('Content-Length: ' . $length);
    $handle = fopen($real, 'rb');
    fseek($handle, $start);
    while (!feof($handle) && ftell($handle) <= $end) {
        $remaining = $end - ftell($handle) + 1;
        echo fread($handle, min(8192, $remaining));
        flush();
    }
    fclose($handle);
} catch (Throwable $e) {
    http_response_code(400);
}

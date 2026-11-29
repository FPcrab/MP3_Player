<?php
declare(strict_types=1);

$lifetime = max(3600, (int)(getenv('SESSION_LIFETIME') ?: 86400));
$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');

ini_set('session.gc_maxlifetime', (string)$lifetime);
session_set_cookie_params([
    'lifetime' => $lifetime,
    'path' => '/',
    'secure' => $isHttps,
    'httponly' => true,
    'samesite' => 'Lax',
]);
if (session_status() !== PHP_SESSION_ACTIVE) {
    session_start();
}

define('MUSIC_ROOT', '/var/www/music');

function json_response(array $data, int $status = 200): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function is_logged_in(): bool {
    return ($_SESSION['authenticated'] ?? false) === true;
}

function require_auth(): void {
    if (!is_logged_in()) {
        json_response(['error' => 'Требуется авторизация'], 401);
    }
}

function clean_relative_path(string $path): string {
    $path = str_replace('\\', '/', $path);
    $parts = [];
    foreach (explode('/', $path) as $part) {
        if ($part === '' || $part === '.') continue;
        if ($part === '..' || str_contains($part, "\0")) {
            throw new RuntimeException('Недопустимый путь');
        }
        $parts[] = $part;
    }
    return implode('/', $parts);
}

function music_path(string $relative): string {
    $relative = clean_relative_path($relative);
    $root = realpath(MUSIC_ROOT);

    if ($root === false) {
        throw new RuntimeException('Музыкальная папка недоступна');
    }

    $full = $root . ($relative === '' ? '' : '/' . $relative);

    // Существующий объект проверяем целиком: это ловит и символические ссылки наружу.
    $resolved = realpath($full);
    if ($resolved !== false) {
        if ($resolved !== $root && !str_starts_with($resolved, $root . DIRECTORY_SEPARATOR)) {
            throw new RuntimeException('Недопустимый путь');
        }
        return $resolved;
    }

    // Для нового файла или каталога поднимаемся до ближайшего существующего предка.
    // Это важно для загрузки вложенных папок, которых на диске ещё нет.
    $ancestor = dirname($full);
    while ($ancestor !== dirname($ancestor)) {
        $resolvedAncestor = realpath($ancestor);
        if ($resolvedAncestor !== false) {
            if ($resolvedAncestor !== $root &&
                !str_starts_with($resolvedAncestor, $root . DIRECTORY_SEPARATOR)) {
                throw new RuntimeException('Недопустимый путь');
            }
            return $full;
        }
        $ancestor = dirname($ancestor);
    }

    throw new RuntimeException('Недопустимый путь');
}

function list_music(string $relative = ''): array {
    $dir = music_path($relative);
    if (!is_dir($dir)) throw new RuntimeException('Папка не найдена');
    $items = [];
    foreach (new DirectoryIterator($dir) as $item) {
        if ($item->isDot() || $item->isLink()) continue;
        $name = $item->getFilename();
        $rel = ltrim(($relative === '' ? '' : $relative . '/') . $name, '/');
        if ($item->isDir()) {
            $items[] = ['name' => $name, 'path' => $rel, 'type' => 'folder'];
        } elseif ($item->isFile() && preg_match('/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|weba)$/i', $name)) {
            $items[] = ['name' => $name, 'path' => $rel, 'type' => 'audio', 'size' => $item->getSize()];
        }
    }
    usort($items, static function(array $a, array $b): int {
        if ($a['type'] !== $b['type']) return $a['type'] === 'folder' ? -1 : 1;
        return strnatcasecmp($a['name'], $b['name']);
    });
    return $items;
}

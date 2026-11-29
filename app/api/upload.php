<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';
require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'POST' || empty($_FILES['files'])) {
    json_response(['error' => 'Файлы не переданы'], 400);
}
$files = $_FILES['files'];
$names = is_array($files['name']) ? $files['name'] : [$files['name']];
$tmpNames = is_array($files['tmp_name']) ? $files['tmp_name'] : [$files['tmp_name']];
$errors = is_array($files['error']) ? $files['error'] : [$files['error']];
$relativeNames = $_POST['relative_paths'] ?? [];
if (!is_array($relativeNames)) $relativeNames = [];
$uploaded = 0;
$failed = [];

foreach ($names as $i => $originalName) {
    if (($errors[$i] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        $failed[] = (string)$originalName;
        continue;
    }
    try {
        // Для папок браузер передаёт webkitRelativePath; для одиночных файлов — только имя.
        $relative = (string)($relativeNames[$i] ?? $originalName);
        $relative = clean_relative_path($relative);
        if ($relative === '' || !preg_match('/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|weba)$/i', $relative)) {
            throw new RuntimeException('Поддерживаются только аудиофайлы');
        }
        $destination = music_path($relative);
        $directory = dirname($destination);
        if (!is_dir($directory) && !mkdir($directory, 0775, true) && !is_dir($directory)) {
            throw new RuntimeException('Не удалось создать папку');
        }
        if (!move_uploaded_file($tmpNames[$i], $destination)) {
            throw new RuntimeException('Не удалось сохранить файл');
        }
        $uploaded++;
    } catch (Throwable $e) {
        $failed[] = (string)$originalName . ': ' . $e->getMessage();
    }
}
json_response(['uploaded' => $uploaded, 'failed' => $failed]);

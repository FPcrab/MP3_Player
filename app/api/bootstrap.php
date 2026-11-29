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
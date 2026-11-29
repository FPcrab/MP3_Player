<?php
declare(strict_types=1);
require_once __DIR__ . '/api/bootstrap.php';

if (is_logged_in()) {
    header('Location: /');
    exit;
}
$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    // Простое ограничение перебора: не более 8 неудачных попыток с IP за 15 минут.
    $key = hash('sha256', (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
    $attemptFile = sys_get_temp_dir() . '/winamp-login-' . $key;
    $attempts = ['count' => 0, 'started' => time()];
    if (is_file($attemptFile)) {
        $stored = json_decode((string)file_get_contents($attemptFile), true);
        if (is_array($stored)) $attempts = array_merge($attempts, $stored);
    }
    if (time() - (int)$attempts['started'] > 900) $attempts = ['count' => 0, 'started' => time()];
    if ((int)$attempts['count'] >= 8) {
        http_response_code(429);
        $error = 'Слишком много попыток. Подожди 15 минут.';
    } else {
        $password = (string)($_POST['password'] ?? '');
        $configured = (string)getenv('APP_PASSWORD');
        if ($configured !== '' && hash_equals($configured, $password)) {
            @unlink($attemptFile);
            session_regenerate_id(true);
            $_SESSION['authenticated'] = true;
            header('Location: /');
            exit;
        }
        $attempts['count'] = (int)$attempts['count'] + 1;
        file_put_contents($attemptFile, json_encode($attempts), LOCK_EX);
        usleep(350000);
        $error = 'Неверный пароль';
    }
}
?>
<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#171717"><title>Вход · Winamp Web</title>
<link rel="stylesheet" href="/assets/css/style.css"></head>
<body class="login-body"><form class="login-card" method="post">
  <div class="brand login-brand"><span class="brand-mark">W</span><span>WINAMP <small>WEB PLAYER</small></span></div>
  <label for="password">ПАРОЛЬ ДОСТУПА</label>
  <input id="password" name="password" type="password" autocomplete="current-password" required autofocus>
  <?php if ($error !== ''): ?><div class="login-error"><?= htmlspecialchars($error, ENT_QUOTES) ?></div><?php endif; ?>
  <button class="login-submit" type="submit">ВОЙТИ</button>
</form></body></html>

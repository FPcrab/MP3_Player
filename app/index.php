<?php
declare(strict_types=1);
require_once __DIR__ . '/api/bootstrap.php';

if (!is_logged_in()) {
    header('Location: /login.php');
    exit;
}
?>
<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#171717">
  <title><?= htmlspecialchars((string)getenv('APP_NAME') ?: 'WebAMP', ENT_QUOTES) ?></title>
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="stylesheet" href="/assets/css/style.css">
  <link rel="icon" href="/assets/icons/icon.svg" type="image/svg+xml">
</head>
<body>
  <main class="app-shell">
    <header class="titlebar">
      <div class="brand"><span class="brand-mark">W</span><span>WEBAMP <small>WEB PLAYER</small></span></div>
      <div class="header-actions">
        <span id="sourceLabel" class="source-label">СЕРВЕРНАЯ МУЗЫКА</span>
        <button id="logoutBtn" class="tiny-button" title="Выйти">ВЫХОД</button>
      </div>
    </header>

    <nav class="source-tabs">
      <button class="source-tab active" data-source="server">СЕРВЕР</button>
      <button class="source-tab" data-source="local">УСТРОЙСТВО</button>
    </nav>

    <section class="browser-panel">
      <div class="panel-heading"><span>ПРОВОДНИК</span><div class="panel-actions">
        <button id="uploadFilesBtn" class="small-button">＋ ФАЙЛЫ</button>
        <button id="uploadFolderBtn" class="small-button">＋ ПАПКА</button>
        <button id="chooseLocalFolderBtn" class="small-button hidden">ОТКРЫТЬ ПАПКУ</button>
      </div></div>
      <input id="fileInput" type="file" accept="audio/*,.mp3" multiple hidden>
      <input id="folderUploadInput" type="file" accept="audio/*,.mp3" webkitdirectory directory multiple hidden>
      <input id="localFolderInput" type="file" accept="audio/*,.mp3" webkitdirectory directory multiple hidden>
      <div class="browser-content" id="browserContent">
        <aside class="folder-tree" id="folderTree"><div class="muted">Загрузка папок…</div></aside>
        <div class="browser-splitter" id="browserSplitter" role="separator" aria-label="Изменить ширину дерева каталогов" aria-orientation="vertical" aria-valuemin="10" aria-valuemax="90" aria-valuenow="60" tabindex="0"></div>
        <div class="track-area">
          <div class="pathline" id="currentPath">/ Музыка</div>
          <div class="track-list" id="trackList"><div class="empty-state">Выбери папку слева</div></div>
        </div>
      </div>
      <div class="upload-status" id="uploadStatus" aria-live="polite"></div>
    </section>

    <section class="player-panel">
      <div class="now-playing">
        <div class="disc" id="disc"><span>♪</span></div>
        <div class="track-meta"><div class="eyebrow">СЕЙЧАС ИГРАЕТ</div><div class="track-title" id="nowTitle">Ничего не играет</div><div class="track-subtitle" id="nowSubtitle">Выбери аудиофайл</div></div>
      </div>
      <div class="timeline">
        <span id="currentTime">00:00</span>
        <input id="seekBar" type="range" min="0" max="1000" value="0">
        <span id="duration">00:00</span>
      </div>
      <div class="controls">
        <button id="shuffleBtn" class="mode-button" title="Перемешать">SHUF</button>
        <button id="prevBtn" class="control-button" title="Предыдущий">|◀</button>
        <button id="playBtn" class="play-button" title="Воспроизвести">▶</button>
        <button id="stopBtn" class="control-button" title="Стоп">■</button>
        <button id="nextBtn" class="control-button" title="Следующий">▶|</button>
        <button id="repeatBtn" class="mode-button" title="Повтор">REP</button>
        <div class="volume-control"><span>VOL</span><input id="volumeBar" type="range" min="0" max="100" value="80"></div>
      </div>
    </section>
    <footer>WebAMP · ПРОСТО ПЛЕЕР КОТОРЫЙ НЕ ПЫТАЕТСЯ ТЕБЯ ТРАХНУТЬ</footer>
  </main>
  <audio id="audio" preload="metadata"></audio>
  <script src="/assets/js/app.js"></script>
  <script>
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/service-worker.js').catch(() => {});
  </script>
</body>
</html>

(() => {
  const $ = id => document.getElementById(id);
  const audio = $('audio');
  const state = {
    source: 'server',
    serverPath: '',
    localFiles: [],
    localUrls: new Map(),
    playlist: [],
    index: -1,
    shuffle: false,
    repeat: false,
    volume: Number(localStorage.getItem('winamp-volume') ?? 80) / 100,
    currentObjectUrl: null,
    tree: new Map()
  };

  const formatTime = seconds => {
    if (!Number.isFinite(seconds)) return '00:00';
    const value = Math.max(0, Math.floor(seconds));
    return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
  };
  const escapeHtml = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const isAudio = file => /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|weba)$/i.test(file.name);

  async function api(url, options = {}) {
    const response = await fetch(url, options);
    if (response.status === 401) location.href = '/login.php';
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Ошибка запроса');
    return data;
  }

  function setStatus(message, error = false) {
    $('uploadStatus').textContent = message;
    $('uploadStatus').classList.toggle('error', error);
  }

  // Разделитель меняет ширину колонок независимо на каждом устройстве.
  const splitter = $('browserSplitter');
  const browserContent = $('browserContent');
  const splitterStorageKey = 'webamp-tree-width';
  const minTreeWidth = 140;
  const minTrackWidth = 150;

  function setTreeWidth(ratio, save = false) {
    const width = browserContent.clientWidth;
    if (!width) return;

    const minRatio = minTreeWidth / width;
    const maxRatio = 1 - minTrackWidth / width;
    const clampedRatio = Math.min(maxRatio, Math.max(minRatio, ratio));

    browserContent.style.setProperty('--tree-pane-width', `${clampedRatio * 100}%`);
    splitter.setAttribute('aria-valuenow', String(Math.round(clampedRatio * 100)));

    if (save) localStorage.setItem(splitterStorageKey, String(clampedRatio));
  }

  const savedTreeWidth = Number(localStorage.getItem(splitterStorageKey));
  if (Number.isFinite(savedTreeWidth) && savedTreeWidth > 0 && savedTreeWidth < 1) {
    setTreeWidth(savedTreeWidth);
  }

  let draggingSplitter = false;

  splitter.addEventListener('pointerdown', event => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    draggingSplitter = true;
    splitter.setPointerCapture(event.pointerId);
    splitter.classList.add('dragging');
    document.body.classList.add('resizing-columns');
    event.preventDefault();
  });

  splitter.addEventListener('pointermove', event => {
    if (!draggingSplitter) return;
    const bounds = browserContent.getBoundingClientRect();
    setTreeWidth((event.clientX - bounds.left) / bounds.width, true);
  });

  function stopSplitterDrag() {
    if (!draggingSplitter) return;
    draggingSplitter = false;
    splitter.classList.remove('dragging');
    document.body.classList.remove('resizing-columns');
  }

  splitter.addEventListener('pointerup', stopSplitterDrag);
  splitter.addEventListener('pointercancel', stopSplitterDrag);
  splitter.addEventListener('lostpointercapture', stopSplitterDrag);

  splitter.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const current = parseFloat(getComputedStyle(browserContent).gridTemplateColumns);
    const width = browserContent.clientWidth;
    const step = event.shiftKey ? 40 : 15;
    setTreeWidth((current + (event.key === 'ArrowRight' ? step : -step)) / width, true);
  });

  window.addEventListener('resize', () => {
    const saved = Number(localStorage.getItem(splitterStorageKey));
    if (Number.isFinite(saved) && saved > 0 && saved < 1) setTreeWidth(saved);
  });

  function getTreeNode(path) {
    if (!state.tree.has(path)) state.tree.set(path, {loaded: false, expanded: false, children: []});
    return state.tree.get(path);
  }

  async function loadTreeChildren(path) {
    const node = getTreeNode(path);
    if (node.loaded) return node.children;
    const data = await api(`/api/list.php?path=${encodeURIComponent(path)}`);
    node.children = data.items.filter(item => item.type === 'folder').map(item => ({
      name: item.name, path: item.path
    }));
    node.loaded = true;
    return node.children;
  }

  async function loadFolder(path = '') {
    state.serverPath = path;
    try {
      const data = await api(`/api/list.php?path=${encodeURIComponent(path)}`);
      renderTree();
      renderTracks(data.items);
      $('currentPath').textContent = '/ Музыка' + (path ? ' / ' + path : '');
    } catch (error) {
      setStatus(error.message, true);
      throw error;
    }
  }

  function renderTree() {
    if (state.source === 'local') {
      $('folderTree').innerHTML = '<div class="tree-root">УСТРОЙСТВО</div><div class="tree-note">Выбранная папка отображается плоским списком с сохранением относительных путей.</div>';
      return;
    }
    const draw = (items, depth = 0) => items.map(item => {
      const node = getTreeNode(item.path);
      const hasChildren = !node.loaded || node.children.length > 0;
      const arrow = hasChildren ? (node.expanded ? '▾' : '▸') : '·';
      return `<div class="tree-node">
        <button class="tree-toggle ${hasChildren ? '' : 'spacer'}" data-action="toggle" data-path="${escapeHtml(item.path)}" aria-label="Раскрыть папку">${arrow}</button>
        <button class="tree-label ${state.serverPath === item.path ? 'selected' : ''}" data-action="select" data-path="${escapeHtml(item.path)}" style="padding-left:${5 + depth * 12}px">${escapeHtml(item.name)}</button>
      </div>` + (node.expanded ? `<div class="tree-children">${draw(node.children, depth + 1)}</div>` : '');
    }).join('');
    const root = getTreeNode('');
    $('folderTree').innerHTML = `<div class="tree-node tree-root">
      <button class="tree-toggle" data-action="toggle" data-path="">${root.expanded ? '▾' : '▸'}</button>
      <button class="tree-label ${state.serverPath === '' ? 'selected' : ''}" data-action="select" data-path="">Музыка</button>
    </div>${root.expanded ? draw(root.children) : ''}`;
  }

  $('folderTree').addEventListener('click', async event => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const path = button.dataset.path;
    if (button.dataset.action === 'select') {
      await loadFolder(path);
      return;
    }
    const node = getTreeNode(path);
    try {
      if (!node.loaded) await loadTreeChildren(path);
      node.expanded = !node.expanded;
      renderTree();
    } catch (error) {
      setStatus(error.message, true);
    }
  });

  function renderTracks(items) {
    state.playlist = items.filter(item => item.type === 'audio').map(item => ({...item, source: 'server'}));
    state.index = -1;
    renderPlaylist();
  }

  function renderPlaylist() {
    const list = $('trackList');
    if (!state.playlist.length) {
      list.innerHTML = '<div class="empty-state">В этой папке пока нет аудиофайлов</div>';
      return;
    }
    list.innerHTML = state.playlist.map((track, index) =>
      `<button class="track-row ${index === state.index ? 'playing' : ''}" data-index="${index}">
        <span class="track-number">${String(index + 1).padStart(2, '0')}</span>
        <span class="track-name">${escapeHtml(track.name)}</span>
        <span class="track-size">${track.size ? `${(track.size / 1048576).toFixed(1)} MB` : 'LOCAL'}</span>
      </button>`
    ).join('');
    list.querySelectorAll('[data-index]').forEach(button => button.addEventListener('dblclick', () => playIndex(Number(button.dataset.index))));
    list.querySelectorAll('[data-index]').forEach(button => button.addEventListener('click', () => {
      const index = Number(button.dataset.index);
      if (state.index === index && !audio.paused) return;
      playIndex(index);
    }));
  }

  function getTrackUrl(track) {
    if (track.source === 'local') return track.url;
    return `/api/stream.php?path=${encodeURIComponent(track.path)}`;
  }

  async function playIndex(index) {
    if (!state.playlist.length) return;
    if (index < 0) index = state.playlist.length - 1;
    if (index >= state.playlist.length) index = 0;
    state.index = index;
    const track = state.playlist[index];
    audio.src = getTrackUrl(track);
    audio.volume = state.volume;
    $('nowTitle').textContent = track.name;
    $('nowSubtitle').textContent = track.source === 'local' ? `Устройство · ${track.relativePath || track.name}` : `Сервер · ${track.path}`;
    $('disc').classList.add('spinning');
    renderPlaylist();
    try {
      await audio.play();
      $('playBtn').textContent = 'Ⅱ';
    } catch (error) {
      $('playBtn').textContent = '▶';
      setStatus('Не удалось запустить аудио. Проверь файл и доступ к потоку.', true);
    }
  }

  function next() {
    if (!state.playlist.length) return;
    if (state.shuffle && state.playlist.length > 1) {
      let nextIndex = state.index;
      while (nextIndex === state.index) nextIndex = Math.floor(Math.random() * state.playlist.length);
      playIndex(nextIndex);
    } else playIndex(state.index + 1);
  }

  function setSource(source) {
    state.source = source;
    document.querySelectorAll('.source-tab').forEach(tab => tab.classList.toggle('active', tab.dataset.source === source));
    $('sourceLabel').textContent = source === 'server' ? 'СЕРВЕРНАЯ МУЗЫКА' : 'МУЗЫКА УСТРОЙСТВА';
    $('uploadFilesBtn').classList.toggle('hidden', source !== 'server');
    $('uploadFolderBtn').classList.toggle('hidden', source !== 'server');
    $('chooseLocalFolderBtn').classList.toggle('hidden', source !== 'local');
    localStorage.setItem('winamp-source', source);
    state.index = -1;
    audio.pause();
    if (source === 'server') loadFolder(state.serverPath || '');
    else {
      $('folderTree').innerHTML = '<div class="tree-note">Выбери папку на устройстве кнопкой выше.</div>';
      renderLocalTracks();
    }
  }

  function renderLocalTracks() {
    state.playlist = state.localFiles.map(file => ({
      name: file.name,
      path: file.relativePath,
      relativePath: file.relativePath,
      source: 'local',
      url: state.localUrls.get(file)
    }));
    state.index = -1;
    renderPlaylist();
    $('currentPath').textContent = state.localFiles.length ? '/ Устройство' : '/ Выбери папку на устройстве';
  }

  function setLocalFiles(files) {
    // Объектные URL не копируют файлы в хранилище приложения: браузер читает выбранный файл напрямую.
    for (const url of state.localUrls.values()) URL.revokeObjectURL(url);
    state.localUrls.clear();
    state.localFiles = files.filter(isAudio).map(file => {
      state.localUrls.set(file, URL.createObjectURL(file));
      return Object.assign(file, {relativePath: file.webkitRelativePath || file.name});
    }).sort((a, b) => a.relativePath.localeCompare(b.relativePath, undefined, {numeric: true}));
    state.index = -1;
    renderLocalTracks();
    setStatus(`Найдено файлов: ${state.localFiles.length}`);
  }

  async function uploadFiles(fileList) {
    const files = Array.from(fileList).filter(isAudio);
    if (!files.length) return setStatus('Аудиофайлы не найдены', true);
    const form = new FormData();
    files.forEach(file => form.append('files[]', file, file.name));
    files.forEach(file => form.append('relative_paths[]', file.webkitRelativePath || file.name));
    setStatus(`Загрузка: 0 / ${files.length}`);
    try {
      const response = await fetch('/api/upload.php', {method: 'POST', body: form});
      if (response.status === 401) location.href = '/login.php';
      const result = await response.json();
      setStatus(`Загружено: ${result.uploaded}${result.failed?.length ? ` · ошибок: ${result.failed.length}` : ''}`, !!result.failed?.length);
      await loadFolder(state.serverPath);
      // После загрузки обновляем ветку дерева только там, где пользователь её уже раскрыл.
      state.tree.forEach((node, path) => { if (node.expanded) node.loaded = false; });
    } catch (error) {
      setStatus(error.message, true);
    }
  }

  $('uploadFilesBtn').addEventListener('click', () => $('fileInput').click());
  $('uploadFolderBtn').addEventListener('click', () => $('folderUploadInput').click());
  $('chooseLocalFolderBtn').addEventListener('click', () => $('localFolderInput').click());
  $('fileInput').addEventListener('change', event => uploadFiles(event.target.files));
  $('folderUploadInput').addEventListener('change', event => uploadFiles(event.target.files));
  $('localFolderInput').addEventListener('change', event => setLocalFiles(Array.from(event.target.files)));
  document.querySelectorAll('.source-tab').forEach(tab => tab.addEventListener('click', () => setSource(tab.dataset.source)));

  $('playBtn').addEventListener('click', async () => {
    if (!audio.src) {
      if (state.playlist.length) return playIndex(state.index < 0 ? 0 : state.index);
      return;
    }
    if (audio.paused) {
      try { await audio.play(); $('playBtn').textContent = 'Ⅱ'; } catch {}
    } else {
      audio.pause();
      $('playBtn').textContent = '▶';
    }
  });
  $('stopBtn').addEventListener('click', () => { audio.pause(); audio.currentTime = 0; $('playBtn').textContent = '▶'; });
  $('prevBtn').addEventListener('click', () => playIndex(state.index - 1));
  $('nextBtn').addEventListener('click', next);
  $('shuffleBtn').addEventListener('click', () => {
    state.shuffle = !state.shuffle;
    $('shuffleBtn').classList.toggle('active', state.shuffle);
  });
  $('repeatBtn').addEventListener('click', () => {
    state.repeat = !state.repeat;
    $('repeatBtn').classList.toggle('active', state.repeat);
  });
  $('volumeBar').value = Math.round(state.volume * 100);
  audio.volume = state.volume;
  $('volumeBar').addEventListener('input', event => {
    state.volume = Number(event.target.value) / 100;
    audio.volume = state.volume;
    localStorage.setItem('winamp-volume', event.target.value);
  });
  audio.addEventListener('timeupdate', () => {
    $('currentTime').textContent = formatTime(audio.currentTime);
    $('seekBar').value = audio.duration ? Math.round(audio.currentTime / audio.duration * 1000) : 0;
  });
  audio.addEventListener('loadedmetadata', () => $('duration').textContent = formatTime(audio.duration));
  $('seekBar').addEventListener('input', event => {
    if (audio.duration) audio.currentTime = audio.duration * Number(event.target.value) / 1000;
  });
  audio.addEventListener('play', () => { $('playBtn').textContent = 'Ⅱ'; $('disc').classList.add('spinning'); });
  audio.addEventListener('pause', () => { $('playBtn').textContent = '▶'; $('disc').classList.remove('spinning'); });
  audio.addEventListener('ended', () => {
    if (state.repeat) playIndex(state.index);
    else if (state.index < state.playlist.length - 1 || state.shuffle) next();
    else $('playBtn').textContent = '▶';
  });
  $('logoutBtn').addEventListener('click', async () => {
    await fetch('/api/logout.php', {method: 'POST'});
    location.href = '/login.php';
  });

  const savedSource = localStorage.getItem('winamp-source');
  if (savedSource === 'local' || savedSource === 'server') state.source = savedSource;
  document.querySelectorAll('.source-tab').forEach(tab => tab.classList.toggle('active', tab.dataset.source === state.source));
  $('sourceLabel').textContent = state.source === 'server' ? 'СЕРВЕРНАЯ МУЗЫКА' : 'МУЗЫКА УСТРОЙСТВА';
  $('uploadFilesBtn').classList.toggle('hidden', state.source !== 'server');
  $('uploadFolderBtn').classList.toggle('hidden', state.source !== 'server');
  $('chooseLocalFolderBtn').classList.toggle('hidden', state.source !== 'local');
  if (state.source === 'server') {
    // Сразу раскрываем только корень; остальные папки подгружаются по нажатию стрелки.
    getTreeNode('').expanded = true;
    loadTreeChildren('').then(() => { renderTree(); return loadFolder(''); }).catch(error => setStatus(error.message, true));
  } else renderLocalTracks();

  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('play', () => audio.play());
    navigator.mediaSession.setActionHandler('pause', () => audio.pause());
    navigator.mediaSession.setActionHandler('previoustrack', () => playIndex(state.index - 1));
    navigator.mediaSession.setActionHandler('nexttrack', next);
  }
})();

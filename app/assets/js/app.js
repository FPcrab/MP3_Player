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
    currentObjectUrl: null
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

  async function loadFolder(path = '') {
    state.serverPath = path;
    const data = await api(`/api/list.php?path=${encodeURIComponent(path)}`);
    renderTree();
    renderTracks(data.items);
    $('currentPath').textContent = '/ Музыка' + (path ? ' / ' + path : '');
  }

  async function getFolderTree(path = '', depth = 0) {
    if (depth > 12) return [];
    const data = await api(`/api/list.php?path=${encodeURIComponent(path)}`);
    const folders = data.items.filter(item => item.type === 'folder');
    const result = [];
    for (const folder of folders) {
      result.push(folder);
      folder.children = await getFolderTree(folder.path, depth + 1);
    }
    return result;
  }

  async function renderTree() {
    if (state.source === 'local') {
      $('folderTree').innerHTML = '<div class="tree-root">УСТРОЙСТВО</div><div class="tree-note">Выбранная папка отображается плоским списком с сохранением относительных путей.</div>';
      return;
    }
    try {
      const tree = await getFolderTree('');
      const draw = (items, depth = 0) => items.map(item =>
        `<button class="tree-item ${state.serverPath === item.path ? 'selected' : ''}" style="--depth:${depth}" data-path="${escapeHtml(item.path)}"><span>▸</span>${escapeHtml(item.name)}</button>` +
        draw(item.children || [], depth + 1)
      ).join('');
      $('folderTree').innerHTML = `<button class="tree-item ${state.serverPath === '' ? 'selected' : ''}" data-path=""><span>▾</span>Музыка</button>${draw(tree)}`;
      $('folderTree').querySelectorAll('[data-path]').forEach(button => button.addEventListener('click', () => loadFolder(button.dataset.path)));
    } catch (error) {
      $('folderTree').textContent = error.message;
    }
  }

  function renderTracks(items) {
    state.playlist = items.filter(item => item.type === 'audio').map(item => ({...item, source: 'server'}));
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
      setStatus('Браузер не разрешил воспроизведение. Нажми Play ещё раз.', true);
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
    form.append('relative_paths', JSON.stringify(files.map(file => file.webkitRelativePath || file.name)));
    // PHP получает массив относительных путей отдельным полем — отправляем их повторяющимися параметрами.
    form.delete('relative_paths');
    files.forEach(file => form.append('relative_paths[]', file.webkitRelativePath || file.name));
    setStatus(`Загрузка: 0 / ${files.length}`);
    try {
      const response = await fetch('/api/upload.php', {method: 'POST', body: form});
      if (response.status === 401) location.href = '/login.php';
      const result = await response.json();
      setStatus(`Загружено: ${result.uploaded}${result.failed?.length ? ` · ошибок: ${result.failed.length}` : ''}`, !!result.failed?.length);
      await loadFolder(state.serverPath);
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

  // Сохраняем только интерфейсные настройки конкретного браузера, не общую очередь.
  const savedSource = localStorage.getItem('winamp-source');
  if (savedSource === 'local' || savedSource === 'server') state.source = savedSource;
  document.querySelectorAll('.source-tab').forEach(tab => tab.classList.toggle('active', tab.dataset.source === state.source));
  $('sourceLabel').textContent = state.source === 'server' ? 'СЕРВЕРНАЯ МУЗЫКА' : 'МУЗЫКА УСТРОЙСТВА';
  $('uploadFilesBtn').classList.toggle('hidden', state.source !== 'server');
  $('uploadFolderBtn').classList.toggle('hidden', state.source !== 'server');
  $('chooseLocalFolderBtn').classList.toggle('hidden', state.source !== 'local');
  document.querySelectorAll('.source-tab').forEach(tab => tab.addEventListener('click', () => localStorage.setItem('winamp-source', tab.dataset.source)));
  if (state.source === 'server') loadFolder('');
  else renderLocalTracks();

  // Media Session подключает кнопки на гарнитуре и системном экране блокировки там, где это поддерживается.
  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('play', () => audio.play());
    navigator.mediaSession.setActionHandler('pause', () => audio.pause());
    navigator.mediaSession.setActionHandler('previoustrack', () => playIndex(state.index - 1));
    navigator.mediaSession.setActionHandler('nexttrack', next);
  }
})();

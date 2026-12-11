const mediaBridgeUrl = 'http://127.0.0.1:47812';
const isPaired = () => /^[a-f0-9]{64}$/.test(S.mediaPairing);
let mediaCapabilities = null;
let mediaStatusBusy = false;
let mediaCommandBusy = false;
let mediaBridgeFailed = false;
let mediaNoticeUntil = 0;
let mediaScrubbing = false;
let mediaPreview = null;
let mediaRenderedSecond = null;
let mediaNextFrame = 0;
let pendingSeek = null;
let windowsSample = null;
let networkProbe = { host: '', paired: false, result: null, nextAt: 0 };

const lyricsCache = new Map();
const lyrics = {
  key: '', result: null, controller: null, timer: null, rendered: '', index: null,
  trackLines: null, rows: [], before: 1, after: 1
};

function setMediaLabel(id, key) {
  const el = $(id);
  const label = t(key);
  el.title = label;
  el.setAttribute('aria-label', label);
}

function refreshMediaPanel() {
  const idle = musicIdle();
  const visible = shown('c-music');
  const can = mediaCapabilities || {};
  const playing = MU.state === MI.PLAYBACK_PLAYING;
  const enabled = S.musicControls && visible && !idle && !S.edit && !mediaCommandBusy;
  $('c-music').classList.toggle('mu-actions-off', !S.musicControls);
  $('c-lyrics').classList.toggle('off', !visible || !S.showLyrics);
  $('mu-open').classList.toggle('off', !can.open || idle);
  $('mu-open').disabled = !enabled;
  $('mu-previous').disabled = !enabled || !can.previous;
  $('mu-toggle').disabled = !enabled || !(playing ? can.pause : can.play);
  $('mu-next').disabled = !enabled || !can.next;
  $('mu-position').disabled = !enabled || !can.seek || !MU.dur;
  $('mu-toggle-icon').setAttribute('d', playing ? 'M9 5v14m6-14v14' : 'm9 5 11 7-11 7z');
  [['mu-controls', 'controls'], ['mu-open', 'open_app'], ['mu-previous', 'previous'],
    ['mu-toggle', playing ? 'pause' : 'play'], ['mu-next', 'next'], ['mu-position', 'seek'],
    ['lyrics-up', 'lyric_scroll_up'], ['lyrics-down', 'lyric_scroll_down']].forEach(([id, key]) => setMediaLabel(id, key));

  const feedback = $('mu-feedback');
  const message = !S.musicControls || idle ? '' : performance.now() < mediaNoticeUntil ? t('media_failed') :
    !DEMO && !isPaired() ? t('media_pairing') : mediaBridgeFailed ? t('media_unavailable') : '';
  const changed = feedback.textContent !== message;
  feedback.textContent = message;
  feedback.classList.toggle('off', !message);
  if (changed) autoFit();
  updateLyricsTrack();
  renderLyrics(mediaPosition());
}

function mediaPosition() {
  if (!MU.hasPosition) return 0;
  const elapsed = MU.state === MI.PLAYBACK_PLAYING ? (performance.now() - MU.at) / 1000 * (MU.rate || 1) : 0;
  return Math.min(MU.dur || Infinity, Math.max(0, MU.pos + elapsed));
}

function applyMediaTimeline(position, duration, { refresh = true, rate } = {}) {
  if (!Number.isFinite(position) || position < 0) return false;
  if (pendingSeek) {
    const now = performance.now();
    const limit = pendingSeek.confirmed ? 1.5 + (now - pendingSeek.at) / 1000 : 1.5;
    if (now < pendingSeek.until && Math.abs(position - pendingSeek.position) > limit) return false;
    pendingSeek = null;
  }
  if (Number.isFinite(duration) && duration > 0) MU.dur = duration;
  if (Number.isFinite(rate) && rate > 0 && rate <= 8) MU.rate = rate;
  MU.pos = Math.min(MU.dur || Infinity, position);
  MU.at = performance.now();
  MU.hasPosition = MU.dur > 0 || position > 0 || MU.hasPosition;
  if (refresh) {
    updateLyricsTrack();
    renderLyrics(mediaPosition());
  }
  return true;
}

function trackKey() {
  return JSON.stringify([MU.title, MU.artist, MU.album]);
}

function resetMediaTrack() {
  MU.pos = 0;
  MU.dur = 0;
  MU.rate = 1;
  MU.kind = '';
  MU.hasPosition = false;
  MU.at = performance.now();
  windowsSample = null;
  pendingSeek = null;
  mediaCapabilities = null;
  mediaPreview = null;
  mediaScrubbing = false;
  mediaRenderedSecond = null;
}

async function mediaRequest(action, data) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3800);
  try {
    const response = await fetch(`${mediaBridgeUrl}/${action}`, {
      method: 'POST', cache: 'no-store', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', 'X-VSC-Media': S.mediaPairing },
      body: JSON.stringify(data)
    });
    if (!response.ok) throw new Error(`Media helper: ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function updateMediaCapabilities() {
  if (DEMO || !isPaired() || mediaStatusBusy || mediaCommandBusy || !(S.musicControls || S.showLyrics) || !shown('c-music') || musicIdle()) return;
  const key = trackKey();
  mediaStatusBusy = true;
  try {
    const result = await mediaRequest('status', { title: MU.title, artist: MU.artist });
    if (key !== trackKey()) return;
    mediaCapabilities = result.capabilities;
    mediaBridgeFailed = false;
    if (result.kind) MU.kind = result.kind.toLowerCase();
    const sample = result.sample || null;
    if (result.duration > 0 && (!MU.hasPosition || (sample && sample !== windowsSample))) {
      if (applyMediaTimeline(result.position / 1000, result.duration / 1000, { refresh: false, rate: result.rate })) {
        windowsSample = sample;
      }
    }
  } catch {
    if (key !== trackKey()) return;
    mediaCapabilities = null;
    mediaBridgeFailed = true;
  } finally {
    mediaStatusBusy = false;
    refreshMediaPanel();
  }
}

async function sendMediaCommand(command, position) {
  if (S.edit || mediaCommandBusy || (!DEMO && !isPaired()) || !mediaCapabilities?.[command]) return;
  const key = trackKey();
  mediaCommandBusy = true;
  mediaNoticeUntil = 0;
  let seek;
  if (command === 'seek') {
    const now = performance.now();
    seek = { position, at: now, until: now + 4300, confirmed: false };
    pendingSeek = seek;
  }
  refreshMediaPanel();
  try {
    const result = DEMO ? { ok: true } : await mediaRequest('command', {
      command, title: MU.title, artist: MU.artist, source: mediaCapabilities.source,
      position: position == null ? undefined : Math.round(position * 1000)
    });
    if (key !== trackKey()) return;
    if (!result.ok) throw new Error('Command rejected');
    if (command === 'seek') {
      if (pendingSeek === seek) {
        const now = performance.now();
        pendingSeek = { position, at: now, until: now + 2000, confirmed: true };
        MU.pos = position;
        MU.at = now;
        MU.hasPosition = true;
      }
    }
    if (DEMO && (command === 'play' || command === 'pause')) {
      MU.pos = mediaPosition();
      MU.state = command === 'play' ? MI.PLAYBACK_PLAYING : MI.PLAYBACK_PAUSED;
      MU.at = performance.now();
      updateMusic();
    }
  } catch {
    if (pendingSeek === seek) pendingSeek = null;
    if (key === trackKey()) mediaNoticeUntil = performance.now() + 4500;
  } finally {
    mediaPreview = null;
    mediaCommandBusy = false;
    refreshMediaPanel();
    setTimeout(refreshMediaPanel, 4600);
    setTimeout(updateMediaCapabilities, 350);
  }
}

function renderNetworkPing(stats) {
  const display = $('ping');
  const label = $('ping-host');
  const host = S.pingHost;
  const paired = isPaired();
  if (host !== networkProbe.host || paired !== networkProbe.paired) networkProbe = { host, paired, result: null, nextAt: 0 };
  label.title = host || stats?.pingHost || '';
  let result = stats?.ping;
  let message = t('unreachable');
  if (!DEMO && host) {
    if (!networkProbe.result) message = t(paired ? 'ping_pending' : 'media_pairing');
    if (networkProbe.result?.error) message = t('ping_helper');
    if (networkProbe.result?.invalid) message = t('ping_invalid');
    result = networkProbe.result?.milliseconds;
    if (paired && shown('ping-row') && shown('c-net') && performance.now() >= networkProbe.nextAt) {
      const probe = networkProbe;
      probe.nextAt = performance.now() + 6000;
      mediaRequest('ping', { host }).then(response => { probe.result = response; }).catch(() => {
        probe.result = { error: true };
      }).finally(() => {
        if (probe === networkProbe) renderNetworkPing(last);
      });
    }
  }
  const measured = Number.isFinite(result);
  display.textContent = measured ? `${result} ms` : message;
  display.style.color = !measured ? 'var(--muted)' : result < 40 ? 'var(--accent)' : result < 100 ? 'var(--warm)' : 'var(--hot)';
}

function parseLrc(text) {
  const result = [];
  const offset = Number(text.match(/\[offset:([+-]?\d+)\]/i)?.[1] || 0) / 1000;
  for (const line of text.split(/\r?\n/)) {
    const stamps = [...line.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (!stamps.length) continue;
    const content = line.slice(stamps.at(-1).index + stamps.at(-1)[0].length).trim();
    for (const [, minutes, seconds, fraction] of stamps) {
      result.push({ time: Number(minutes) * 60 + Number(seconds) + Number(`0.${fraction || '0'}`) - offset, text: content });
    }
  }
  const lines = [];
  for (const cue of result.sort((a, b) => a.time - b.time)) {
    const previous = lines.at(-1);
    if (previous?.time !== cue.time) lines.push(cue);
    else if (cue.text && previous.text !== cue.text) previous.text = [previous.text, cue.text].filter(Boolean).join('\n');
  }
  return lines;
}

function lyricIndex(lines, position) {
  let low = 0, high = lines.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (lines[middle].time <= position) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

async function findLyrics(track, signal) {
  const params = new URLSearchParams({ track_name: track.title, artist_name: track.artist });
  if (track.album) params.set('album_name', track.album);
  const headers = { 'Lrclib-Client': 'Vertical System Clock/1.0 (https://steamcommunity.com/sharedfiles/filedetails/?id=3819232785)' };
  const base = 'https://lrclib.net/api';
  if (track.duration) {
    const response = await fetch(`${base}/get?${params}&duration=${Math.round(track.duration)}`, { signal, headers });
    if (response.ok) return await response.json();
    if (response.status !== 404) throw new Error(`Lyrics: ${response.status}`);
  }
  params.delete('album_name');
  const response = await fetch(`${base}/search?${params}`, { signal, headers });
  if (!response.ok) throw new Error(`Lyrics: ${response.status}`);
  const matches = await response.json();
  const normalize = value => String(value || '').normalize('NFKC').trim().toLowerCase();
  const exact = matches.filter(song => normalize(song.trackName) === normalize(track.title) &&
    normalize(song.artistName) === normalize(track.artist));
  const compatible = exact.filter(song => !track.duration || Math.abs(song.duration - track.duration) <= 5);
  const sameAlbum = compatible.filter(song => track.album && normalize(song.albumName) === normalize(track.album));
  const results = sameAlbum.length ? sameAlbum : compatible;
  return results.find(song => song.syncedLyrics) || results[0] || null;
}

function updateLyricsTrack() {
  const ready = S.showLyrics && shown('c-music') && !musicIdle();
  const video = MU.kind === 'video';
  const key = ready ? JSON.stringify([trackKey(), Math.round(MU.dur || 0), video]) : '';
  if (lyrics.key === key) return;
  clearTimeout(lyrics.timer);
  lyrics.controller?.abort();
  lyrics.key = key;
  lyrics.result = null;
  lyrics.rendered = '';
  if (!key) return;
  if (video || !MU.artist) {
    lyrics.result = { status: video ? 'lyric_video' : 'lyric_missing' };
    return;
  }
  if (DEMO) {
    lyrics.result = { lines: parseLrc('[01:10.00]A cidade ainda dorme\n[01:25.00]A manhã encontra a janela\n[01:40.00]E o céu desperta sem pressa') };
    return;
  }
  if (lyricsCache.has(key)) {
    lyrics.result = lyricsCache.get(key);
    return;
  }
  lyrics.timer = setTimeout(async () => {
    const controller = new AbortController();
    lyrics.controller = controller;
    const timeout = setTimeout(() => controller.abort(), 7500);
    try {
      const data = await findLyrics({ title: MU.title, artist: MU.artist, album: MU.album, duration: MU.dur }, controller.signal);
      if (lyrics.key !== key || lyrics.controller !== controller) return;
      const lines = parseLrc(data?.syncedLyrics || '');
      lyrics.result = { lines, plain: data?.plainLyrics, status: data?.instrumental ? 'lyric_instrumental' : 'lyric_missing' };
      lyricsCache.set(key, lyrics.result);
      if (lyricsCache.size > 40) lyricsCache.delete(lyricsCache.keys().next().value);
    } catch {
      if (lyrics.key === key && lyrics.controller === controller) lyrics.result = { status: 'lyric_error' };
    } finally {
      clearTimeout(timeout);
      if (lyrics.controller === controller) renderLyrics(mediaPosition());
    }
  }, 700);
}

function positionLyricTrack(animate = false) {
  const track = $('lyrics-track');
  const current = lyrics.rows[lyrics.index + 1];
  const height = $('lyrics-viewport').clientHeight;
  if (!current || !height) return;
  const anchor = height * (lyrics.before + .5) / (lyrics.before + lyrics.after + 1);
  const top = Math.max(0, Math.min(height - current.offsetHeight, anchor - current.offsetHeight / 2));
  track.classList.toggle('is-following', animate);
  track.style.transform = `translateY(${Math.round(top - current.offsetTop)}px)`;
}

function renderTimedLyrics(lines, newLines, previousIndex) {
  if (newLines) {
    lyrics.trackLines = lines;
    lyrics.rows = ['', ...lines.map(line => line.text)].map(text => {
      const row = document.createElement('div');
      row.className = 'lyrics-verse';
      row.textContent = text || '♪';
      return row;
    });
    $('lyrics-track').replaceChildren(...lyrics.rows);
  }
  const current = lyrics.index + 1;
  const first = Math.max(current === 0 ? 0 : 1, current - lyrics.before);
  const last = current + lyrics.after;
  for (const [index, row] of lyrics.rows.entries()) {
    const visible = index >= first && index <= last;
    row.classList.toggle('is-visible', visible);
    row.classList.toggle('is-current', index === current);
    row.setAttribute('aria-hidden', String(!visible));
  }
  $('lyrics-viewport').style.setProperty('--lyrics-context-count', lyrics.before + lyrics.after);
  positionLyricTrack(!newLines && previousIndex !== null && Math.abs(lyrics.index - previousIndex) === 1);
}

function renderLyrics(position) {
  if (!S.showLyrics || !shown('c-music')) return;
  const result = lyrics.result;
  const lines = result?.lines;
  const timed = !!(lines?.length && MU.hasPosition);
  const plain = !timed && (result?.plain || lines?.map(line => line.text).join('\n'));
  const offset = Math.max(-5000, Math.min(5000, Number(S.lyricsOffset) || 0));
  const before = Math.max(0, Math.min(5, Math.trunc(S.lyricsBefore) || 0));
  const after = Math.max(0, Math.min(5, Math.trunc(S.lyricsAfter) || 0));
  const index = timed ? lyricIndex(lines, position + offset / 1000) : -1;
  const status = !lyrics.key ? 'lyric_idle' : result ? result.status || 'lyric_missing' : 'lyric_loading';
  const view = JSON.stringify([lyrics.key, timed, !!plain, status, LANG, offset, before, after]);
  const newLines = timed && lyrics.trackLines !== lines;
  if (!newLines && lyrics.rendered === view && lyrics.index === index) return;
  if (lyrics.rendered !== view && plain && $('lyrics-text').textContent !== plain) {
    $('lyrics-text').textContent = plain;
    $('lyrics-text').scrollTop = 0;
  }
  const previousIndex = lyrics.index;
  lyrics.rendered = view;
  lyrics.index = index;
  lyrics.before = before;
  lyrics.after = after;
  $('lyrics-plain').classList.toggle('off', !plain);
  $('lyrics-lines').classList.toggle('off', timed || !!plain);
  $('lyrics-viewport').classList.toggle('off', !timed);
  if (timed) {
    renderTimedLyrics(lines, newLines, previousIndex);
  } else if (!plain) {
    const showContext = lyrics.key && result;
    $('lyrics-before').textContent = showContext ? MU.title : '';
    $('lyrics-current').textContent = t(status);
    $('lyrics-after').textContent = showContext ? (MU.artist || '') : '';
  }
  $('lyrics-offset').textContent = plain ? t('lyric_unsynced') : timed && offset ? `${offset > 0 ? '+' : '−'}${Math.abs(offset)} ms` : '';
}

function updateMusicProgress() {
  if (performance.now() < mediaNextFrame) return;
  mediaNextFrame = performance.now() + 40;
  updateLyricsTrack();
  if (!shown('c-music')) return;
  const actualPosition = mediaPosition();
  const position = mediaPreview ?? actualPosition;
  $('mu-prog').style.width = MU.dur ? `${position / MU.dur * 100}%` : '0%';
  const clock = MU.dur ? `${mmss(position)}|${mmss(MU.dur)}` : '|';
  if (clock !== mediaRenderedSecond) {
    const [elapsed, duration] = clock.split('|');
    $('mu-pos').textContent = elapsed;
    $('mu-dur').textContent = duration;
    mediaRenderedSecond = clock;
  }
  if (!mediaScrubbing && !mediaCommandBusy) {
    const range = $('mu-position');
    const maximum = String(MU.dur || 1);
    if (range.max !== maximum) {
      range.max = maximum;
      refreshMediaPanel();
    }
    range.value = position;
  }
  renderLyrics(actualPosition);
}

function initializeMedia() {
  if (DEMO) mediaCapabilities = { play: true, pause: true, seek: true };
  ['open', 'previous', 'next'].forEach(command => $(`mu-${command}`).addEventListener('click', () => sendMediaCommand(command)));
  $('mu-toggle').addEventListener('click', () => sendMediaCommand(MU.state === MI.PLAYBACK_PLAYING ? 'pause' : 'play'));
  const range = $('mu-position');
  range.addEventListener('mousedown', () => { mediaScrubbing = true; });
  range.addEventListener('input', () => { mediaPreview = Number(range.value); });
  range.addEventListener('change', () => {
    mediaScrubbing = false;
    sendMediaCommand('seek', Number(range.value));
  });
  addEventListener('mouseup', () => {
    if (!mediaScrubbing) return;
    setTimeout(() => {
      mediaScrubbing = false;
      if (!mediaCommandBusy) mediaPreview = null;
    }, 0);
  });
  range.addEventListener('blur', () => {
    mediaScrubbing = false;
    if (!mediaCommandBusy) mediaPreview = null;
  });
  ['up', 'down'].forEach(direction => $(`lyrics-${direction}`).addEventListener('click', () => {
    const text = $('lyrics-text');
    text.scrollTop += (direction === 'down' ? 1 : -1) * text.clientHeight * .85;
  }));
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(drawSpark).observe(document.querySelector('.net-graph'));
    const lyricResize = new ResizeObserver(() => positionLyricTrack());
    lyricResize.observe($('lyrics-viewport'));
    lyricResize.observe($('lyrics-track'));
  }
  if (!DEMO) setInterval(updateMediaCapabilities, 1700);
}

const DEFAULTS = { focus: 25, short: 5, long: 15 };
const MODES = {
  focus: { label: '專注', caption: '準備開始專注', running: '專注中，保持你的節奏', color: '#d85e43' },
  short: { label: '短休息', caption: '休息一下，伸展身體', running: '短暫休息，讓思緒呼吸', color: '#6d9b79' },
  long: { label: '長休息', caption: '好好休息，為下一輪充電', running: '長休息中，享受這段空檔', color: '#6d9b79' },
};
const $ = (selector) => document.querySelector(selector);
const todayKey = () => new Date().toLocaleDateString('en-CA');
const readJSON = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };

let settings = { ...DEFAULTS, ...readJSON('pomodoro-settings', {}) };
let stats = readJSON('pomodoro-stats', { date: todayKey(), sessions: 0 });
if (stats.date !== todayKey()) stats = { date: todayKey(), sessions: 0 };
let mode = 'focus';
let remaining = settings[mode] * 60;
let interval = null;
let running = false;
let endAt = 0;
let toastTimer;

const timeValue = $('#timeValue');
const startButton = $('#startButton');
const timerCard = $('.timer-card');

function persist() {
  localStorage.setItem('pomodoro-settings', JSON.stringify(settings));
  localStorage.setItem('pomodoro-stats', JSON.stringify(stats));
}

function formatTime(seconds) {
  const safe = Math.max(0, seconds);
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

function renderProgress() {
  const visual = $('#progressVisual');
  visual.replaceChildren();
  for (let i = 0; i < 8; i += 1) {
    const item = document.createElement('span');
    item.className = `progress-tomato${i < stats.sessions ? ' done' : i === stats.sessions && stats.sessions < 8 ? ' next' : ''}`;
    item.setAttribute('aria-hidden', 'true');
    visual.append(item);
  }
  $('#sessionCount').textContent = stats.sessions;
  $('#progressCount').textContent = Math.min(stats.sessions, 8);
}

function render() {
  timeValue.textContent = formatTime(remaining);
  const fillPercent = Math.max(0, Math.min(100, (1 - remaining / (settings[mode] * 60)) * 100));
  $('.timer-orbit').style.setProperty('--timer-fill', `${fillPercent}%`);
  $('#timerCaption').textContent = running ? MODES[mode].running : MODES[mode].caption;
  $('#statusText').textContent = running ? `${MODES[mode].label}進行中，專心做好眼前這件事` : (stats.sessions ? '做得很好，繼續保持這個節奏' : '一切就緒，開始你的第一個蕃茄鐘');
  startButton.querySelector('span:last-child').textContent = running ? '暫停' : (remaining < settings[mode] * 60 ? '繼續' : mode === 'focus' ? '開始專注' : '開始休息');
  startButton.querySelector('.play-icon').classList.toggle('pause-icon', running);
  timerCard.classList.toggle('is-running', running);
  timerCard.dataset.mode = mode;
  document.documentElement.style.setProperty('--mode-color', MODES[mode].color);
  document.title = `${formatTime(remaining)} · ${running ? MODES[mode].label : '蕃茄鐘'}`;
  document.querySelectorAll('.mode-button').forEach((button) => {
    const active = button.dataset.mode === mode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  });
  renderProgress();
}

function stopTimer() {
  clearInterval(interval);
  interval = null;
  running = false;
}

function startTimer() {
  if (running) {
    remaining = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
    stopTimer();
    render();
    return;
  }
  running = true;
  endAt = Date.now() + remaining * 1000;
  interval = setInterval(tick, 250);
  render();
}

function tick() {
  remaining = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
  if (remaining <= 0) completeMode();
  else render();
}

function completeMode() {
  stopTimer();
  if (mode === 'focus') {
    stats.sessions += 1;
    stats.date = todayKey();
    persist();
    mode = stats.sessions % 4 === 0 ? 'long' : 'short';
    showToast('專注完成！休息一下吧。');
  } else {
    mode = 'focus';
    showToast('休息結束，準備好開始下一輪了嗎？');
  }
  remaining = settings[mode] * 60;
  render();
  notifyComplete();
}

function notifyComplete() {
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(`${MODES[mode === 'focus' ? 'short' : 'focus'].label}結束`, { body: mode === 'focus' ? '回到專注，開始下一個蕃茄鐘。' : '做得很好！休息一下再繼續。' });
  }
}

function selectMode(nextMode) {
  stopTimer();
  mode = nextMode;
  remaining = settings[mode] * 60;
  render();
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 3200);
}

$('.mode-switch').addEventListener('click', (event) => {
  const button = event.target.closest('[data-mode]');
  if (button) selectMode(button.dataset.mode);
});
startButton.addEventListener('click', startTimer);
$('#resetButton').addEventListener('click', () => { stopTimer(); remaining = settings[mode] * 60; render(); });
$('#skipButton').addEventListener('click', () => {
  stopTimer();
  if (mode === 'focus') mode = stats.sessions > 0 && stats.sessions % 4 === 0 ? 'long' : 'short';
  else mode = 'focus';
  remaining = settings[mode] * 60;
  render();
});
window.addEventListener('keydown', (event) => {
  if (event.code === 'Space' && !event.repeat && !['INPUT', 'BUTTON'].includes(document.activeElement.tagName)) {
    event.preventDefault();
    startTimer();
  }
});

$('#settingsButton').addEventListener('click', () => {
  $('#focusMinutes').value = settings.focus;
  $('#shortMinutes').value = settings.short;
  $('#longMinutes').value = settings.long;
  $('#settingsDialog').showModal();
});
$('#settingsForm').addEventListener('submit', (event) => {
  if (event.submitter?.id !== 'saveSettings') return;
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const customSettings = {
    focus: Number($('#focusMinutes').value),
    short: Number($('#shortMinutes').value),
    long: Number($('#longMinutes').value),
  };
  const limits = { focus: 90, short: 30, long: 60 };
  if (Object.entries(customSettings).some(([key, value]) => !Number.isInteger(value) || value < 1 || value > limits[key])) return;
  settings = customSettings;
  stopTimer();
  remaining = settings[mode] * 60;
  persist();
  $('#settingsDialog').close();
  render();
  showToast('時間設定已儲存');
});
$('#settingsDialog').addEventListener('click', (event) => {
  if (event.target === event.currentTarget) event.currentTarget.close();
});

const dateFormatter = new Intl.DateTimeFormat('zh-TW', { month: 'long', day: 'numeric', weekday: 'long' });
$('#todayLabel').textContent = dateFormatter.format(new Date());
$('#progressDate').textContent = new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric' }).format(new Date());
render();

if ('Notification' in window && Notification.permission === 'default') {
  document.addEventListener('click', () => Notification.requestPermission(), { once: true });
}

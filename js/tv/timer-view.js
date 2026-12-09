// 타이머 화면. 평소에는 작게, 누르면 크게 펼쳐진다. 다른 기기와 동기화하지 않는다.
import { TimerModel, TIMER_PRESETS, formatMMSS } from './timer.js';

const SOUND_KEY = 'dashboard.timerSound';

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.4, 0.8].forEach((t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.value = 0.2;
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + 0.2);
    });
  } catch { /* 소리를 낼 수 없는 환경이면 무시 */ }
}

export function mountTimer(root) {
  const model = new TimerModel();
  model.setDuration(300);

  root.innerHTML = `
    <button type="button" class="timer-mini" id="timer-mini" aria-label="타이머 열기"><span id="timer-mini-display"></span><span class="timer-icon">눌러서 설정</span></button>
    <div class="timer-panel">
      <div id="timer-display" class="timer-display"></div>
      <div class="timer-row">
        ${TIMER_PRESETS.map((s) => `<button type="button" data-preset="${s}">${s / 60}분</button>`).join('')}
        <label class="timer-custom"><input id="timer-minutes" type="number" min="1" max="180" placeholder="분"><button type="button" id="timer-set">설정</button></label>
      </div>
      <div class="timer-row">
        <button type="button" id="timer-start" class="primary">시작</button>
        <button type="button" id="timer-pause">일시정지</button>
        <button type="button" id="timer-reset">초기화</button>
      </div>
      <div class="timer-row">
        <label class="timer-sound"><input id="timer-sound" type="checkbox"> 끝나면 소리</label>
        <button type="button" id="timer-close">닫기</button>
      </div>
    </div>`;

  const $ = (sel) => root.querySelector(sel);
  const sound = $('#timer-sound');
  sound.checked = localStorage.getItem(SOUND_KEY) === 'on';
  sound.addEventListener('change', () => localStorage.setItem(SOUND_KEY, sound.checked ? 'on' : 'off'));

  let lastState = model.state;
  function draw() {
    const now = Date.now();
    const state = model.update(now);
    if (state === 'done' && lastState !== 'done' && sound.checked) beep();
    lastState = state;
    const text = formatMMSS(model.remaining(now));
    $('#timer-display').textContent = text;
    $('#timer-mini-display').textContent = text;
    root.classList.toggle('is-done', state === 'done');
    root.classList.toggle('is-blinking', model.isBlinking(now));
    root.classList.toggle('is-running', state === 'running');
  }

  const setMinutes = (min) => { model.setDuration(min * 60); draw(); };
  $('#timer-mini').addEventListener('click', () => root.classList.add('is-open'));
  $('#timer-close').addEventListener('click', () => root.classList.remove('is-open'));
  root.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => setMinutes(Number(b.dataset.preset) / 60)));
  $('#timer-set').addEventListener('click', () => {
    const min = Number($('#timer-minutes').value);
    if (min >= 1 && min <= 180) setMinutes(Math.floor(min));
  });
  $('#timer-start').addEventListener('click', () => { model.start(Date.now()); draw(); });
  $('#timer-pause').addEventListener('click', () => { model.pause(Date.now()); draw(); });
  $('#timer-reset').addEventListener('click', () => { model.reset(); draw(); });

  draw();
  setInterval(draw, 250);
}

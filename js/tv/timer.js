// 타이머 모델. 시간은 호출하는 쪽이 밀리초로 넘겨준다.

export const TIMER_PRESETS = [60, 180, 300, 600];
export const DONE_BLINK_MS = 10000;

export function formatMMSS(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export class TimerModel {
  #duration = 0;
  #state = 'idle';
  #leftMs = 0; // paused/idle 상태에서 남은 시간
  #endsAt = 0; // running 상태에서 끝나는 시각
  #doneAt = 0;

  get state() { return this.#state; }
  get duration() { return this.#duration; }

  setDuration(sec) {
    this.#duration = Math.max(0, Math.floor(sec));
    this.reset();
  }

  start(nowMs) {
    if (this.#state === 'running' || this.#state === 'done' || this.#leftMs <= 0) return;
    this.#endsAt = nowMs + this.#leftMs;
    this.#state = 'running';
  }

  pause(nowMs) {
    if (this.#state !== 'running') return;
    this.#leftMs = Math.max(0, this.#endsAt - nowMs);
    this.#state = 'paused';
  }

  reset() {
    this.#leftMs = this.#duration * 1000;
    this.#state = 'idle';
  }

  update(nowMs) {
    if (this.#state === 'running' && nowMs >= this.#endsAt) {
      this.#leftMs = 0;
      this.#doneAt = this.#endsAt;
      this.#state = 'done';
    }
    return this.#state;
  }

  // 끝난 뒤 10초 동안만 깜빡이고, 그 뒤에는 빨간색으로 멈춰 있는다(수업 방해 방지).
  isBlinking(nowMs) {
    return this.#state === 'done' && nowMs - this.#doneAt < DONE_BLINK_MS;
  }

  remaining(nowMs) {
    const ms = this.#state === 'running' ? this.#endsAt - nowMs : this.#leftMs;
    return Math.max(0, Math.ceil(ms / 1000));
  }
}

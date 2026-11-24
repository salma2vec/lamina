/**
 * The timer of Today's practice. Pure; times are passed in, so it runs in Node.
 * States: 'ready' (before the start), 'running', 'paused', 'compare' (the
 * time ran out, the session was stopped, or Lamina's version was asked for).
 * A length of 0 means no timer: the clock counts up until it is stopped.
 */

/** Lengths offered, in seconds; 0 is "No timer". */
export const DURATIONS = [30, 60, 120, 300, 600, 1200, 0];

/** Plain label for a length in seconds. */
export function durationLabel(s) {
  if (!s) return 'No timer';
  if (s < 60) return `${s} seconds`;
  const m = s / 60;
  return `${m} minute${m === 1 ? '' : 's'}`;
}

export class Practice {
  /** @param {number} [seconds] length, 0 for no timer */
  constructor(seconds = 300) {
    this.seconds = seconds;
    this.state = 'ready';
    this.elapsed = 0;
    this.last = 0;
  }

  get timed() { return this.seconds > 0; }

  /** Milliseconds left, or Infinity without a timer. */
  get remaining() { return this.timed ? Math.max(0, this.seconds * 1000 - this.elapsed) : Infinity; }

  /** Change the length; only before the start. */
  setSeconds(s) {
    if (this.state !== 'ready') return;
    this.seconds = s;
    this.elapsed = 0;
  }

  /** Start, or resume after a pause. @param {number} now milliseconds */
  start(now) {
    if (this.state !== 'ready' && this.state !== 'paused') return;
    this.state = 'running';
    this.last = now;
  }

  /** @param {number} now milliseconds */
  pause(now) {
    if (this.state !== 'running') return;
    this.tick(now);
    if (this.state === 'running') this.state = 'paused';
  }

  /**
   * Advance the clock.
   * @param {number} now milliseconds
   * @returns {boolean} true when this tick ended the time
   */
  tick(now) {
    if (this.state !== 'running') return false;
    this.elapsed += now - this.last;
    this.last = now;
    if (!this.timed || this.elapsed < this.seconds * 1000) return false;
    this.elapsed = this.seconds * 1000;
    this.state = 'compare';
    return true;
  }

  /** Stop early: show Lamina's version. */
  compare() { this.state = 'compare'; }

  /** Back to the start with the same length. */
  reset() {
    this.state = 'ready';
    this.elapsed = 0;
  }

  /** Share of the time used, 0..1; 0 without a timer. */
  get progress() { return this.timed ? Math.min(1, this.elapsed / (this.seconds * 1000)) : 0; }

  /** The time left as mm:ss, or the time spent when there is no timer. */
  get clock() {
    const ms = this.timed ? this.remaining : this.elapsed;
    const s = this.timed ? Math.ceil(ms / 1000) : Math.floor(ms / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }
}

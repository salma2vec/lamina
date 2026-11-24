/** The tall slider on the left edge: the control changed most in the current step. */

export class PrimarySlider {
  /**
   * @param {HTMLElement} root the slider track
   * @param {{start?:()=>void, end?:()=>void}} [hooks] called when a drag starts and ends
   */
  constructor(root, hooks = {}) {
    this.root = root;
    this.fill = root.querySelector('.fill');
    this.mark = root.querySelector('.mark');
    this.hooks = hooks;
    /** {get, set, min, max, step, format} for the control shown, or null. */
    this.c = null;
    let dragging = false;
    const fromY = (y) => {
      const r = root.getBoundingClientRect();
      const t = 1 - Math.min(1, Math.max(0, (y - r.top) / r.height));
      const { min, max } = this.range();
      return min + (max - min) * t;
    };
    root.addEventListener('pointerdown', (e) => {
      if (!this.c) return;
      dragging = true;
      root.setPointerCapture(e.pointerId);
      root.classList.add('active');
      if (hooks.start) hooks.start();
      this.set(fromY(e.clientY));
      e.preventDefault();
    });
    root.addEventListener('pointermove', (e) => { if (dragging) this.set(fromY(e.clientY)); });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      root.classList.remove('active');
      if (hooks.end) hooks.end();
    };
    root.addEventListener('pointerup', end);
    root.addEventListener('pointercancel', end);
    root.addEventListener('keydown', (e) => {
      if (!this.c) return;
      const { min, max } = this.range();
      const step = (e.shiftKey ? 10 : 1) * (this.c.step || (max - min) / 100);
      const d = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: step * 10, PageDown: -step * 10 }[e.key];
      let v = null;
      if (d !== undefined) v = this.c.get() + d;
      else if (e.key === 'Home') v = max;
      else if (e.key === 'End') v = min;
      if (v === null) return;
      e.preventDefault();
      e.stopPropagation();
      this.set(v);
      if (hooks.end) hooks.end();
    });
  }

  range() {
    const c = this.c;
    return { min: typeof c.min === 'function' ? c.min() : c.min, max: typeof c.max === 'function' ? c.max() : c.max };
  }

  /**
   * Show a control, or nothing.
   * @param {{label:string, get:()=>number, set:(v:number)=>void, min:number|(()=>number), max:number|(()=>number), step?:number, format:(v:number)=>string}|null} c
   */
  show(c) {
    this.c = c;
    this.sync();
  }

  set(v) {
    const { min, max } = this.range();
    const s = this.c.step;
    let x = Math.min(max, Math.max(min, v));
    if (s) x = Math.min(max, Math.max(min, Math.round((x - min) / s) * s + min));
    this.c.set(+x.toFixed(6));
    this.sync();
  }

  /** Move the fill, mark and value to the current value. */
  sync() {
    const c = this.c;
    if (!c) return;
    const { min, max } = this.range();
    const v = c.get();
    const t = max > min ? Math.min(1, Math.max(0, (v - min) / (max - min))) : 0;
    // A range around zero fills from the middle; others fill from the bottom.
    const from = min < 0 && max > 0 ? (0 - min) / (max - min) : 0;
    const lo = Math.min(from, t), hi = Math.max(from, t);
    this.fill.style.bottom = `${(lo * 100).toFixed(2)}%`;
    this.fill.style.height = `${((hi - lo) * 100).toFixed(2)}%`;
    this.mark.style.top = `${((1 - t) * 100).toFixed(2)}%`;
    const text = c.format(v);
    this.root.setAttribute('aria-label', c.label);
    this.root.setAttribute('aria-valuemin', String(min));
    this.root.setAttribute('aria-valuemax', String(max));
    this.root.setAttribute('aria-valuenow', String(v));
    this.root.setAttribute('aria-valuetext', text);
    if (this.onSync) this.onSync(c.label, text);
  }
}

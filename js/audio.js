/* WebAudio 合成音效器：零外部音檔依賴，提供打擊、暴擊、傳奇掉落光柱鐘聲、升級與按鈕回饋 */
let ctx = null;
let enabled = true;

function ensureCtx() {
  if (!enabled) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function isSfxOn() {
  return enabled;
}

export function setSfxOn(val) {
  enabled = !!val;
  if (enabled) ensureCtx();
}

export function toggleSfx() {
  setSfxOn(!enabled);
  if (enabled) playClick();
  return enabled;
}

function tone(freq, dur, type = 'sine', vol = 0.08, delay = 0, slideTo = null) {
  const c = ensureCtx();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

let lastHitAt = 0;
export function playHit(isCrit = false) {
  const now = performance.now();
  if (!isCrit && now - lastHitAt < 55) return;
  lastHitAt = now;
  if (isCrit) {
    tone(320, 0.09, 'triangle', 0.09, 0, 150);
    tone(880, 0.12, 'sine', 0.07, 0.01, 1320);
  } else {
    tone(190, 0.06, 'triangle', 0.045, 0, 95);
  }
}

export function playLegendaryDrop() {
  /* 第 6 階段專屬橙紅傳奇掉落高光鐘聲 */
  tone(587.33, 0.35, 'triangle', 0.12, 0);
  tone(880.0, 0.42, 'sine', 0.13, 0.07);
  tone(1174.66, 0.62, 'sine', 0.14, 0.14);
  tone(1760.0, 0.75, 'triangle', 0.09, 0.22);
}

export function playRareDrop() {
  tone(660, 0.16, 'sine', 0.07, 0);
  tone(990, 0.22, 'sine', 0.07, 0.06);
}

export function playLevelUp() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    tone(f, 0.24, 'triangle', 0.09, i * 0.07);
  });
}

export function playClick() {
  tone(520, 0.045, 'sine', 0.04, 0, 680);
}

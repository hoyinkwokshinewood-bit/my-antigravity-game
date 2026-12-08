/* 《掛住去冒險 · 重生版》主程式入口：
   - 讀取 localStorage 自動存檔並結算離線／分頁切換放置收益
   - 預載關鍵 24 格精靈與 VFX，平滑隱藏開場載入畫面
   - 綁定舞台點擊執寶、虛擬搖桿、鍵盤 WASD 與副本舞台尺寸同步
   - 驅動 60fps requestAnimationFrame 戰鬥與 UI 主循環 */

import { preloadCriticalAssets } from './assets.js';
import { HEROES } from './data/world.js';
import { S, loadGame, saveGame } from './state.js';
import {
  world, recompileBuild, startRiftMap, updateWorld, renderWorld, pickupLoot,
} from './combat.js';
import {
  initDungeonBindings, isDungeonActive, updateAndRenderDungeon, closeDungeon, fitDgCanvas,
} from './dungeons.js';
import {
  initUI, syncHud, showDropToast, pushChatMessage,
  showManualBossClearModal, showOfflineRewardModal, renderSkillDockButtons,
} from './ui.js';

const stageCanvas = document.getElementById('stage');
const stageCtx = stageCanvas.getContext('2d');

export function fitStageCanvas() {
  const wrap = document.getElementById('stageWrap');
  if (!wrap) return;
  const rect = wrap.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  stageCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
  stageCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
  stageCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (isDungeonActive()) fitDgCanvas();
}

function bindStageInputs() {
  /* 點擊地面裝備名牌即刻拾取 */
  stageCanvas.addEventListener('pointerdown', (e) => {
    const rect = stageCanvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    for (let i = world.loots.length - 1; i >= 0; i--) {
      const l = world.loots[i];
      const box = l.screenLabelRect;
      if (box && sx >= box.x - 6 && sx <= box.x + box.w + 6 && sy >= box.y - 6 && sy <= box.y + box.h + 6) {
        pickupLoot(l);
        syncHud();
        return;
      }
    }
  });

  /* 手動模式左下虛擬搖桿 */
  const joy = document.getElementById('vJoy');
  const knob = document.getElementById('vJoyKnob');
  let activePid = null;

  const updateJoy = (e) => {
    const r = joy.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const dist = Math.hypot(dx, dy);
    const maxR = 35;
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    world.joyVec.x = dx / maxR;
    world.joyVec.y = dy / maxR;
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  };

  joy.addEventListener('pointerdown', (e) => {
    activePid = e.pointerId;
    joy.setPointerCapture(activePid);
    updateJoy(e);
  });
  joy.addEventListener('pointermove', (e) => {
    if (e.pointerId === activePid) updateJoy(e);
  });
  const endJoy = (e) => {
    if (e.pointerId === activePid) {
      activePid = null;
      world.joyVec.x = 0;
      world.joyVec.y = 0;
      knob.style.transform = 'translate(-50%, -50%)';
    }
  };
  joy.addEventListener('pointerup', endJoy);
  joy.addEventListener('pointercancel', endJoy);

  /* 桌面鍵盤 WASD／方向鍵支援 */
  window.addEventListener('keydown', (e) => {
    world.keys[e.key.toLowerCase()] = true;
  });
  window.addEventListener('keyup', (e) => {
    world.keys[e.key.toLowerCase()] = false;
  });

  /* 副本離開掣 */
  document.getElementById('dgExitBtn').onclick = () => closeDungeon();

  /* 視窗縮放與分頁切換放置時間戳結算 */
  window.addEventListener('resize', () => fitStageCanvas());

  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      saveGame();
    } else if (hiddenAt > 0) {
      const awaySec = Math.floor((Date.now() - hiddenAt) / 1000);
      hiddenAt = 0;
      if (awaySec >= 35) showOfflineRewardModal(awaySec);
    }
  });

  /* 每 12 秒定期自動存檔保底 */
  setInterval(() => saveGame(), 12000);
}

async function boot() {
  const { offlineSec } = loadGame();

  world.callbacks.onToast = showDropToast;
  world.callbacks.onChatSys = (msg) => pushChatMessage('world', 'sys', msg);
  world.callbacks.onBossClearManual = showManualBossClearModal;
  world.callbacks.onBuildChanged = () => renderSkillDockButtons();

  initDungeonBindings(document.getElementById('dgCanvas'), pushChatMessage, syncHud);

  const heroSpr = (HEROES[S.hero] || HEROES[0]).spr;
  const bootFill = document.getElementById('bootFill');
  const bootMsg = document.getElementById('bootMsg');

  await preloadCriticalAssets(heroSpr, S.mapTier, (ratio) => {
    const pct = Math.max(10, Math.round(ratio * 100));
    if (bootFill) bootFill.style.width = `${pct}%`;
    if (bootMsg) bootMsg.textContent = `正在載入 Q 版真圖精靈與裂隙特效… ${pct}%`;
  });

  recompileBuild();
  fitStageCanvas();
  startRiftMap(S.mapTier, true);
  bindStageInputs();
  initUI(fitStageCanvas);
  syncHud();

  const bootOv = document.getElementById('bootOverlay');
  if (bootOv) {
    bootOv.classList.add('fadeOut');
    setTimeout(() => bootOv.remove(), 380);
  }

  if (offlineSec >= 35) {
    showOfflineRewardModal(offlineSec);
  }

  let lastTs = performance.now();
  let hudTick = 0;
  function frame(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    if (isDungeonActive()) {
      updateAndRenderDungeon(dt);
    } else {
      updateWorld(dt);
      renderWorld(stageCanvas, stageCtx);
    }

    hudTick += dt;
    if (hudTick >= 0.1) {
      hudTick = 0;
      syncHud();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot();

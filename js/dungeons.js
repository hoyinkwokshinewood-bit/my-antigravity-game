/* 組隊副本與共鳴遺跡解謎引擎：
   - 徹底解決原版「副本未統一插槽／MP／新技能」問題：直接讀取玩家已編譯嘅 SkillInstance 與魔力池！
   - 全員真圖精靈：AI 隊友（糖糖／阿包／小葵／叉燒）全部以 24 格英雄真圖渲染，Boss 採用母檔 24 格暗影君主／沙漠巨像
   - 副本 1：鐵三角 5 人副本（坦拉小怪、補驅散回血、限時破盾、手動打斷讀條＋閃避紅圈；手動首通跌《分擔胸甲》並解鎖自動農本）
   - 副本 2：共鳴遺跡多人解謎（資訊分散喺隊伍聊天室，拼湊 3 枚符文次序解封再戰守護巨像，通關跌《同心戒指》） */

import { getHeroFrame, getMonsterFrame, getImage, vfxUrl } from './assets.js';
import { HEROES, FRIEND_MAP, PUZZLE_RUNES } from './data/world.js';
import { S, rnd, irnd, clamp, pick, fmt, makeLegendary, generateRandomItem, saveGame } from './state.js';
import { world, recompileBuild } from './combat.js';
import { playHit, playLegendaryDrop, playLevelUp } from './audio.js';
import { drawEquippedWeapons } from './weaponVisuals.js';

let dg = null;
let dgCanvas = null;
let dgCtx = null;
let onChatCallback = null;
let onHudUpdate = null;

export function initDungeonBindings(canvasEl, chatFn, hudFn) {
  dgCanvas = canvasEl;
  dgCtx = canvasEl.getContext('2d');
  onChatCallback = chatFn;
  onHudUpdate = hudFn;
}

export function isDungeonActive() {
  return !!dg;
}

function dgPushChat(senderId, text) {
  if (onChatCallback) onChatCallback('team', senderId, text);
  const feed = document.getElementById('dgChatFeed');
  if (!feed) return;
  const f = senderId === 'sys' ? null : FRIEND_MAP[senderId];
  const line = document.createElement('div');
  line.style.marginBottom = '4px';
  line.innerHTML = f
    ? `<b style="color:${f.color}">[${f.name}·${f.role}]</b> ${text}`
    : `<span style="color:var(--gold);font-weight:800">📢 ${text}</span>`;
  feed.appendChild(line);
  feed.scrollTop = feed.scrollHeight;
}

function showDgBanner(txt) {
  const el = document.getElementById('dgBanner');
  if (!el) return;
  el.textContent = txt;
  el.classList.remove('hidden');
  clearTimeout(showDgBanner._t);
  showDgBanner._t = setTimeout(() => el.classList.add('hidden'), 2600);
}

/* 啟動鐵三角 5 人副本 */
export function startTrinityDungeon(autoMode = false) {
  if (!world.compiled) recompileBuild();
  const cs = world.compiled.charStats;
  const overlay = document.getElementById('dungeonOverlay');
  overlay.classList.remove('hidden');
  document.getElementById('dgResultModal').classList.add('hidden');
  document.getElementById('dgChatFeed').innerHTML = '';

  document.getElementById('dgTitle').textContent = '🏰 鐵三角副本 · 深淵君主';
  document.getElementById('dgMechTags').innerHTML = [
    '1坦1補3輸出', '需【打斷】深淵讀條', '需集火破盾', '紅圈翻滾閃避',
  ].map((t) => `<span class="mtag">${t}</span>`).join('');
  document.getElementById('dgModePill').textContent = autoMode ? '🤖 自動農本' : '🕹️ 手動挑戰';

  fitDgCanvas();
  const W = dgCanvas.clientWidth || 380;
  const H = dgCanvas.clientHeight || 360;

  dg = {
    mode: 'trinity',
    auto: autoMode,
    over: false,
    t: 0,
    W,
    H,
    player: {
      x: W * 0.5, y: H * 0.72, face: 1,
      hp: cs.maxHp, maxHp: cs.maxHp,
      mp: cs.maxMp, maxMp: cs.maxMp,
      dodgeT: 0, dodgeCd: 0, atkT: 0, poisonT: 0, moving: false,
    },
    boss: {
      name: '深淵暗影君主', spr: 'shadowmonarch',
      x: W * 0.5, y: H * 0.27, r: 42,
      hp: 4200, maxHp: 4200,
      shield: 0, maxShield: 700, shieldT: 0,
      castT: 0, castDur: 2.8, stunT: 0, atkCd: 1.5, atkAnim: 0, hitFlash: 0,
    },
    mates: [
      { id: 'tang', role: '坦克', spr: 'knight',      x: W * 0.42, y: H * 0.42, hp: 900, maxHp: 900, atkCd: 1.1 },
      { id: 'bao',  role: '補師', spr: 'healer',      x: W * 0.24, y: H * 0.68, hp: 520, maxHp: 520, atkCd: 1.5 },
      { id: 'kui',  role: '輸出', spr: 'mage',        x: W * 0.76, y: H * 0.62, hp: 480, maxHp: 480, atkCd: 1.0 },
      { id: 'cha',  role: '輸出', spr: 'swordswoman', x: W * 0.62, y: H * 0.46, hp: 540, maxHp: 540, atkCd: 0.95 },
    ],
    adds: [],
    dangerCircles: [],
    beams: [],
    vfx: [],
    floats: [],
    eventTimer: 5.5,
    eventStep: 0,
    joy: { x: 0, y: 0 },
  };

  renderTrinityControls();
  dgPushChat('tang', '全員就位！我拉實暗影君主仇恨，大家睇實紅圈同讀條！');
  dgPushChat('bao', '放心輸出，中毒我會即刻驅散～');
}

/* 啟動共鳴遺跡多人線索解謎副本 */
export function startResonanceRuins() {
  if (!world.compiled) recompileBuild();
  const cs = world.compiled.charStats;
  const overlay = document.getElementById('dungeonOverlay');
  overlay.classList.remove('hidden');
  document.getElementById('dgResultModal').classList.add('hidden');
  document.getElementById('dgChatFeed').innerHTML = '';

  document.getElementById('dgTitle').textContent = '🏛️ 共鳴遺跡 · 符文解謎';
  document.getElementById('dgMechTags').innerHTML = [
    '線索分散隊伍聊天', '拼湊3枚符文開門', '跌橫向傳奇《同心戒指》',
  ].map((t) => `<span class="mtag">${t}</span>`).join('');
  document.getElementById('dgModePill').textContent = '🧩 合作解謎';

  fitDgCanvas();
  const W = dgCanvas.clientWidth || 380;
  const H = dgCanvas.clientHeight || 360;

  /* 隨機抽出 3 個不重複符文作為封印密碼，將線索分派俾三位 AI 隊友講喺聊天室！ */
  const shuffled = [...PUZZLE_RUNES].sort(() => Math.random() - 0.5);
  const answer = shuffled.slice(0, 3);

  dg = {
    mode: 'ruins',
    phase: 'puzzle', // 'puzzle' -> 'boss'
    auto: false,
    over: false,
    t: 0,
    W,
    H,
    answer,
    picked: [],
    player: {
      x: W * 0.5, y: H * 0.74, face: 1,
      hp: cs.maxHp, maxHp: cs.maxHp,
      mp: cs.maxMp, maxMp: cs.maxMp,
      dodgeT: 0, dodgeCd: 0, atkT: 0, moving: false,
    },
    boss: {
      name: '遺跡沙漠巨像', spr: 'desertcolossus',
      x: W * 0.5, y: H * 0.28, r: 44,
      hp: 3400, maxHp: 3400,
      shield: 0, maxShield: 0, shieldT: 0,
      castT: 0, castDur: 2.6, stunT: 0, atkCd: 1.5, atkAnim: 0, hitFlash: 0,
    },
    mates: [
      { id: 'tang', role: '坦克', spr: 'knight', x: W * 0.3, y: H * 0.56, hp: 900, maxHp: 900, atkCd: 1.1 },
      { id: 'bao',  role: '補師', spr: 'healer', x: W * 0.7, y: H * 0.56, hp: 540, maxHp: 540, atkCd: 1.4 },
      { id: 'kui',  role: '輸出', spr: 'mage',   x: W * 0.25, y: H * 0.74, hp: 500, maxHp: 500, atkCd: 1.0 },
    ],
    adds: [],
    dangerCircles: [],
    beams: [],
    vfx: [],
    floats: [],
    eventTimer: 7.0,
    eventStep: 0,
    joy: { x: 0, y: 0 },
  };

  renderRuinsPuzzleControls();
  dgPushChat('sys', '石門被三重古老符文鎖死！留意隊友喺聊天室報出各自畫面見到嘅線索：');
  setTimeout(() => {
    if (!dg || dg.mode !== 'ruins') return;
    dgPushChat('tang', `我呢邊左石柱刻住：【第 1 個符文係 ${answer[0].sym} ${answer[0].name}】！`);
  }, 450);
  setTimeout(() => {
    if (!dg || dg.mode !== 'ruins') return;
    dgPushChat('bao', `我祭壇水鏡照出嚟：【排最尾第 3 個係 ${answer[2].sym} ${answer[2].name}】～`);
  }, 1000);
  setTimeout(() => {
    if (!dg || dg.mode !== 'ruins') return;
    dgPushChat('kui', `搵到喇！中間壁畫發緊光：【第 2 個係 ${answer[1].sym} ${answer[1].name}】！快啲按次序撳符文開門！`);
  }, 1550);
}

export function closeDungeon() {
  dg = null;
  document.getElementById('dungeonOverlay').classList.add('hidden');
}

export function fitDgCanvas() {
  if (!dgCanvas) return;
  const wrap = document.getElementById('dgCanvasWrap');
  const rect = wrap.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  dgCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
  dgCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
  dgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (dg) {
    dg.W = rect.width;
    dg.H = rect.height;
  }
}

function renderTrinityControls() {
  const box = document.getElementById('dgControls');
  if (dg.auto) {
    box.innerHTML = `<div class="matePill">🤖 自動農本執行中（AI 自動走位、打斷與施放插槽技能）</div>`;
    return;
  }
  box.innerHTML = `
    <div id="dgJoy" style="width:78px;height:78px;border-radius:50%;border:1.5px solid rgba(240,210,155,0.38);background:rgba(12,17,26,0.36);backdrop-filter:blur(4px);position:relative;touch-action:none;">
      <div id="dgJoyKnob" style="width:32px;height:32px;border-radius:50%;background:radial-gradient(circle at 35% 35%,rgba(255,244,218,0.92),rgba(216,175,102,0.88));border:1px solid rgba(255,255,255,0.6);position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);"></div>
    </div>
    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end;">
      <button id="dgBtnInterrupt" class="btn gold small" type="button">⚡ 打斷</button>
      <button id="dgBtnDodge" class="btn blue small" type="button">💨 翻滾</button>
      <button id="dgBtnCast" class="btn primary" type="button">⚔️ 施放流派技</button>
    </div>
  `;

  /* 綁定副本搖桿 */
  const joy = document.getElementById('dgJoy');
  const knob = document.getElementById('dgJoyKnob');
  let pid = null;
  const upd = (e) => {
    const r = joy.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    const max = 28;
    if (d > max) { dx = (dx / d) * max; dy = (dy / d) * max; }
    if (dg) { dg.joy.x = dx / max; dg.joy.y = dy / max; }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  };
  joy.addEventListener('pointerdown', (e) => { pid = e.pointerId; joy.setPointerCapture(pid); upd(e); });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === pid) upd(e); });
  const reset = (e) => {
    if (e.pointerId === pid) {
      pid = null;
      if (dg) { dg.joy.x = 0; dg.joy.y = 0; }
      knob.style.transform = 'translate(-50%,-50%)';
    }
  };
  joy.addEventListener('pointerup', reset);
  joy.addEventListener('pointercancel', reset);

  document.getElementById('dgBtnCast').onclick = () => dgCastPlayerSkill();
  document.getElementById('dgBtnDodge').onclick = () => {
    if (!dg || dg.over || dg.player.dodgeCd > 0) return;
    dg.player.dodgeCd = 2.0;
    dg.player.dodgeT = 0.42;
    const vx = dg.joy.x || dg.player.face;
    const vy = dg.joy.y || 0;
    const len = Math.hypot(vx, vy) || 1;
    dg.player.x = clamp(dg.player.x + (vx / len) * 78, 28, dg.W - 28);
    dg.player.y = clamp(dg.player.y + (vy / len) * 78, 60, dg.H - 28);
  };
  document.getElementById('dgBtnInterrupt').onclick = () => {
    if (!dg || dg.over) return;
    if (dg.boss.castT > 0) {
      dg.boss.castT = 0;
      dg.boss.stunT = 2.5;
      showDgBanner('✅ 打斷成功！Boss 陷入暈眩！');
      dgPushChat('tang', '靚打斷！趁佢暈全力輸出！');
    } else {
      showDgBanner('Boss 未喺讀條狀態');
    }
  };
}

function renderRuinsPuzzleControls() {
  const box = document.getElementById('dgControls');
  const pickedStr = dg.picked.map((r) => `${r.sym}${r.name}`).join(' → ') || '請按聊天室線索依序點選 3 枚符文';
  box.innerHTML = `
    <div style="width:100%;background:rgba(14,19,29,0.9);backdrop-filter:blur(8px);border:1px solid rgba(240,185,56,0.45);border-radius:12px;padding:8px 10px;color:#fff;">
      <div style="font-size:11.5px;font-weight:700;color:#ffd97d;margin-bottom:6px;">🔮 封印序列：${pickedStr}</div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;">
        ${PUZZLE_RUNES.map((r) => `<button class="btn small" data-rune="${r.id}" type="button">${r.sym} ${r.name}</button>`).join('')}
      </div>
    </div>
  `;
  box.querySelectorAll('[data-rune]').forEach((btn) => {
    btn.onclick = () => {
      if (!dg || dg.phase !== 'puzzle') return;
      const rune = PUZZLE_RUNES.find((x) => x.id === btn.dataset.rune);
      if (!rune) return;
      dg.picked.push(rune);
      if (dg.picked.length < 3) {
        renderRuinsPuzzleControls();
        return;
      }
      const ok = dg.picked.every((p, idx) => p.id === dg.answer[idx].id);
      if (ok) {
        dg.phase = 'boss';
        showDgBanner('🔓 三重符文共鳴成功！守護巨像甦醒！');
        dgPushChat('kui', '開門喇！一齊打低沙漠巨像攞《同心戒指》！');
        renderTrinityControls();
      } else {
        showDgBanner('❌ 符文次序唔啱，再睇清楚下面隊友講嘅線索！');
        dg.picked = [];
        renderRuinsPuzzleControls();
      }
    };
  });
}

function dgCastPlayerSkill() {
  if (!dg || dg.over || dg.phase === 'puzzle') return;
  const instances = world.compiled?.instances || [];
  const pl = dg.player;
  if (pl.atkT > 0) return;

  /* 優先揀夠 MP 嘅攻擊插槽技能施放，真正統一流派構築！ */
  const atkList = instances.filter((i) => !i.isAura && !i.isGuard);
  const pool = atkList.length ? atkList : instances;
  const inst = pool.find((i) => pl.mp >= (i.isChannel ? i.chanCost : i.manaCost)) || pool[0];
  if (!inst) return;
  const cost = inst.isChannel ? inst.chanCost : inst.manaCost;
  if (pl.mp < cost) {
    dgFloat(pl.x, pl.y - 38, '魔力不足', '#6cb8ff', 12);
    return;
  }
  pl.mp -= cost;
  pl.atkT = clamp(inst.cd * 0.75, 0.22, 1.1);

  const target = dg.adds.find((a) => a.hp > 0) || dg.boss;
  const hits = Math.min(4, inst.projCount + (inst.chains > 0 ? 1 : 0));
  for (let h = 0; h < hits; h++) {
    const mult = h === 0 ? 1.0 : 0.42;
    let raw = rnd(inst.dmgMin, inst.dmgMax) * mult * 1.45;
    const isCrit = Math.random() * 100 < inst.critChance;
    if (isCrit) raw *= inst.critMult;
    const dmg = Math.max(4, Math.round(raw));
    applyDgDamage(target, dmg, inst.elemColor, isCrit);
  }

  dg.vfx.push({ name: inst.skill.vfx || 'slashwave', x: target.x, y: target.y, r: 78, t: 0, dur: 0.36 });
  dg.beams.push({ x1: pl.x, y1: pl.y - 22, x2: target.x, y2: target.y - 24, color: inst.elemColor, t: 0, dur: 0.2 });
}

function applyDgDamage(tgt, dmg, color, isCrit = false) {
  if (!tgt || tgt.hp <= 0) return;
  if (tgt.shield > 0) {
    const s = Math.min(tgt.shield, dmg);
    tgt.shield -= s;
    tgt.hp -= (dmg - s);
  } else {
    tgt.hp -= dmg;
  }
  tgt.hitFlash = 0.12;
  playHit(isCrit);
  dgFloat(tgt.x + rnd(-14, 14), tgt.y - 42, isCrit ? `💥${fmt(dmg)}` : `${fmt(dmg)}`, isCrit ? '#ffd43b' : color, isCrit ? 17 : 13);

  if (dg && tgt === dg.boss && dg.boss.hp <= 0) {
    finishDungeon(true);
  }
}

function dgFloat(x, y, txt, color, size = 13) {
  if (!dg) return;
  dg.floats.push({ x, y, txt, color, size, t: 0, dur: 0.8 });
}

export function updateAndRenderDungeon(dt) {
  if (!dg) return;
  if (!dg.over) stepDungeon(dt);
  drawDungeon();
}

function stepDungeon(dt) {
  dg.t += dt;
  const pl = dg.player;
  const boss = dg.boss;
  const cs = world.compiled.charStats;

  pl.mp = Math.min(pl.maxMp, pl.mp + cs.mpRegen * dt);
  pl.hp = Math.min(pl.maxHp, pl.hp + cs.lifeRegen * dt);
  if (pl.atkT > 0) pl.atkT -= dt;
  if (pl.dodgeT > 0) pl.dodgeT -= dt;
  if (pl.dodgeCd > 0) pl.dodgeCd -= dt;

  if (dg.phase === 'puzzle') return;

  /* 玩家移動（手動搖桿／WASD 或 自動避紅圈打 Boss） */
  let mx = dg.joy.x;
  let my = dg.joy.y;
  if (world.keys.w || world.keys.arrowup) my -= 1;
  if (world.keys.s || world.keys.arrowdown) my += 1;
  if (world.keys.a || world.keys.arrowleft) mx -= 1;
  if (world.keys.d || world.keys.arrowright) mx += 1;

  if (dg.auto) {
    const danger = dg.dangerCircles.find((c) => Math.hypot(pl.x - c.x, pl.y - c.y) < c.r + 18);
    if (danger) {
      mx = pl.x - danger.x;
      my = pl.y - danger.y;
    } else {
      const d = Math.hypot(boss.x - pl.x, boss.y + 85 - pl.y);
      if (d > 40) { mx = boss.x - pl.x; my = boss.y + 85 - pl.y; }
    }
    if (boss.castT > 0 && boss.castT < 1.2) {
      boss.castT = 0;
      boss.stunT = 2.2;
      showDgBanner('🤖 自動打斷絕招！');
    }
    if (pl.atkT <= 0) dgCastPlayerSkill();
  }

  const mLen = Math.hypot(mx, my);
  if (mLen > 0.12) {
    const sp = (pl.dodgeT > 0 ? 270 : 155) * dt;
    pl.x = clamp(pl.x + (mx / mLen) * sp, 26, dg.W - 26);
    pl.y = clamp(pl.y + (my / mLen) * sp, 64, dg.H - 24);
    pl.face = mx >= 0 ? 1 : -1;
    pl.moving = true;
  } else {
    pl.moving = false;
  }

  if (pl.poisonT > 0) {
    pl.poisonT -= dt;
    pl.hp -= 12 * dt;
  }

  /* AI 鐵三角隊友行動 */
  for (const m of dg.mates) {
    m.atkCd -= dt;
    if (m.atkCd <= 0) {
      if (m.role === '坦克') {
        m.atkCd = 1.2;
        const tgt = dg.adds.find((a) => a.hp > 0) || boss;
        applyDgDamage(tgt, irnd(22, 34), '#7fb2f0', false);
      } else if (m.role === '補師') {
        m.atkCd = 1.45;
        if (pl.poisonT > 0) {
          pl.poisonT = 0;
          dgFloat(pl.x, pl.y - 36, '✨ 驅散劇毒', '#8fe3b0', 12.5);
        }
        const party = [pl, ...dg.mates].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
        const low = party[0];
        if (low.hp < low.maxHp * 0.92) {
          low.hp = Math.min(low.maxHp, low.hp + 65);
          dgFloat(low.x, low.y - 32, '+65', '#5ee08a', 13);
        } else {
          applyDgDamage(boss, 18, '#8fe3b0', false);
        }
      } else {
        m.atkCd = 1.0;
        const tgt = dg.adds.find((a) => a.hp > 0) || boss;
        applyDgDamage(tgt, irnd(36, 56), '#ffd166', false);
      }
    }
  }

  /* Boss 機制循環 */
  if (boss.hitFlash > 0) boss.hitFlash -= dt;
  if (boss.stunT > 0) {
    boss.stunT -= dt;
  } else {
    if (boss.castT > 0) {
      boss.castT -= dt;
      if (boss.castT <= 0) {
        showDgBanner('💥 深淵爆裂引爆！');
        for (let i = 0; i < 3; i++) {
          dg.dangerCircles.push({
            x: clamp(pl.x + rnd(-65, 65), 40, dg.W - 40),
            y: clamp(pl.y + rnd(-45, 45), 75, dg.H - 40),
            r: 54, t: 0, dur: 0.95,
          });
        }
      }
    }

    if (boss.shield > 0) {
      boss.shieldT -= dt;
      if (boss.shieldT <= 0 && boss.shield > 0) {
        boss.shield = 0;
        showDgBanner('💥 破盾失敗！全隊受衝擊！');
        pl.hp -= pl.maxHp * 0.28;
      }
    }

    boss.atkCd -= dt;
    if (boss.atkCd <= 0 && boss.castT <= 0) {
      boss.atkCd = 1.45;
      const tank = dg.mates[0];
      const d = irnd(28, 42);
      tank.hp = Math.max(50, tank.hp - d);
      dgFloat(tank.x, tank.y - 32, `-${d}`, '#ff5c77', 12);
    }

    dg.eventTimer -= dt;
    if (dg.eventTimer <= 0) {
      dg.eventTimer = 9.5;
      triggerBossMechanism();
    }
  }

  /* 紅圈倒數與命中 */
  for (let i = dg.dangerCircles.length - 1; i >= 0; i--) {
    const c = dg.dangerCircles[i];
    c.t += dt;
    if (c.t >= c.dur) {
      if (Math.hypot(pl.x - c.x, pl.y - c.y) <= c.r && pl.dodgeT <= 0) {
        pl.hp -= pl.maxHp * 0.24;
        dgFloat(pl.x, pl.y - 38, '💥 中紅圈！', '#ff4d6d', 15);
      }
      dg.vfx.push({ name: 'explosion', x: c.x, y: c.y, r: c.r, t: 0, dur: 0.3 });
      dg.dangerCircles.splice(i, 1);
    }
  }

  /* 小怪更新 */
  for (let i = dg.adds.length - 1; i >= 0; i--) {
    const a = dg.adds[i];
    if (a.hp <= 0) { dg.adds.splice(i, 1); continue; }
    const tank = dg.mates[0];
    const d = Math.hypot(tank.x - a.x, tank.y - a.y);
    if (d > 26) {
      a.x += ((tank.x - a.x) / d) * 65 * dt;
      a.y += ((tank.y - a.y) / d) * 65 * dt;
    }
  }

  dg.vfx = dg.vfx.filter((f) => { f.t += dt; return f.t < f.dur; });
  dg.beams = dg.beams.filter((b) => { b.t += dt; return b.t < b.dur; });
  dg.floats = dg.floats.filter((f) => { f.t += dt; f.y -= 24 * dt; return f.t < f.dur; });

  if (pl.hp <= 0) finishDungeon(false);
}

function triggerBossMechanism() {
  const step = dg.eventStep++ % 4;
  if (step === 0) {
    dg.boss.castT = dg.boss.castDur;
    showDgBanner('⚠️ Boss 讀條「深淵爆裂」—— 快撳【⚡ 打斷】！');
  } else if (step === 1) {
    showDgBanner('👾 Boss 召喚虛空小鬼！糖糖嘲諷拉怪中！');
    for (let i = 0; i < 3; i++) {
      dg.adds.push({
        spr: 'voidimp', x: dg.boss.x + rnd(-90, 90), y: dg.boss.y + 40 + rnd(0, 40),
        hp: 260, maxHp: 260, hitFlash: 0,
      });
    }
    dgPushChat('tang', '小怪拉實晒，清埋佢哋！');
  } else if (step === 2) {
    dg.boss.shield = dg.boss.maxShield;
    dg.boss.shieldT = 8.0;
    showDgBanner('🛡️ Boss 展開深淵護盾！8 秒內集火擊破！');
    dgPushChat('cha', '開盾喇！技能全開灌爆佢！');
  } else {
    dg.player.poisonT = 3.5;
    dg.dangerCircles.push({ x: dg.player.x, y: dg.player.y, r: 58, t: 0, dur: 1.25 });
    showDgBanner('☠️ 劇毒紅圈來襲！快翻滾離開紅圈！');
  }
}

function finishDungeon(win) {
  if (!dg || dg.over) return;
  dg.over = true;
  const modal = document.getElementById('dgResultModal');
  const card = document.getElementById('dgResultCard');
  modal.classList.remove('hidden');

  if (win) {
    playLevelUp();
    let rewardHtml = '';
    if (dg.mode === 'trinity') {
      const firstManual = !dg.auto && !S.dgCleared;
      S.dgCleared = true;
      S.gold += 480;
      S.honor += dg.auto ? 10 : 28;
      S.legShard += 3;
      if (firstManual || !S.bag.some((i) => i.leg === 'leg_shareplate')) {
        const leg = makeLegendary('leg_shareplate');
        S.bag.unshift(leg);
        S.newLootCount++;
        playLegendaryDrop();
        rewardHtml = `<p style="color:var(--rar3);font-weight:900;">🌟 獲得副本專屬橫向傳奇：《分擔胸甲》！</p>`;
      } else {
        const extra = generateRandomItem(S.mapTier, 2);
        S.bag.unshift(extra);
        rewardHtml = `<p>獲得黃裝：<b>${extra.name}</b></p>`;
      }
      rewardHtml += `<p>金幣 +480 · 榮譽 +${dg.auto ? 10 : 28} · 傳奇碎片 +3</p><p class="up">✅ 自動農本模式已永久解鎖！</p>`;
    } else {
      S.ruinsCleared++;
      S.gold += 520;
      S.honor += 35;
      S.friendCoin += 12;
      S.legShard += 4;
      const ring = makeLegendary('leg_bondring');
      S.bag.unshift(ring);
      S.newLootCount++;
      playLegendaryDrop();
      rewardHtml = `
        <p style="color:var(--rar3);font-weight:900;">🌟 解謎通關專屬傳奇：《同心戒指》！</p>
        <p>金幣 +520 · 榮譽 +35 · 友情幣 +12 · 傳奇碎片 +4</p>
      `;
    }
    saveGame();
    if (onHudUpdate) onHudUpdate();
    card.innerHTML = `
      <h3 style="margin:0 0 8px;">🎉 副本討伐成功！</h3>
      ${rewardHtml}
      <div class="rowBtns"><button id="dgDoneBtn" class="btn primary full" type="button">返回裂隙刷圖</button></div>
    `;
  } else {
    card.innerHTML = `
      <h3 style="margin:0 0 8px;">😵 挑戰失敗…</h3>
      <p style="font-size:13px;">貼士：Boss 讀條時撳【⚡ 打斷】，腳下出紅圈時撳【💨 翻滾】，或者換套高吸血／護盾傳奇再戰！</p>
      <div class="rowBtns">
        <button id="dgRetryBtn" class="btn teal" type="button">再試一次</button>
        <button id="dgDoneBtn" class="btn" type="button">返回刷圖</button>
      </div>
    `;
    const retry = document.getElementById('dgRetryBtn');
    if (retry) {
      retry.onclick = () => (dg.mode === 'trinity' ? startTrinityDungeon(dg.auto) : startResonanceRuins());
    }
  }
  document.getElementById('dgDoneBtn').onclick = () => closeDungeon();
}

function drawDungeon() {
  if (!dgCtx || !dg) return;
  const c = dgCtx;
  const { W, H, boss, player } = dg;

  const grad = c.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, dg.mode === 'ruins' ? '#3a2b1c' : '#221838');
  grad.addColorStop(1, dg.mode === 'ruins' ? '#1e1610' : '#120d20');
  c.fillStyle = grad;
  c.fillRect(0, 0, W, H);

  /* 地面魔法陣紋 */
  c.strokeStyle = 'rgba(255, 215, 130, 0.14)';
  c.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    c.beginPath();
    c.ellipse(W / 2, H * 0.48, i * 58, i * 34, 0, 0, Math.PI * 2);
    c.stroke();
  }

  /* 紅圈預警 */
  for (const dc of dg.dangerCircles) {
    const p = clamp(dc.t / dc.dur, 0, 1);
    c.save();
    c.fillStyle = 'rgba(236, 67, 102, 0.28)';
    c.beginPath();
    c.ellipse(dc.x, dc.y, dc.r, dc.r * 0.65, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#ff5c77';
    c.lineWidth = 3;
    c.beginPath();
    c.ellipse(dc.x, dc.y, dc.r * p, dc.r * 0.65 * p, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  /* 24 格巨型 Boss 真圖精靈 */
  const bImg = getMonsterFrame(boss.spr, boss.hitFlash > 0 ? 'hit' : 'idle', dg.t, 0);
  if (bImg) {
    const bh = 132;
    const bw = bh * (bImg.naturalWidth / Math.max(1, bImg.naturalHeight));
    c.save();
    if (dg.phase === 'puzzle') c.filter = 'grayscale(0.75) brightness(0.7)';
    else if (boss.hitFlash > 0) c.filter = 'brightness(2.2)';
    c.drawImage(bImg, boss.x - bw / 2, boss.y - bh + 28, bw, bh);
    c.restore();
  }

  /* Boss 血條與讀條／護盾 */
  const barW = Math.min(240, W - 40);
  const bx = W / 2 - barW / 2;
  c.fillStyle = 'rgba(0,0,0,0.75)';
  c.fillRect(bx - 2, 12, barW + 4, 14);
  c.fillStyle = '#ec4366';
  c.fillRect(bx, 14, barW * clamp(boss.hp / boss.maxHp, 0, 1), 10);
  if (boss.shield > 0) {
    c.fillStyle = '#4cc9f0';
    c.fillRect(bx, 25, barW * clamp(boss.shield / boss.maxShield, 0, 1), 5);
  }
  c.fillStyle = '#fff';
  c.font = '900 11px "Noto Sans TC", sans-serif';
  c.textAlign = 'center';
  c.fillText(
    dg.phase === 'puzzle' ? '🔒 符文封印中' : `${boss.name} (${fmt(Math.max(0, boss.hp))})`,
    W / 2,
    23
  );
  if (boss.castT > 0) {
    const cp = 1 - boss.castT / boss.castDur;
    c.fillStyle = '#ffd166';
    c.fillRect(bx, 32, barW * cp, 6);
  }

  /* 小怪真圖 */
  for (const a of dg.adds) {
    const aImg = getMonsterFrame(a.spr, 'run', dg.t, 0);
    if (aImg) c.drawImage(aImg, a.x - 28, a.y - 48, 56, 56);
  }

  /* AI 隊友（全員 24 格英雄真圖精靈！） */
  for (const m of dg.mates) {
    const f = FRIEND_MAP[m.id];
    const mImg = getHeroFrame(m.spr, 'idle', (Math.floor(dg.t * 6) % 4) + 1);
    if (mImg) {
      const mh = 68;
      const mw = mh * (mImg.naturalWidth / Math.max(1, mImg.naturalHeight));
      c.drawImage(mImg, m.x - mw / 2, m.y - mh + 10, mw, mh);
    }
    c.font = '900 10.5px "Noto Sans TC", sans-serif';
    c.fillStyle = f?.color || '#fff';
    c.textAlign = 'center';
    c.fillText(`${f?.name}·${m.role}`, m.x, m.y - 60);
  }

  /* 玩家英雄真圖精靈＋實時神兵外觀 */
  const hDef = HEROES[S.hero] || HEROES[0];
  const pImg = getHeroFrame(hDef.spr, player.moving ? 'run' : 'idle', (Math.floor(dg.t * 10) % 4) + 1);
  if (pImg) {
    const ph = 78;
    const pw = ph * (pImg.naturalWidth / Math.max(1, pImg.naturalHeight));
    c.save();
    c.translate(player.x, player.y + 10);
    c.scale(player.face, 1);
    c.drawImage(pImg, -pw / 2, -ph, pw, ph);
    c.restore();
  }
  drawEquippedWeapons(c, {
    x: player.x,
    y: player.y,
    face: player.face,
    state: player.moving ? 'Move' : 'Idle',
    animT: dg.t,
    casting: player.atkT > 0.08 ? { phase: 'rec', t: 0.1, dur: 0.2 } : null,
    isChanneling: false,
    mainItem: S.equipped['主手'] || null,
    offItem: S.equipped['副手'] || null,
    scale: 0.96,
  });

  /* 光束與加色 VFX */
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const b of dg.beams) {
    c.strokeStyle = b.color;
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(b.x1, b.y1);
    c.lineTo(b.x2, b.y2);
    c.stroke();
  }
  for (const fx of dg.vfx) {
    const img = getImage(vfxUrl(fx.name));
    if (img) {
      const D = fx.r * 2;
      c.globalAlpha = 1 - fx.t / fx.dur;
      c.drawImage(img, fx.x - D / 2, fx.y - D / 2, D, D);
    }
  }
  c.restore();

  /* 跳字 */
  for (const f of dg.floats) {
    c.font = `900 ${f.size}px "Noto Sans TC", sans-serif`;
    c.textAlign = 'center';
    c.fillStyle = f.color;
    c.fillText(f.txt, f.x, f.y);
  }

  /* 左上玩家副本血魔提示 */
  const partyHud = document.getElementById('dgPartyHud');
  if (partyHud) {
    partyHud.innerHTML = `
      <div class="matePill">❤️ 生命 ${Math.round(player.hp)}/${player.maxHp} · 💧 魔力 ${Math.round(player.mp)}/${player.maxMp}</div>
    `;
  }
}

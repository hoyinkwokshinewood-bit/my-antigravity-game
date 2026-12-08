/* 全面重製 · 動作戰術組隊副本引擎（v2）：
   - 3 大完整主題副本 × 3 階難度（普通／英雄／史詩）：
     1) 🏰 深淵王座（鐵三角 5 人 3 階段團本）：真實 4 根實體掩體石柱、扇形劈斬、打斷易傷、P2 雙虛空供能水晶破盾＋分擔隕石、P3 滅世衝擊波（即時渲染石柱陰影安全區躲避！）
     2) 🏛️ 共鳴遺跡（實地探索踩踏符文陣＋沙漠巨像）：唔再係簡陋問答盒！玩家親身走位或點擊地面踩上 6 座發光符文台解封巨像，再戰「旋轉太陽死光＋流沙漩渦」頭目戰！
     3) ⚡ 風暴尖塔（3 連波次無盡試煉）：T6 浮空懸崖圓盤戰場，連闖「雷霆先鋒 → 寒霜雙子 → 風暴古龍」三關！
   - 完整接通玩家實際插槽技能列（所有攻擊技／常駐光環／防禦護盾／治癒結界／戰吼全數獨立施放，晨光治癒陣仲會幫 AI 隊友一齊補血！）
   - 支援「點地移動＋虛擬搖桿＋WASD＋Space翻滾＋E打斷＋數字鍵1-4施放」全平台順手操控
   - 活生生嘅 24 格真圖 AI 隊友：自動走位閃紅圈、主動集合分擔隕石、P3 主動躲入石柱陰影、自動轉火水晶與小怪，並持對應武器出戰！ */

import { getHeroFrame, getMonsterFrame, getImage, mapGroundUrl, propUrl, vfxUrl } from './assets.js';
import { HEROES, FRIEND_MAP, PUZZLE_RUNES } from './data/world.js';
import { S, rnd, irnd, clamp, fmt, makeLegendary, generateRandomItem, saveGame } from './state.js';
import { world, recompileBuild } from './combat.js';
import { playHit, playClick, playLegendaryDrop, playLevelUp } from './audio.js';
import { drawEquippedWeapons } from './weaponVisuals.js';

export const DG_DIFFICULTIES = {
  normal: { key: 'normal', name: '普通', badge: '普通', hpMul: 1.0,  dmgMul: 1.0,  rewardMul: 1.0, color: '#63e6be' },
  heroic: { key: 'heroic', name: '英雄', badge: '英雄', hpMul: 1.55, dmgMul: 1.32, rewardMul: 1.5, color: '#74c0fc' },
  epic:   { key: 'epic',   name: '史詩', badge: '史詩', hpMul: 2.25, dmgMul: 1.68, rewardMul: 2.2, color: '#ffa94d' },
};

/* AI 隊友招牌武器外觀（令隊友都有真實武器視覺！） */
const MATE_WEAPONS = {
  tang: { main: { name: '裂隙長劍', baseKey: 'iron_sword' }, off: { name: '荊棘壁壘', leg: 'leg_thornshield' } },
  bao:  { main: { name: '碎星法杖', leg: 'leg_starstaff' },  off: { name: '奧術稜鏡', leg: 'leg_arcaneprism' } },
  kui:  { main: { name: '碎星法杖', leg: 'leg_starstaff' },  off: { name: '熾焰秘典', leg: 'leg_moltentome' } },
  cha:  { main: { name: '暴君之劍', leg: 'leg_tyrant' },     off: { name: '暴君之劍', leg: 'leg_tyrant' } },
  jian: { main: { name: '千羽長弓', leg: 'leg_thousandbow' }, off: { name: '回風箭袋', leg: 'leg_returnquiver' } },
};

let dg = null;
let dgCanvas = null;
let dgCtx = null;
let onChatCallback = null;
let onHudUpdate = null;
let canvasEventsBound = false;

export function initDungeonBindings(canvasEl, chatFn, hudFn) {
  dgCanvas = canvasEl;
  dgCtx = canvasEl.getContext('2d');
  onChatCallback = chatFn;
  onHudUpdate = hudFn;

  if (!canvasEventsBound && dgCanvas) {
    canvasEventsBound = true;
    /* 支援點擊／觸控副本戰場地面直接走位（避柱、踩符文、走位避光束超直覺！） */
    dgCanvas.addEventListener('pointerdown', (e) => {
      if (!dg || dg.over) return;
      const rect = dgCanvas.getBoundingClientRect();
      const tx = e.clientX - rect.left;
      const ty = e.clientY - rect.top;
      dg.moveTarget = { x: clamp(tx, 26, dg.W - 26), y: clamp(ty, 56, dg.H - 24), t: 0.45 };
      if (dg.auto) {
        // 手動點擊戰場時短暫覆蓋自動尋路 1.4 秒，方便微調走位
        dg.manualOverrideT = 1.4;
      }
    });

    /* 桌面快捷鍵：Space 翻滾、E 打斷、1-4 施放插槽技 */
    window.addEventListener('keydown', (e) => {
      if (!dg || dg.over) return;
      const k = e.key.toLowerCase();
      if (k === ' ') {
        e.preventDefault();
        triggerDungeonDodge();
      } else if (k === 'e') {
        triggerDungeonInterrupt();
      } else if (k >= '1' && k <= '6') {
        const idx = Number(k) - 1;
        dgCastSkillByIdx(idx);
      }
    });
  }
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
  line.style.marginBottom = '3px';
  line.innerHTML = f
    ? `<b style="color:${f.color}">[${f.name}·${f.role}]</b> ${text}`
    : `<span style="color:var(--gold);font-weight:800">📢 ${text}</span>`;
  feed.appendChild(line);
  feed.scrollTop = feed.scrollHeight;
}

function showDgBanner(txt, tone = 'danger') {
  const el = document.getElementById('dgBanner');
  if (!el) return;
  el.textContent = txt;
  el.dataset.tone = tone;
  el.classList.remove('hidden');
  clearTimeout(showDgBanner._t);
  showDgBanner._t = setTimeout(() => el.classList.add('hidden'), 3000);
}

/* ---------- 共用初始化與實體工廠 ---------- */
function createBaseDungeonState(mode, difficulty, autoMode, mapTierBg, title, tags) {
  if (!world.compiled) recompileBuild();
  const cs = world.compiled.charStats;
  const diff = DG_DIFFICULTIES[difficulty] || DG_DIFFICULTIES.normal;

  const overlay = document.getElementById('dungeonOverlay');
  overlay.classList.remove('hidden');
  document.getElementById('dgResultModal').classList.add('hidden');
  document.getElementById('dgChatFeed').innerHTML = '';

  document.getElementById('dgTitle').textContent = `${title} · ${diff.name}`;
  document.getElementById('dgMechTags').innerHTML = tags.map((t) => `<span class="mtag">${t}</span>`).join('');
  updateModePillUI(autoMode);

  fitDgCanvas();
  const W = dgCanvas.clientWidth || 390;
  const H = dgCanvas.clientHeight || 420;

  /* 預設開啟玩家已有嘅光環（計算魔力保留） */
  const activeAuras = new Set();
  let reservedPct = 0;
  for (const inst of world.compiled.instances) {
    if (inst.isAura && reservedPct + (inst.reservePct || 20) <= 68) {
      activeAuras.add(inst.id);
      reservedPct += inst.reservePct || 20;
    }
  }
  const reservedMp = Math.round((cs.maxMp * reservedPct) / 100);
  const availMp = Math.max(12, cs.maxMp - reservedMp);

  return {
    mode,
    difficulty: diff.key,
    diff,
    auto: autoMode,
    canToggleAuto: true,
    manualOverrideT: 0,
    mapTierBg,
    over: false,
    t: 0,
    W,
    H,
    phase: 1,
    phaseLabel: '階段一',
    wave: 1,
    maxWaves: 1,
    moveTarget: null,
    joy: { x: 0, y: 0 },
    shakeT: 0,
    shakeAmp: 0,

    player: {
      x: W * 0.5, y: H * 0.78, face: 1,
      hp: cs.maxHp, maxHp: cs.maxHp,
      mp: availMp, maxMp: cs.maxMp, reservedMp,
      shield: 0, shieldT: 0,
      dodgeT: 0, dodgeCd: 0, dodgeTrail: [],
      atkT: 0, poisonT: 0, moving: false,
      activeAuras,
      ironBarrierT: 0, ironBarrierRed: 0,
      warshoutT: 0, warshoutMore: 0, warshoutMoveInc: 0,
      endureRegenT: 0,
      moraleT: 0,
    },
    cooldowns: new Map(),
    boss: null,
    mates: [],
    pillars: [],
    pylons: [],
    adds: [],
    runes: [],
    answer: [],
    picked: [],
    dangerCircles: [],
    soakRings: [],
    cones: [],
    lines: [],
    solarBeam: null,
    vortex: null,
    wipeCharge: null,
    healZones: [],
    beams: [],
    vfx: [],
    floats: [],
    eventTimer: 4.5,
    eventStep: 0,
    hudTick: 0,

    /* 戰術表現統計（結算 S/A/B 評級！） */
    stats: {
      playerDmg: 0,
      interrupts: 0,
      dodges: 0,
      soaks: 0,
      pillarSaves: 0,
      hitsTaken: 0,
      pylonsBroken: 0,
    },
  };
}

function updateModePillUI(isAuto) {
  const pill = document.getElementById('dgModePill');
  if (!pill) return;
  pill.textContent = isAuto ? '🤖 自動協助' : '🕹️ 手動操作';
  pill.style.borderColor = isAuto ? 'rgba(99, 230, 190, 0.55)' : 'rgba(240, 185, 56, 0.55)';
  pill.onclick = () => {
    if (!dg || dg.over) return;
    if (dg.mode === 'ruins' && dg.phase === 'puzzle') {
      showDgBanner('🧩 符文解謎階段需親身走位踩踏符文台！', 'info');
      return;
    }
    playClick();
    dg.auto = !dg.auto;
    updateModePillUI(dg.auto);
    showDgBanner(dg.auto ? '🤖 已切換至智能輔助模式' : '🕹️ 已切換至全手動戰術操控', 'info');
  };
}

/* ================= 副本 1：深淵王座 · 鐵三角 5 人 3 階段團本 ================= */
export function startTrinityDungeon(autoMode = false, difficulty = 'normal') {
  dg = createBaseDungeonState(
    'trinity', difficulty, autoMode, 5,
    '🏰 深淵王座 · 暗影君主',
    ['3階段首領戰', '石柱掩體躲全屏', '水晶破盾＋分擔圈', '打斷易傷+35%']
  );
  const { W, H, diff } = dg;

  /* 4 根真實實體掩體石柱（對稱分布，P3 滅世衝擊波提供真實陰影安全扇區！） */
  dg.pillars = [
    { x: W * 0.24, y: H * 0.36, r: 22, alive: true },
    { x: W * 0.76, y: H * 0.36, r: 22, alive: true },
    { x: W * 0.24, y: H * 0.66, r: 22, alive: true },
    { x: W * 0.76, y: H * 0.66, r: 22, alive: true },
  ];

  const bHp = Math.round(5400 * diff.hpMul);
  dg.boss = {
    name: '深淵暗影君主', spr: 'shadowmonarch',
    x: W * 0.5, y: H * 0.24, r: 38,
    hp: bHp, maxHp: bHp,
    shield: 0, maxShield: Math.round(900 * diff.hpMul), shieldT: 0,
    invuln: false,
    castT: 0, castDur: 2.9, castName: '', stunT: 0, vulnT: 0,
    atkCd: 1.4, atkAnim: 0, hitFlash: 0, face: 1,
    phaseTriggered2: false, phaseTriggered3: false,
  };

  dg.mates = [
    { id: 'tang', role: '坦克', spr: 'knight',      x: W * 0.44, y: H * 0.36, homeX: W * 0.46, homeY: H * 0.34, hp: 1400, maxHp: 1400, atkCd: 1.0, face: 1, moving: false, castAnim: 0 },
    { id: 'bao',  role: '補師', spr: 'healer',      x: W * 0.22, y: H * 0.76, homeX: W * 0.24, homeY: H * 0.76, hp: 780,  maxHp: 780,  atkCd: 1.3, face: 1, moving: false, castAnim: 0 },
    { id: 'kui',  role: '輸出', spr: 'mage',        x: W * 0.78, y: H * 0.74, homeX: W * 0.76, homeY: H * 0.72, hp: 720,  maxHp: 720,  atkCd: 0.9, face: -1, moving: false, castAnim: 0 },
    { id: 'cha',  role: '輸出', spr: 'swordswoman', x: W * 0.62, y: H * 0.48, homeX: W * 0.62, homeY: H * 0.46, hp: 820,  maxHp: 820,  atkCd: 0.85, face: -1, moving: false, castAnim: 0 },
  ];

  renderDungeonControls();
  dgPushChat('sys', `進入【深淵王座 · ${diff.name}】！點擊地面／搖桿走位，打斷讀條可令王易傷 +35%！`);
  dgPushChat('tang', '我拉實君主背對大家，見到扇形紅區記得企佢背後打！');
  dgPushChat('bao', '我會盯實全隊血線同解毒，出金色分擔圈記得一齊入去分傷！');
}

/* ================= 副本 2：共鳴遺跡 · 實地踩踏符文陣＋沙漠巨像 ================= */
export function startResonanceRuins(difficulty = 'normal') {
  dg = createBaseDungeonState(
    'ruins', difficulty, false, 4,
    '🏛️ 共鳴遺跡 · 沙漠巨像',
    ['實地走位踩符文', '旋轉太陽死光', '流沙漩渦脫困', '必跌《同心戒指》']
  );
  const { W, H, diff } = dg;
  dg.phase = 'puzzle';
  dg.phaseLabel = '符文解謎';

  const shuffled = [...PUZZLE_RUNES].sort(() => Math.random() - 0.5);
  dg.answer = shuffled.slice(0, 3);
  dg.picked = [];

  /* 6 座實體發光符文台環繞中央巨像（走過去踩上即觸發共鳴！） */
  const cx = W * 0.5;
  const cy = H * 0.48;
  const rx = Math.min(W * 0.36, 152);
  const ry = Math.min(H * 0.27, 118);
  dg.runes = PUZZLE_RUNES.map((r, i) => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    return {
      ...r,
      x: cx + Math.cos(ang) * rx,
      y: cy + Math.sin(ang) * ry,
      r: 25,
      litOrder: 0, // 0=未踩, 1/2/3=已點亮次序
      coolT: 0,
    };
  });

  const bHp = Math.round(4600 * diff.hpMul);
  dg.boss = {
    name: '遺跡沙漠巨像', spr: 'desertcolossus',
    x: cx, y: cy + 18, r: 40,
    hp: bHp, maxHp: bHp,
    shield: 0, maxShield: 0, shieldT: 0,
    invuln: true,
    castT: 0, castDur: 2.7, castName: '', stunT: 0, vulnT: 0,
    atkCd: 1.5, atkAnim: 0, hitFlash: 0, face: 1,
    phaseTriggered2: false,
  };

  /* 三位隊友親身跑去檢查 3 座方尖碑並頭頂冒出線索氣泡（避開左上隊伍血條！） */
  dg.mates = [
    { id: 'tang', role: '坦克', spr: 'knight', x: W * 0.14, y: H * 0.62, homeX: W * 0.14, homeY: H * 0.62, hp: 1350, maxHp: 1350, atkCd: 1.1, face: 1, moving: false, bubble: `① ${dg.answer[0].sym}${dg.answer[0].name}` },
    { id: 'kui',  role: '輸出', spr: 'mage',   x: W * 0.72, y: H * 0.22, homeX: W * 0.72, homeY: H * 0.22, hp: 740,  maxHp: 740,  atkCd: 0.95, face: -1, moving: false, bubble: `② ${dg.answer[1].sym}${dg.answer[1].name}` },
    { id: 'bao',  role: '補師', spr: 'healer', x: W * 0.86, y: H * 0.62, homeX: W * 0.86, homeY: H * 0.62, hp: 780,  maxHp: 780,  atkCd: 1.35, face: -1, moving: false, bubble: `③ ${dg.answer[2].sym}${dg.answer[2].name}` },
  ];

  dg.player.x = W * 0.5;
  dg.player.y = H * 0.84;

  renderDungeonControls();
  showDgBanner('🧩 點擊或操控英雄親身踩上 3 枚發光符文台解封巨像！', 'info');
  dgPushChat('sys', '古老石陣啟動！睇隊友頭頂氣泡／聊天線索，直接行上發光符文台依序共鳴！');
  setTimeout(() => {
    if (!dg || dg.mode !== 'ruins') return;
    dgPushChat('tang', `我睇到西側石碑：【第 1 個係 ${dg.answer[0].sym} ${dg.answer[0].name}】！`);
  }, 400);
  setTimeout(() => {
    if (!dg || dg.mode !== 'ruins') return;
    dgPushChat('kui', `北側壁畫發光喇：【第 2 個係 ${dg.answer[1].sym} ${dg.answer[1].name}】！`);
  }, 900);
  setTimeout(() => {
    if (!dg || dg.mode !== 'ruins') return;
    dgPushChat('bao', `東側水鏡照到：【第 3 個係 ${dg.answer[2].sym} ${dg.answer[2].name}】！直接行埋去踩上符文台就得～`);
  }, 1400);
}

/* ================= 副本 3（全新！）：風暴尖塔 · 3 連波次試煉 ================= */
export function startStormSpire(autoMode = false, difficulty = 'normal') {
  dg = createBaseDungeonState(
    'spire', difficulty, autoMode, 6,
    '⚡ 風暴尖塔 · 三重試煉',
    ['3連關波次試煉', '浮空懸崖圓盤', '直線雷道＋破盾', '高爆傳奇碎片']
  );
  const { W, H } = dg;
  dg.wave = 1;
  dg.maxWaves = 3;
  dg.phaseLabel = '第 1/3 關 · 雷霆先鋒';

  dg.mates = [
    { id: 'tang', role: '坦克', spr: 'knight',      x: W * 0.42, y: H * 0.52, homeX: W * 0.45, homeY: H * 0.45, hp: 1400, maxHp: 1400, atkCd: 1.0, face: 1, moving: false },
    { id: 'bao',  role: '補師', spr: 'healer',      x: W * 0.25, y: H * 0.74, homeX: W * 0.26, homeY: H * 0.74, hp: 780,  maxHp: 780,  atkCd: 1.3, face: 1, moving: false },
    { id: 'jian', role: '輸出', spr: 'archer',      x: W * 0.76, y: H * 0.70, homeX: W * 0.76, homeY: H * 0.68, hp: 740,  maxHp: 740,  atkCd: 0.85, face: -1, moving: false },
    { id: 'cha',  role: '輸出', spr: 'swordswoman', x: W * 0.62, y: H * 0.54, homeX: W * 0.62, homeY: H * 0.50, hp: 820,  maxHp: 820,  atkCd: 0.85, face: -1, moving: false },
  ];

  spawnSpireWave(1);
  renderDungeonControls();
  dgPushChat('sys', `踏入【風暴尖塔 · ${dg.diff.name}】浮空圓盤！連闖 3 波強敵迎戰風暴古龍！`);
  dgPushChat('jian', '小心圓盤外圍係懸崖雲海，第 1 波雷霆先鋒殺到喇！');
}

function spawnSpireWave(waveNum) {
  if (!dg) return;
  const { W, H, diff } = dg;
  dg.wave = waveNum;
  dg.adds = [];
  dg.boss = null;
  dg.dangerCircles = [];
  dg.lines = [];

  if (waveNum === 1) {
    dg.phaseLabel = '第 1/3 關 · 雷霆先鋒';
    showDgBanner('⚡ 第 1/3 波：雷霆先鋒群降臨！', 'info');
    const hp = Math.round(520 * diff.hpMul);
    for (let i = 0; i < 4; i++) {
      dg.adds.push({
        name: '雷尾電狼', spr: 'thunderwolf', r: 22,
        x: W * (0.24 + i * 0.17), y: H * 0.24 + (i % 2) * 24,
        hp, maxHp: hp, speed: 92, dmg: Math.round(28 * diff.dmgMul), atkCd: 1.1, hitFlash: 0,
      });
    }
    const eHp = Math.round(1350 * diff.hpMul);
    dg.adds.push({
      name: '精英·風暴元素', spr: 'stormelemental', isElite: true, r: 30,
      x: W * 0.5, y: H * 0.20,
      hp: eHp, maxHp: eHp, speed: 70, dmg: Math.round(44 * diff.dmgMul), atkCd: 1.3, hitFlash: 0,
    });
  } else if (waveNum === 2) {
    dg.phaseLabel = '第 2/3 關 · 寒霜雙子';
    showDgBanner('❄️ 第 2/3 波：寒霜雙子守衛甦醒！（全隊獲得雷霆加速！）', 'info');
    dg.player.moraleT = 25;
    const hp = Math.round(1750 * diff.hpMul);
    dg.adds.push(
      { name: '寒霜守衛·阿爾法', spr: 'crystalgolem', isElite: true, r: 32, x: W * 0.32, y: H * 0.24, hp, maxHp: hp, speed: 76, dmg: Math.round(48 * diff.dmgMul), atkCd: 1.35, hitFlash: 0 },
      { name: '寒霜守衛·貝塔',   spr: 'crystalgolem', isElite: true, r: 32, x: W * 0.68, y: H * 0.24, hp, maxHp: hp, speed: 76, dmg: Math.round(48 * diff.dmgMul), atkCd: 1.35, hitFlash: 0 },
    );
    dgPushChat('bao', '雙子守衛會交錯轟炸冰圈，我幫大家回血，集火逐隻拆！');
  } else {
    dg.phaseLabel = '第 3/3 關 · 風暴古龍';
    showDgBanner('🐉 最終決戰：天穹風暴古龍降臨！', 'danger');
    /* 進 Boss 前全隊回復 45% 血魔 */
    dg.player.hp = Math.min(dg.player.maxHp, dg.player.hp + Math.round(dg.player.maxHp * 0.45));
    dg.player.mp = Math.min(dg.player.maxMp - dg.player.reservedMp, dg.player.mp + Math.round(dg.player.maxMp * 0.45));
    for (const m of dg.mates) m.hp = Math.min(m.maxHp, m.hp + Math.round(m.maxHp * 0.5));

    const bHp = Math.round(5200 * diff.hpMul);
    dg.boss = {
      name: '天穹風暴古龍', spr: 'stormdragon',
      x: W * 0.5, y: H * 0.24, r: 44,
      hp: bHp, maxHp: bHp,
      shield: 0, maxShield: Math.round(850 * diff.hpMul), shieldT: 0,
      invuln: false,
      castT: 0, castDur: 2.8, castName: '', stunT: 0, vulnT: 0,
      atkCd: 1.35, atkAnim: 0, hitFlash: 0, face: 1,
    };
    dg.eventTimer = 4.2;
    dgPushChat('tang', '風暴古龍降臨！避開直線雷霆吐息，佢讀「蒼穹滅雷」記得打斷！');
  }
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

/* ---------- 副本實戰控制列（真實多技能列＋打斷／翻滾＋搖桿！） ---------- */
function renderDungeonControls() {
  const box = document.getElementById('dgControls');
  if (!box || !dg) return;
  const instances = world.compiled?.instances || [];

  const skillBtnsHtml = instances.map((inst, idx) => `
    <button class="skBtn${inst.isAura ? ' auraBtn' : inst.isGuard ? ' guardBtn' : ''}" data-dgsk="${idx}" type="button" title="${inst.skill.name}">
      <span class="skDisc" style="background:${inst.elemColor}">${inst.skill.ch}</span>
      <span class="cdOverlay" id="dgCd_${idx}"></span>
      <span class="mpTag">${inst.isAura ? `${inst.reservePct}%` : inst.isChannel ? inst.chanCost : inst.manaCost}</span>
    </button>
  `).join('');

  box.innerHTML = `
    <div id="dgJoy" class="dgJoyPad" aria-label="副本移動搖桿">
      <div id="dgJoyKnob" class="dgJoyKnob"></div>
    </div>
    <div class="dgActionDock">
      <div class="dgTacticRow">
        <button id="dgBtnInterrupt" class="dgTacBtn interrupt" type="button">⚡ 打斷</button>
        <button id="dgBtnDodge" class="dgTacBtn dodge" type="button">💨 翻滾</button>
      </div>
      <div id="dgSkillBar" class="dgSkillBar">${skillBtnsHtml}</div>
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
    const max = 27;
    if (d > max) { dx = (dx / d) * max; dy = (dy / d) * max; }
    if (dg) {
      dg.joy.x = dx / max;
      dg.joy.y = dy / max;
      dg.moveTarget = null;
      if (dg.auto) dg.manualOverrideT = 0.8;
    }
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

  document.getElementById('dgBtnDodge').onclick = () => triggerDungeonDodge();
  document.getElementById('dgBtnInterrupt').onclick = () => triggerDungeonInterrupt();

  box.querySelectorAll('[data-dgsk]').forEach((btn) => {
    btn.onclick = () => dgCastSkillByIdx(Number(btn.dataset.dgsk));
  });
}

function triggerDungeonDodge() {
  if (!dg || dg.over) return;
  const pl = dg.player;
  if (pl.dodgeCd > 0) return;
  playClick();
  pl.dodgeCd = 2.0;
  pl.dodgeT = 0.46;
  let vx = dg.joy.x;
  let vy = dg.joy.y;
  if (Math.hypot(vx, vy) < 0.15 && dg.moveTarget) {
    vx = dg.moveTarget.x - pl.x;
    vy = dg.moveTarget.y - pl.y;
  }
  if (Math.hypot(vx, vy) < 0.15) {
    vx = pl.face;
    vy = 0;
  }
  const len = Math.hypot(vx, vy) || 1;
  const steps = 4;
  for (let s = 1; s <= steps; s++) {
    pl.dodgeTrail.push({ x: pl.x, y: pl.y, t: 0, dur: 0.25 + s * 0.04 });
    pl.x += (vx / len) * 24;
    pl.y += (vy / len) * 24;
    resolveDungeonArenaBounds(pl, 16);
  }
  dgFloat(pl.x, pl.y - 42, '💨 閃避翻滾', '#74c0fc', 12);
}

function triggerDungeonInterrupt() {
  if (!dg || dg.over || !dg.boss) return;
  if (dg.boss.castT > 0) {
    playLevelUp();
    dg.boss.castT = 0;
    dg.boss.stunT = 2.8;
    dg.boss.vulnT = 5.0;
    dg.stats.interrupts++;
    dg.shakeT = 0.22;
    dg.shakeAmp = 5;
    dg.vfx.push({ name: 'starburst', x: dg.boss.x, y: dg.boss.y, r: 90, t: 0, dur: 0.38 });
    showDgBanner('✅ 完美打斷！Boss 暈眩 2.8 秒＋全隊傷害 +35%！', 'success');
    dgPushChat('tang', '神級打斷！！佢而家易傷 +35%，全隊技能開晒佢！');
  } else {
    dgFloat(dg.player.x, dg.player.y - 42, 'Boss 未讀條', '#adb5bd', 11.5);
  }
}

/* 施放玩家任意已編譯插槽技（完整支援攻擊／光環切換／防禦護盾／治癒結界／戰吼！） */
function dgCastSkillByIdx(idx) {
  if (!dg || dg.over) return;
  const instances = world.compiled?.instances || [];
  const inst = instances[idx];
  if (!inst) return;
  dgCastSkillInstance(inst);
}

function dgCastSkillInstance(inst) {
  if (!dg || dg.over) return;
  const pl = dg.player;

  /* 1) 常駐光環開關 */
  if (inst.isAura) {
    playClick();
    if (pl.activeAuras.has(inst.id)) {
      pl.activeAuras.delete(inst.id);
      dgFloat(pl.x, pl.y - 44, `關閉 ${inst.skill.name}`, '#adb5bd', 12);
    } else {
      const curPct = (world.compiled.instances || [])
        .filter((i) => i.isAura && pl.activeAuras.has(i.id))
        .reduce((s, a) => s + (a.reservePct || 20), 0);
      if (curPct + (inst.reservePct || 20) > 75) {
        dgFloat(pl.x, pl.y - 44, '魔力保留達上限', '#ff6b6b', 12);
        return;
      }
      pl.activeAuras.add(inst.id);
      dg.vfx.push({ name: 'holyring', x: pl.x, y: pl.y, r: 80, t: 0, dur: 0.4 });
      dgFloat(pl.x, pl.y - 44, `✦ ${inst.skill.name}`, '#ffd97d', 13);
    }
    recomputeDgReservedMp();
    return;
  }

  const cdLeft = dg.cooldowns.get(inst.id) || 0;
  if (cdLeft > 0) return;

  const cost = inst.isChannel ? inst.chanCost : inst.manaCost;
  if (pl.mp < cost) {
    dgFloat(pl.x, pl.y - 40, '💧 魔力不足', '#74c0fc', 11.5);
    return;
  }

  /* 2) 防禦／治癒／戰吼守護技能 */
  if (inst.isGuard) {
    pl.mp -= cost;
    dg.cooldowns.set(inst.id, inst.cd);
    const eff = inst.auraEffectMul || 1.0;
    const dur = (inst.skill.dur || 4.5) * (inst.durMul || 1.0);
    if (inst.hasEndureRegen) pl.endureRegenT = Math.max(pl.endureRegenT, 4.0);

    if (inst.skill.key === 'ironbarrier') {
      const sh = Math.round(pl.maxHp * (inst.skill.shieldPct || 0.28) * eff);
      pl.shield = Math.max(pl.shield, sh);
      pl.shieldT = Math.max(pl.shieldT, dur);
      pl.ironBarrierT = dur;
      pl.ironBarrierRed = Math.min(0.45, (inst.skill.dmgRed || 0.22) * eff);
      dg.vfx.push({ name: 'holyring', x: pl.x, y: pl.y, r: 85, t: 0, dur: 0.45 });
      dgFloat(pl.x, pl.y - 48, `🛡️ 鋼鐵聖盾 +${sh}`, '#ffd97d', 14);
    } else if (inst.skill.key === 'healinglight') {
      const heal = Math.round(pl.maxHp * (inst.skill.healPct || 0.22) * eff);
      pl.hp = Math.min(pl.maxHp, pl.hp + heal);
      pl.poisonT = 0;
      dg.healZones.push({ x: pl.x, y: pl.y, r: 95, t: 0, dur, tickT: 0.4, healTick: Math.round(pl.maxHp * 0.06 * eff) });
      dg.vfx.push({ name: 'holyring', x: pl.x, y: pl.y, r: 95, t: 0, dur: 0.5 });
      dgFloat(pl.x, pl.y - 48, `✨ 晨光治癒 +${heal}`, '#69db7c', 14);
    } else if (inst.skill.key === 'warshout') {
      pl.warshoutT = dur;
      pl.warshoutMore = (inst.skill.dmgMore || 0.22) * eff;
      pl.warshoutMoveInc = (inst.skill.moveInc || 0.16) * eff;
      dg.vfx.push({ name: 'flamering', x: pl.x, y: pl.y, r: 120, t: 0, dur: 0.45 });
      dgFloat(pl.x, pl.y - 48, '📯 不屈戰吼！全隊士氣大振！', '#ffa94d', 13.5);
      for (const a of dg.adds) {
        if (a.hp > 0 && Math.hypot(a.x - pl.x, a.y - pl.y) < 150) {
          applyDgDamage(a, Math.round(inst.avgDmg * 0.9), '#ffa94d', false, true);
        }
      }
    }
    return;
  }

  /* 3) 攻擊技能（在解謎階段不能攻擊巨像） */
  if (dg.phase === 'puzzle') {
    dgFloat(pl.x, pl.y - 42, '先踩亮 3 枚符文解封！', '#ffd97d', 12);
    return;
  }
  if (pl.atkT > 0) return;

  const target = pickBestDungeonTarget();
  if (!target) return;

  pl.mp -= cost;
  pl.atkT = clamp(inst.cd * 0.45, 0.18, 0.42);
  dg.cooldowns.set(inst.id, inst.isChannel ? 0.32 : clamp(inst.cd * 0.85, 0.28, 3.2));
  pl.face = target.x >= pl.x ? 1 : -1;

  /* 計算光環＋戰吼＋分擔士氣＋Boss 易傷加成 */
  let dmgMul = 1.42;
  if (pl.warshoutT > 0) dmgMul *= (1 + pl.warshoutMore);
  if (pl.moraleT > 0) dmgMul *= 1.2;
  if (target === dg.boss && dg.boss.vulnT > 0) dmgMul *= 1.35;

  let extraCrit = 0;
  for (const a of getDgActiveAuras()) {
    const ae = a.auraEffectMul || 1.0;
    if (a.skill.critFlat) extraCrit += a.skill.critFlat * ae;
  }

  const hits = Math.min(4, Math.max(1, inst.projCount + (inst.chains > 0 ? 1 : 0)));
  for (let h = 0; h < hits; h++) {
    const mult = h === 0 ? 1.0 : 0.44;
    let raw = rnd(inst.dmgMin, inst.dmgMax) * mult * dmgMul;
    const isCrit = Math.random() * 100 < (inst.critChance + extraCrit);
    if (isCrit) raw *= inst.critMult;
    const dmg = Math.max(5, Math.round(raw));
    applyDgDamage(target, dmg, inst.elemColor, isCrit, true);
  }

  /* 範圍技同時波及附近目標 */
  if (inst.skill.tags.includes('AoE') || inst.skill.tags.includes('Chaining')) {
    const splashTargets = [...dg.pylons, ...dg.adds, ...(dg.boss ? [dg.boss] : [])]
      .filter((t) => t && t !== target && t.hp > 0 && Math.hypot(t.x - target.x, t.y - target.y) < 110);
    for (const st of splashTargets.slice(0, 3)) {
      applyDgDamage(st, Math.max(4, Math.round(inst.avgDmg * 0.65 * dmgMul)), inst.elemColor, false, true);
    }
  }

  dg.vfx.push({ name: inst.skill.vfx || 'slashwave', x: target.x, y: target.y, r: 72, t: 0, dur: 0.34 });
  dg.beams.push({ x1: pl.x, y1: pl.y - 22, x2: target.x, y2: target.y - 20, color: inst.elemColor, t: 0, dur: 0.18 });
}

function getDgActiveAuras() {
  if (!dg || !world.compiled) return [];
  return world.compiled.instances.filter((i) => i.isAura && dg.player.activeAuras.has(i.id));
}

function recomputeDgReservedMp() {
  if (!dg) return;
  let pct = 0;
  for (const a of getDgActiveAuras()) pct += a.reservePct || 20;
  pct = Math.min(75, pct);
  dg.player.reservedMp = Math.round((dg.player.maxMp * pct) / 100);
  const cap = Math.max(10, dg.player.maxMp - dg.player.reservedMp);
  if (dg.player.mp > cap) dg.player.mp = cap;
}

function pickBestDungeonTarget() {
  if (!dg) return null;
  // 優先集火虛空供能水晶 → 小怪 → Boss
  const livePylon = dg.pylons.find((p) => p.hp > 0);
  if (livePylon) return livePylon;
  const liveAdd = dg.adds.find((a) => a.hp > 0);
  if (liveAdd) return liveAdd;
  if (dg.boss && dg.boss.hp > 0) return dg.boss;
  return null;
}

function applyDgDamage(tgt, dmg, color, isCrit = false, fromPlayer = false) {
  if (!tgt || tgt.hp <= 0 || !dg) return;

  /* 若 Boss 被供能水晶保護，顯示無敵提示引導轉火！ */
  if (tgt === dg.boss && dg.boss.invuln) {
    dgFloat(tgt.x + rnd(-12, 12), tgt.y - 46, '🛡️ 無敵（先打水晶！）', '#b197fc', 12);
    return;
  }

  if (tgt.shield > 0) {
    const s = Math.min(tgt.shield, dmg);
    tgt.shield -= s;
    tgt.hp -= (dmg - s);
    if (tgt.shield <= 0 && tgt === dg.boss) {
      dg.stats.pylonsBroken++;
      dg.boss.stunT = Math.max(dg.boss.stunT, 1.8);
      showDgBanner('💥 破盾成功！Boss 陷入短暫暈眩！', 'success');
    }
  } else {
    tgt.hp -= dmg;
  }
  if (fromPlayer) dg.stats.playerDmg += dmg;
  tgt.hitFlash = 0.12;
  playHit(isCrit);
  dgFloat(tgt.x + rnd(-14, 14), tgt.y - 38, isCrit ? `💥${fmt(dmg)}` : `${fmt(dmg)}`, isCrit ? '#ffd43b' : color, isCrit ? 16 : 12.5);

  /* 水晶擊破檢查 */
  if (dg.pylons.includes(tgt) && tgt.hp <= 0) {
    dg.stats.pylonsBroken++;
    dg.vfx.push({ name: 'explosion', x: tgt.x, y: tgt.y, r: 78, t: 0, dur: 0.4 });
    const left = dg.pylons.filter((p) => p.hp > 0).length;
    if (left === 0 && dg.boss) {
      dg.boss.invuln = false;
      dg.boss.vulnT = 4.5;
      showDgBanner('💎 全部虛空水晶擊破！君主無敵解除並陷入易傷！', 'success');
      dgPushChat('cha', '水晶清晒！君主無敵破咗，全力灌傷！');
    } else {
      showDgBanner(`💎 擊破水晶！仲剩 ${left} 座！`, 'info');
    }
  }

  /* Boss 死亡檢查 */
  if (dg && tgt === dg.boss && dg.boss.hp <= 0) {
    finishDungeon(true);
  }
}

function damageDungeonPlayer(rawDmg, label = '') {
  if (!dg || dg.over) return;
  const pl = dg.player;
  if (pl.dodgeT > 0) {
    dg.stats.dodges++;
    dgFloat(pl.x, pl.y - 44, '✨ 完美閃避！', '#63e6be', 13);
    return;
  }
  let mult = 1.0;
  for (const a of getDgActiveAuras()) {
    const ae = a.auraEffectMul || 1.0;
    if (a.skill.dmgRed) mult *= (1 - Math.min(0.32, a.skill.dmgRed * ae));
  }
  if (pl.ironBarrierT > 0) mult *= (1 - pl.ironBarrierRed);
  if (pl.warshoutT > 0) mult *= 0.85;

  let dmg = Math.max(4, Math.round(rawDmg * mult));
  if (pl.shield > 0) {
    const abs = Math.min(pl.shield, dmg);
    pl.shield -= abs;
    dmg -= abs;
  }
  pl.hp -= dmg;
  dg.stats.hitsTaken++;
  dg.shakeT = 0.16;
  dg.shakeAmp = 4;
  dgFloat(pl.x, pl.y - 40, label ? `${label} -${dmg}` : `-${dmg}`, '#ff5c77', 13.5);
  if (pl.hp <= 0) finishDungeon(false);
}

function dgFloat(x, y, txt, color, size = 12.5) {
  if (!dg) return;
  dg.floats.push({ x, y, txt, color, size, t: 0, dur: 0.85 });
}

/* 副本場地邊界＋實體石柱推開碰撞（風暴尖塔仲會限制喺圓形浮空懸崖圓盤內！） */
function resolveDungeonArenaBounds(ent, entR = 16) {
  if (!dg) return;
  const { W, H } = dg;
  if (dg.mode === 'spire') {
    // T6 浮空圓盤懸崖邊界
    const cx = W * 0.5;
    const cy = H * 0.52;
    const rx = W * 0.45 - entR;
    const ry = H * 0.40 - entR;
    const dx = ent.x - cx;
    const dy = ent.y - cy;
    const norm = Math.hypot(dx / Math.max(40, rx), dy / Math.max(40, ry));
    if (norm > 1) {
      ent.x = cx + (dx / norm);
      ent.y = cy + (dy / norm);
    }
  } else {
    ent.x = clamp(ent.x, 26 + entR * 0.4, W - 26 - entR * 0.4);
    ent.y = clamp(ent.y, 58 + entR * 0.4, H - 24 - entR * 0.4);
  }
  /* 實體石柱掩體碰撞 */
  for (const p of dg.pillars) {
    if (!p.alive) continue;
    const dx = ent.x - p.x;
    const dy = ent.y - p.y;
    const minD = p.r + entR;
    const d = Math.hypot(dx, dy);
    if (d > 0.001 && d < minD) {
      ent.x = p.x + (dx / d) * minD;
      ent.y = p.y + (dy / d) * minD;
    }
  }
}

/* 判斷座標是否處於某根石柱相對於 Boss 嘅安全陰影扇區內（P3 躲全屏滅世波！） */
function isInPillarShadow(px, py, bossX, bossY) {
  if (!dg) return false;
  for (const p of dg.pillars) {
    if (!p.alive) continue;
    const bToP = Math.hypot(p.x - bossX, p.y - bossY);
    const bToE = Math.hypot(px - bossX, py - bossY);
    if (bToE <= bToP + 4) continue; // 必須企喺石柱「身後」
    const angP = Math.atan2(p.y - bossY, p.x - bossX);
    const angE = Math.atan2(py - bossY, px - bossX);
    let diff = Math.abs(angE - angP);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    const safeHalfAng = Math.atan2(p.r + 16, Math.max(25, bToP));
    if (diff <= safeHalfAng) return true;
  }
  return false;
}

/* ---------- 副本主更新循環 ---------- */
export function updateAndRenderDungeon(dt) {
  if (!dg) return;
  if (!dg.over) stepDungeon(dt);
  drawDungeon();
  dg.hudTick += dt;
  if (dg.hudTick >= 0.09) {
    dg.hudTick = 0;
    syncDungeonControlsLive();
  }
}

function stepDungeon(dt) {
  dg.t += dt;
  if (dg.shakeT > 0) dg.shakeT = Math.max(0, dg.shakeT - dt);
  if (dg.manualOverrideT > 0) dg.manualOverrideT = Math.max(0, dg.manualOverrideT - dt);

  const pl = dg.player;
  const boss = dg.boss;
  const cs = world.compiled.charStats;

  /* 技能冷卻與光環加成 */
  let auraSpd = 1.0;
  let extraHpRegen = pl.endureRegenT > 0 ? pl.maxHp * 0.015 : 0;
  let extraMpRegen = 0;
  for (const a of getDgActiveAuras()) {
    const ae = a.auraEffectMul || 1.0;
    if (a.skill.speedInc) auraSpd += (a.skill.speedInc * ae) / 100;
    if (a.skill.hpRegenPct) extraHpRegen += pl.maxHp * a.skill.hpRegenPct * ae;
    if (a.skill.mpRegenFlat) extraMpRegen += a.skill.mpRegenFlat * ae;
  }

  for (const [k, v] of dg.cooldowns.entries()) {
    if (v > 0) dg.cooldowns.set(k, Math.max(0, v - dt * auraSpd));
  }

  const mpCap = Math.max(10, pl.maxMp - pl.reservedMp);
  pl.mp = Math.min(mpCap, pl.mp + (cs.mpRegen + extraMpRegen) * dt);
  pl.hp = Math.min(pl.maxHp, pl.hp + (cs.lifeRegen + extraHpRegen) * dt);

  if (pl.atkT > 0) pl.atkT = Math.max(0, pl.atkT - dt);
  if (pl.dodgeT > 0) pl.dodgeT = Math.max(0, pl.dodgeT - dt);
  if (pl.dodgeCd > 0) pl.dodgeCd = Math.max(0, pl.dodgeCd - dt);
  if (pl.shieldT > 0) { pl.shieldT -= dt; if (pl.shieldT <= 0) pl.shield = 0; }
  if (pl.ironBarrierT > 0) pl.ironBarrierT = Math.max(0, pl.ironBarrierT - dt);
  if (pl.warshoutT > 0) pl.warshoutT = Math.max(0, pl.warshoutT - dt);
  if (pl.endureRegenT > 0) pl.endureRegenT = Math.max(0, pl.endureRegenT - dt);
  if (pl.moraleT > 0) pl.moraleT = Math.max(0, pl.moraleT - dt);
  pl.dodgeTrail = pl.dodgeTrail.filter((tr) => { tr.t += dt; return tr.t < tr.dur; });

  /* 玩家移動：搖桿／WASD／點擊目標／智能自動走位 */
  let mx = dg.joy.x;
  let my = dg.joy.y;
  if (world.keys.w || world.keys.arrowup) my -= 1;
  if (world.keys.s || world.keys.arrowdown) my += 1;
  if (world.keys.a || world.keys.arrowleft) mx -= 1;
  if (world.keys.d || world.keys.arrowright) mx += 1;
  if (Math.hypot(mx, my) > 0.15) dg.moveTarget = null;

  if (Math.hypot(mx, my) < 0.15 && dg.moveTarget) {
    const dx = dg.moveTarget.x - pl.x;
    const dy = dg.moveTarget.y - pl.y;
    if (Math.hypot(dx, dy) > 8) {
      mx = dx;
      my = dy;
    } else {
      dg.moveTarget = null;
    }
  }

  /* 智能自動輔助模式（會自動躲石柱、入分擔圈、閃紅圈、打斷、輪放技能！） */
  if (dg.auto && dg.manualOverrideT <= 0 && dg.phase !== 'puzzle') {
    const steer = computeSmartPartySteer(pl, true);
    mx = steer.mx;
    my = steer.my;
    if (boss && boss.castT > 0 && boss.castT < 1.35) {
      triggerDungeonInterrupt();
    }
    autoCastPlayerDungeonSkills();
  }

  const mLen = Math.hypot(mx, my);
  if (mLen > 0.12) {
    const sp = (pl.dodgeT > 0 ? 280 : 172 * (1 + (pl.warshoutT > 0 ? pl.warshoutMoveInc : 0))) * dt;
    pl.x += (mx / mLen) * sp;
    pl.y += (my / mLen) * sp;
    if (Math.abs(mx) > 0.15) pl.face = mx >= 0 ? 1 : -1;
    resolveDungeonArenaBounds(pl, 16);
    pl.moving = true;
  } else {
    pl.moving = false;
  }

  if (dg.moveTarget) dg.moveTarget.t = Math.max(0, dg.moveTarget.t - dt);

  /* 共鳴遺跡：實地踩踏發光符文台互動！ */
  if (dg.mode === 'ruins' && dg.phase === 'puzzle') {
    stepRuinsPuzzle(dt);
    dg.vfx = dg.vfx.filter((f) => { f.t += dt; return f.t < f.dur; });
    dg.floats = dg.floats.filter((f) => { f.t += dt; f.y -= 24 * dt; return f.t < f.dur; });
    return;
  }

  /* 劇毒 DoT */
  if (pl.poisonT > 0) {
    pl.poisonT -= dt;
    pl.hp -= 14 * dg.diff.dmgMul * dt;
    if (pl.hp <= 0) { finishDungeon(false); return; }
  }

  /* 流沙漩渦吸力（共鳴遺跡巨像戰） */
  if (dg.vortex) {
    dg.vortex.t += dt;
    if (dg.vortex.t >= dg.vortex.dur) {
      dg.vortex = null;
    } else {
      const dx = dg.vortex.x - pl.x;
      const dy = dg.vortex.y - pl.y;
      const d = Math.hypot(dx, dy);
      if (d > 16 && d < dg.vortex.r && pl.dodgeT <= 0) {
        pl.x += (dx / d) * 78 * dt;
        pl.y += (dy / d) * 78 * dt;
        resolveDungeonArenaBounds(pl, 16);
      }
      if (d < 34 && pl.dodgeT <= 0 && Math.random() < dt * 2.5) {
        damageDungeonPlayer(18 * dg.diff.dmgMul, '流沙絞殺');
      }
    }
  }

  /* 地面晨光治癒陣：持續幫玩家＋所有 AI 隊友補血！ */
  for (let i = dg.healZones.length - 1; i >= 0; i--) {
    const hz = dg.healZones[i];
    hz.t += dt;
    hz.tickT -= dt;
    if (hz.tickT <= 0) {
      hz.tickT = 0.9;
      for (const u of [pl, ...dg.mates]) {
        if (u.hp > 0 && Math.hypot(u.x - hz.x, u.y - hz.y) <= hz.r) {
          u.hp = Math.min(u.maxHp, u.hp + hz.healTick);
          dgFloat(u.x, u.y - 34, `+${hz.healTick}`, '#69db7c', 11.5);
        }
      }
    }
    if (hz.t >= hz.dur) dg.healZones.splice(i, 1);
  }

  /* AI 隊友全自主走位、閃紅圈、躲石柱、集合分擔與施法！ */
  stepDungeonMates(dt);

  /* 風暴尖塔波次切換檢查 */
  if (dg.mode === 'spire' && dg.wave < 3 && dg.adds.every((a) => a.hp <= 0)) {
    spawnSpireWave(dg.wave + 1);
  }

  /* Boss 階段轉換與實戰 AI */
  if (boss && boss.hp > 0) {
    stepDungeonBoss(dt);
  }

  /* 危險紅圈／金黃分擔隕石／扇形劈斬／直線雷道／旋轉死光／P3 滅世衝擊波結算 */
  stepDungeonHazards(dt);

  /* 小怪 AI */
  stepDungeonAdds(dt);

  dg.vfx = dg.vfx.filter((f) => { f.t += dt; return f.t < f.dur; });
  dg.beams = dg.beams.filter((b) => { b.t += dt; return b.t < b.dur; });
  dg.floats = dg.floats.filter((f) => { f.t += dt; f.y -= 24 * dt; return f.t < f.dur; });
}

function stepRuinsPuzzle(dt) {
  const pl = dg.player;
  for (const r of dg.runes) {
    if (r.coolT > 0) r.coolT -= dt;
    if (r.litOrder > 0 || r.coolT > 0) continue;
    if (Math.hypot(pl.x - r.x, pl.y - r.y) <= r.r + 12) {
      const nextIdx = dg.picked.length;
      if (dg.answer[nextIdx] && dg.answer[nextIdx].id === r.id) {
        playLevelUp();
        r.litOrder = nextIdx + 1;
        dg.picked.push(r);
        dg.vfx.push({ name: 'holyring', x: r.x, y: r.y, r: 58, t: 0, dur: 0.45 });
        dgFloat(r.x, r.y - 36, `✨ 共鳴 #${r.litOrder}！`, '#ffd97d', 14);

        if (dg.picked.length >= 3) {
          /* 三重符文全亮 → 封印震碎，巨像甦醒！ */
          dg.phase = 1;
          dg.phaseLabel = '巨像覺醒';
          dg.boss.invuln = false;
          dg.boss.y = dg.H * 0.28;
          dg.shakeT = 0.35;
          dg.shakeAmp = 7;
          dg.vfx.push({ name: 'starburst', x: dg.boss.x, y: dg.boss.y, r: 140, t: 0, dur: 0.6 });
          for (const m of dg.mates) m.bubble = '';
          dg.mates[0].homeX = dg.W * 0.45; dg.mates[0].homeY = dg.H * 0.40;
          dg.mates[1].homeX = dg.W * 0.76; dg.mates[1].homeY = dg.H * 0.68;
          dg.mates[2].homeX = dg.W * 0.24; dg.mates[2].homeY = dg.H * 0.72;
          showDgBanner('🔓 三重符文共鳴完成！遺跡沙漠巨像甦醒！', 'success');
          dgPushChat('kui', '封印解開喇！小心巨像嘅旋轉太陽死光同流沙漩渦！');
        }
      } else {
        /* 踩錯符文：沙暴震退＋重置序列 */
        playHit(false);
        r.coolT = 1.6;
        dg.picked = [];
        for (const x of dg.runes) x.litOrder = 0;
        const ang = Math.atan2(pl.y - r.y, pl.x - r.x);
        pl.x += Math.cos(ang) * 42;
        pl.y += Math.sin(ang) * 42;
        resolveDungeonArenaBounds(pl, 16);
        dg.moveTarget = null;
        dg.vfx.push({ name: 'explosion', x: r.x, y: r.y, r: 62, t: 0, dur: 0.32 });
        showDgBanner('❌ 踩錯符文次序！封印重置，再睇隊友線索！', 'danger');
      }
    }
  }
}

function autoCastPlayerDungeonSkills() {
  if (!dg || !world.compiled) return;
  const pl = dg.player;
  const hpRatio = pl.hp / Math.max(1, pl.maxHp);
  for (const inst of world.compiled.instances) {
    if (inst.isAura) continue;
    const cd = dg.cooldowns.get(inst.id) || 0;
    if (cd > 0) continue;
    if (inst.isGuard) {
      if (inst.skill.key === 'healinglight' && hpRatio < 0.78) { dgCastSkillInstance(inst); return; }
      if (inst.skill.key === 'ironbarrier' && (hpRatio < 0.85 || dg.wipeCharge || dg.soakRings.length)) { dgCastSkillInstance(inst); return; }
      if (inst.skill.key === 'warshout') { dgCastSkillInstance(inst); return; }
    } else if (pl.atkT <= 0 && pl.mp >= (inst.isChannel ? inst.chanCost : inst.manaCost)) {
      dgCastSkillInstance(inst);
      return;
    }
  }
}

/* 智能走位系統（供 AI 隊友與開啟自動輔助嘅玩家共用） */
function computeSmartPartySteer(unit, isPlayer = false) {
  let gx = unit.homeX || dg.W * 0.5;
  let gy = unit.homeY || dg.H * 0.72;

  /* 1) 最高優先：P3 滅世衝擊波 → 衝去最近石柱陰影身後！ */
  if (dg.wipeCharge && dg.pillars.length > 0 && dg.boss) {
    let bestP = null;
    let bestD = Infinity;
    for (const p of dg.pillars) {
      if (!p.alive) continue;
      const ang = Math.atan2(p.y - dg.boss.y, p.x - dg.boss.x);
      const sx = p.x + Math.cos(ang) * (p.r + 22);
      const sy = p.y + Math.sin(ang) * (p.r + 22);
      const d = Math.hypot(unit.x - sx, unit.y - sy);
      if (d < bestD) { bestD = d; bestP = { x: sx, y: sy }; }
    }
    if (bestP) {
      const d = Math.hypot(bestP.x - unit.x, bestP.y - unit.y);
      return d > 6 ? { mx: bestP.x - unit.x, my: bestP.y - unit.y } : { mx: 0, my: 0 };
    }
  }

  /* 2) 金色分擔隕石圈 → 主動衝入圈內分攤傷害！ */
  if (dg.soakRings.length > 0) {
    const sr = dg.soakRings[0];
    const d = Math.hypot(sr.x - unit.x, sr.y - unit.y);
    if (d > sr.r * 0.45) return { mx: sr.x - unit.x, my: sr.y - unit.y };
    return { mx: 0, my: 0 };
  }

  /* 3) 旋轉太陽死光 → 沿切線順時針走位避開光束！ */
  if (dg.solarBeam) {
    const sb = dg.solarBeam;
    const myAng = Math.atan2(unit.y - sb.y, unit.x - sb.x);
    let diff = sb.ang - myAng;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) < 0.65) {
      const tanAng = myAng + (sb.dir > 0 ? 0.9 : -0.9);
      return { mx: Math.cos(tanAng), my: Math.sin(tanAng) };
    }
  }

  /* 4) 閃避危險紅圈 */
  const danger = dg.dangerCircles.find((c) => Math.hypot(unit.x - c.x, unit.y - c.y) < c.r + 16);
  if (danger) {
    return { mx: unit.x - danger.x || 1, my: unit.y - danger.y || 1 };
  }

  /* 5) 閃避直線雷道 */
  for (const ln of dg.lines) {
    const perp = pointToLineDist(unit.x, unit.y, ln.x1, ln.y1, ln.x2, ln.y2);
    if (perp.dist < ln.halfW + 14) {
      return { mx: unit.x - perp.cx || 1, my: unit.y - perp.cy || 1 };
    }
  }

  /* 6) 正常戰位（玩家／近戰站目標側後方，坦站 Boss 前方拉仇恨） */
  const tgt = pickBestDungeonTarget();
  if (tgt) {
    if (unit.role === '坦克') {
      gx = tgt.x - 12;
      gy = tgt.y + 46;
    } else if (isPlayer || unit.role === '輸出') {
      const preferDist = isPlayer ? 92 : (unit.spr === 'swordswoman' ? 56 : 128);
      const ang = isPlayer ? Math.PI * 0.52 : (unit.id === 'cha' ? 0.7 : 2.3);
      gx = clamp(tgt.x + Math.cos(ang) * preferDist, 44, dg.W - 44);
      gy = clamp(tgt.y + Math.sin(ang) * preferDist, 88, dg.H - 42);
    }
  }
  const dx = gx - unit.x;
  const dy = gy - unit.y;
  return Math.hypot(dx, dy) > 16 ? { mx: dx, my: dy } : { mx: 0, my: 0 };
}

function stepDungeonMates(dt) {
  const pl = dg.player;
  for (const m of dg.mates) {
    if (m.hp <= 0) continue;
    if (m.castAnim > 0) m.castAnim = Math.max(0, m.castAnim - dt);

    const steer = computeSmartPartySteer(m, false);
    const len = Math.hypot(steer.mx, steer.my);
    if (len > 0.1) {
      const sp = 148 * dt;
      m.x += (steer.mx / len) * sp;
      m.y += (steer.my / len) * sp;
      if (Math.abs(steer.mx) > 0.2) m.face = steer.mx >= 0 ? 1 : -1;
      resolveDungeonArenaBounds(m, 14);
      m.moving = true;
    } else {
      m.moving = false;
    }

    m.atkCd -= dt;
    if (m.atkCd <= 0) {
      const tgt = pickBestDungeonTarget();
      if (m.role === '補師') {
        m.atkCd = 1.4;
        m.castAnim = 0.28;
        if (pl.poisonT > 0) {
          pl.poisonT = 0;
          dg.vfx.push({ name: 'holyring', x: pl.x, y: pl.y, r: 58, t: 0, dur: 0.35 });
          dgFloat(pl.x, pl.y - 38, '✨ 阿包驅散劇毒', '#8fe3b0', 12);
        }
        const party = [pl, ...dg.mates].filter((u) => u.hp > 0).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
        const low = party[0];
        if (low && low.hp < low.maxHp * 0.90) {
          const heal = Math.round(low.maxHp * 0.16);
          low.hp = Math.min(low.maxHp, low.hp + heal);
          dg.beams.push({ x1: m.x, y1: m.y - 20, x2: low.x, y2: low.y - 16, color: '#69db7c', t: 0, dur: 0.22 });
          dgFloat(low.x, low.y - 34, `+${heal}`, '#69db7c', 12.5);
        } else if (tgt) {
          applyDgDamage(tgt, irnd(22, 34), '#8fe3b0', false, false);
        }
      } else if (m.role === '坦克') {
        m.atkCd = 1.1;
        m.castAnim = 0.22;
        if (tgt) {
          m.face = tgt.x >= m.x ? 1 : -1;
          applyDgDamage(tgt, irnd(28, 42), '#74c0fc', false, false);
        }
      } else {
        m.atkCd = 0.95;
        m.castAnim = 0.24;
        if (tgt) {
          m.face = tgt.x >= m.x ? 1 : -1;
          const d = irnd(46, 72);
          applyDgDamage(tgt, d, '#ffd43b', Math.random() < 0.25, false);
          dg.beams.push({ x1: m.x, y1: m.y - 20, x2: tgt.x, y2: tgt.y - 22, color: m.spr === 'mage' ? '#63b3ff' : '#ffd166', t: 0, dur: 0.16 });
        }
      }
    }
  }
}

function stepDungeonBoss(dt) {
  const boss = dg.boss;
  const pl = dg.player;
  const { W, H, diff } = dg;

  if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);
  if (boss.vulnT > 0) boss.vulnT = Math.max(0, boss.vulnT - dt);
  if (boss.atkAnim > 0) boss.atkAnim = Math.max(0, boss.atkAnim - dt);

  /* 深淵王座三階段轉場觸發！ */
  const hpPct = boss.hp / Math.max(1, boss.maxHp);
  if (dg.mode === 'trinity') {
    if (!boss.phaseTriggered2 && hpPct <= 0.65) {
      boss.phaseTriggered2 = true;
      dg.phase = 2;
      dg.phaseLabel = '階段二 · 虛空水晶';
      boss.invuln = true;
      const pHp = Math.round(780 * diff.hpMul);
      dg.pylons = [
        { name: '東虛空水晶', x: W * 0.18, y: H * 0.48, r: 24, hp: pHp, maxHp: pHp, hitFlash: 0 },
        { name: '西虛空水晶', x: W * 0.82, y: H * 0.48, r: 24, hp: pHp, maxHp: pHp, hitFlash: 0 },
      ];
      showDgBanner('💎 進入第二階段！擊破兩側虛空水晶解除君主無敵！', 'danger');
      dgPushChat('kui', '君主開咗無敵結界！快啲轉火打爆左右兩座紫水晶！');
    } else if (!boss.phaseTriggered3 && hpPct <= 0.30) {
      boss.phaseTriggered3 = true;
      dg.phase = 3;
      dg.phaseLabel = '階段三 · 深淵終焉';
      boss.x = W * 0.5;
      boss.y = H * 0.48;
      dg.wipeCharge = { t: 0, dur: 4.2 };
      showDgBanner('☢️ 滅世深淵衝擊波蓄力中！快躲去石柱身後陰影安全區！', 'danger');
      dgPushChat('tang', '大絕嚟喇！！全部人即刻衝去四條石柱後面嘅陰影位躲避！！');
    }
  }

  if (boss.stunT > 0) {
    boss.stunT -= dt;
    return;
  }

  /* 滅世衝擊波蓄力期間 Boss 停在場中央不動 */
  if (dg.wipeCharge) return;

  /* Boss 緩慢面向並貼近坦克（唔會好似木頭人企死喺頂部！） */
  const tank = dg.mates[0];
  if (tank && tank.hp > 0 && !dg.solarBeam) {
    const goalX = clamp(tank.x, W * 0.28, W * 0.72);
    const goalY = clamp(tank.y - 52, H * 0.20, H * 0.44);
    const dx = goalX - boss.x;
    const dy = goalY - boss.y;
    const d = Math.hypot(dx, dy);
    if (d > 14) {
      boss.x += (dx / d) * 48 * dt;
      boss.y += (dy / d) * 48 * dt;
      boss.face = dx >= 0 ? 1 : -1;
    }
  }

  /* Boss 讀條計時 */
  if (boss.castT > 0) {
    boss.castT -= dt;
    if (boss.castT <= 0) {
      showDgBanner(`💥 ${boss.castName || '深淵爆裂'} 引爆！`, 'danger');
      for (let i = 0; i < 3; i++) {
        dg.dangerCircles.push({
          x: clamp(pl.x + rnd(-75, 75), 42, W - 42),
          y: clamp(pl.y + rnd(-55, 55), 82, H - 40),
          r: 52, t: 0, dur: 0.9, dmg: Math.round(pl.maxHp * 0.24 * diff.dmgMul),
        });
      }
    }
  }

  /* 護盾限時倒數 */
  if (boss.shield > 0) {
    boss.shieldT -= dt;
    if (boss.shieldT <= 0 && boss.shield > 0) {
      boss.shield = 0;
      showDgBanner('💥 破盾失敗！全隊受到震盪衝擊！', 'danger');
      damageDungeonPlayer(pl.maxHp * 0.26 * diff.dmgMul, '破盾失敗');
    }
  }

  /* 普攻打坦克 */
  boss.atkCd -= dt;
  if (boss.atkCd <= 0 && boss.castT <= 0) {
    boss.atkCd = 1.45;
    boss.atkAnim = 0.28;
    if (tank && tank.hp > 0) {
      const d = Math.round(irnd(32, 48) * diff.dmgMul);
      tank.hp = Math.max(80, tank.hp - d);
      dgFloat(tank.x, tank.y - 32, `-${d}`, '#ff8787', 11.5);
    }
  }

  /* 定期施放各副本專屬機制！ */
  dg.eventTimer -= dt;
  if (dg.eventTimer <= 0) {
    dg.eventTimer = dg.mode === 'spire' ? 6.2 : 7.2;
    triggerModeBossMechanism();
  }
}

function triggerModeBossMechanism() {
  const { boss, player: pl, W, H, diff } = dg;
  const step = dg.eventStep++;

  if (dg.mode === 'trinity') {
    const m = step % 5;
    if (m === 0) {
      /* 扇形暗影劈斬 */
      const ang = Math.atan2(pl.y - boss.y, pl.x - boss.x);
      dg.cones.push({ x: boss.x, y: boss.y, ang, halfAng: 0.52, r: 195, t: 0, dur: 1.35, dmg: Math.round(pl.maxHp * 0.26 * diff.dmgMul) });
      showDgBanner('⚠️ 暗影扇形劈斬！繞到側面或翻滾閃避！', 'danger');
    } else if (m === 1) {
      /* 可打斷讀條 */
      boss.castName = '深淵爆裂';
      boss.castT = boss.castDur;
      showDgBanner('⚡ Boss 讀條「深淵爆裂」—— 快撳【⚡ 打斷】賺 +35% 易傷！', 'danger');
    } else if (m === 2) {
      /* 金色分擔隕石圈 */
      dg.soakRings.push({
        x: clamp(pl.x + rnd(-40, 40), 72, W - 72),
        y: clamp(pl.y + rnd(-25, 25), 110, H - 72),
        r: 56, t: 0, dur: 2.6, dmg: Math.round(pl.maxHp * 0.54 * diff.dmgMul),
      });
      showDgBanner('🟡 金色分擔隕石！企入圈內同隊友一齊分傷兼攞 +20% 增傷！', 'info');
      dgPushChat('bao', '全部人入金色圈一齊分傷呀！');
    } else if (m === 3) {
      /* 召喚虛空小鬼＋劇毒 */
      pl.poisonT = 3.5;
      for (let i = 0; i < 2; i++) {
        const hp = Math.round(340 * diff.hpMul);
        dg.adds.push({ name: '虛空小鬼', spr: 'voidimp', r: 20, x: boss.x + (i === 0 ? -75 : 75), y: boss.y + 42, hp, maxHp: hp, speed: 78, dmg: Math.round(22 * diff.dmgMul), atkCd: 1.2, hitFlash: 0 });
      }
      showDgBanner('👾 虛空小鬼來襲＋劇毒詛咒！糖糖嘲諷聚怪中！', 'info');
    } else {
      /* 限時破盾 */
      if (!boss.invuln) {
        boss.shield = boss.maxShield;
        boss.shieldT = 7.5;
        showDgBanner('🛡️ 君主展開深淵護盾！7.5 秒內集火擊破！', 'danger');
      }
    }
  } else if (dg.mode === 'ruins') {
    const m = step % 4;
    if (m === 0) {
      /* 旋轉太陽死光！ */
      const startAng = Math.atan2(pl.y - boss.y, pl.x - boss.x) - 0.9;
      dg.solarBeam = { x: boss.x, y: boss.y, ang: startAng, dir: Math.random() < 0.5 ? 1 : -1, speed: 1.05, len: Math.max(W, H), t: 0, dur: 4.0, hitCd: 0 };
      showDgBanner('☀️ 旋轉太陽死光！圍住巨像走位避開金色射線！', 'danger');
    } else if (m === 1) {
      /* 流沙漩渦 */
      dg.vortex = { x: W * 0.5, y: H * 0.56, r: 170, t: 0, dur: 3.8 };
      showDgBanner('🌪️ 沙漠流沙漩渦啟動！走位或翻滾掙脫中心！', 'danger');
    } else if (m === 2) {
      /* 可打斷讀條 */
      boss.castName = '太陽審判';
      boss.castT = boss.castDur;
      showDgBanner('⚡ 巨像讀條「太陽審判」—— 快撳【⚡ 打斷】！', 'danger');
    } else {
      /* 雙重大地裂縫直線衝擊 */
      const ang = Math.atan2(pl.y - boss.y, pl.x - boss.x);
      dg.lines.push({
        x1: boss.x, y1: boss.y,
        x2: boss.x + Math.cos(ang) * 420, y2: boss.y + Math.sin(ang) * 420,
        halfW: 28, t: 0, dur: 1.2, dmg: Math.round(pl.maxHp * 0.26 * diff.dmgMul),
      });
      showDgBanner('🌋 大地裂縫衝擊！橫向走位閃開紅道！', 'danger');
    }
  } else {
    /* 風暴尖塔 · 風暴古龍機制 */
    const m = step % 4;
    if (m === 0) {
      /* 直線雷霆吐息 */
      const ang = Math.atan2(pl.y - boss.y, pl.x - boss.x);
      dg.lines.push({
        x1: boss.x, y1: boss.y,
        x2: boss.x + Math.cos(ang) * 440, y2: boss.y + Math.sin(ang) * 440,
        halfW: 32, t: 0, dur: 1.15, dmg: Math.round(pl.maxHp * 0.28 * diff.dmgMul),
      });
      showDgBanner('⚡ 古龍雷霆吐息！立即側翻離開雷道！', 'danger');
    } else if (m === 1) {
      /* 落雷矩陣（4 連雷圈） */
      for (let i = 0; i < 4; i++) {
        dg.dangerCircles.push({
          x: clamp(W * (0.24 + (i % 2) * 0.52) + rnd(-35, 35), 54, W - 54),
          y: clamp(H * (0.36 + Math.floor(i / 2) * 0.34) + rnd(-25, 25), 90, H - 54),
          r: 50, t: 0, dur: 1.25, dmg: Math.round(pl.maxHp * 0.24 * diff.dmgMul),
        });
      }
      showDgBanner('🌩️ 天穹落雷矩陣！留意腳下安全空隙！', 'danger');
    } else if (m === 2) {
      boss.castName = '蒼穹滅雷';
      boss.castT = boss.castDur;
      showDgBanner('⚡ 古龍蓄力「蒼穹滅雷」—— 快撳【⚡ 打斷】！', 'danger');
    } else {
      boss.shield = boss.maxShield;
      boss.shieldT = 7.0;
      showDgBanner('🛡️ 風暴古龍張開雷電風盾！7 秒內集火破盾！', 'danger');
    }
  }
}

function pointToLineDist(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy || 1;
  const t = clamp(((px - x1) * vx + (py - y1) * vy) / lenSq, 0, 1);
  const cx = x1 + vx * t;
  const cy = y1 + vy * t;
  return { cx, cy, dist: Math.hypot(px - cx, py - cy) };
}

function stepDungeonHazards(dt) {
  const pl = dg.player;
  const boss = dg.boss;

  /* 1) P3 滅世深淵衝擊波結算（企喺石柱陰影安全區即可零傷躲過！） */
  if (dg.wipeCharge && boss) {
    dg.wipeCharge.t += dt;
    if (dg.wipeCharge.t >= dg.wipeCharge.dur) {
      dg.wipeCharge = null;
      dg.shakeT = 0.45;
      dg.shakeAmp = 9;
      dg.vfx.push({ name: 'voidorb', x: boss.x, y: boss.y, r: Math.max(dg.W, dg.H) * 0.65, t: 0, dur: 0.55 });
      if (isInPillarShadow(pl.x, pl.y, boss.x, boss.y)) {
        dg.stats.pillarSaves++;
        dg.boss.vulnT = 6.0;
        showDgBanner('🛡️ 完美利用石柱掩體躲過滅世衝擊！Boss 虛弱 6 秒！', 'success');
        dgFloat(pl.x, pl.y - 46, '🛡️ 掩體完美擋波！', '#63e6be', 14);
      } else {
        damageDungeonPlayer(pl.maxHp * 0.52 * dg.diff.dmgMul, '💥 遭滅世波命中！');
      }
    }
  }

  /* 2) 危險紅圈 */
  for (let i = dg.dangerCircles.length - 1; i >= 0; i--) {
    const c = dg.dangerCircles[i];
    c.t += dt;
    if (c.t >= c.dur) {
      if (Math.hypot(pl.x - c.x, pl.y - c.y) <= c.r) {
        damageDungeonPlayer(c.dmg, '💥 中紅圈');
      }
      dg.vfx.push({ name: 'explosion', x: c.x, y: c.y, r: c.r, t: 0, dur: 0.3 });
      dg.dangerCircles.splice(i, 1);
    }
  }

  /* 3) 金色分擔隕石圈 */
  for (let i = dg.soakRings.length - 1; i >= 0; i--) {
    const s = dg.soakRings[i];
    s.t += dt;
    if (s.t >= s.dur) {
      const inside = [pl, ...dg.mates].filter((u) => u.hp > 0 && Math.hypot(u.x - s.x, u.y - s.y) <= s.r + 8);
      const count = Math.max(1, inside.length);
      const splitDmg = Math.round(s.dmg / count);
      dg.vfx.push({ name: 'starburst', x: s.x, y: s.y, r: s.r * 1.1, t: 0, dur: 0.4 });
      if (inside.includes(pl)) {
        dg.stats.soaks++;
        if (count >= 3) {
          pl.moraleT = 8.0;
          damageDungeonPlayer(Math.round(splitDmg * 0.45), `🟡 ${count}人分擔`);
          showDgBanner(`✨ ${count} 人合力分擔成功！全隊士氣傷害 +20%！`, 'success');
        } else {
          damageDungeonPlayer(splitDmg, '🟡 分擔不足');
        }
      }
      dg.soakRings.splice(i, 1);
    }
  }

  /* 4) 扇形劈斬 */
  for (let i = dg.cones.length - 1; i >= 0; i--) {
    const cn = dg.cones[i];
    cn.t += dt;
    if (cn.t >= cn.dur) {
      const dist = Math.hypot(pl.x - cn.x, pl.y - cn.y);
      let angDiff = Math.abs(Math.atan2(pl.y - cn.y, pl.x - cn.x) - cn.ang);
      if (angDiff > Math.PI) angDiff = Math.PI * 2 - angDiff;
      if (dist <= cn.r && angDiff <= cn.halfAng) {
        damageDungeonPlayer(cn.dmg, '⚔️ 中暗影劈斬');
      }
      dg.vfx.push({ name: 'slashwave', x: cn.x + Math.cos(cn.ang) * 75, y: cn.y + Math.sin(cn.ang) * 75, r: 95, t: 0, dur: 0.3 });
      dg.cones.splice(i, 1);
    }
  }

  /* 5) 直線雷道／大地裂縫 */
  for (let i = dg.lines.length - 1; i >= 0; i--) {
    const ln = dg.lines[i];
    ln.t += dt;
    if (ln.t >= ln.dur) {
      const res = pointToLineDist(pl.x, pl.y, ln.x1, ln.y1, ln.x2, ln.y2);
      if (res.dist <= ln.halfW) {
        damageDungeonPlayer(ln.dmg, '⚡ 中直線衝擊');
      }
      dg.beams.push({ x1: ln.x1, y1: ln.y1, x2: ln.x2, y2: ln.y2, color: dg.mode === 'spire' ? '#74c0fc' : '#ff922b', t: 0, dur: 0.28 });
      dg.lines.splice(i, 1);
    }
  }

  /* 6) 旋轉太陽死光（連續判定） */
  if (dg.solarBeam && boss) {
    const sb = dg.solarBeam;
    sb.x = boss.x;
    sb.y = boss.y;
    sb.t += dt;
    sb.ang += sb.dir * sb.speed * dt;
    if (sb.hitCd > 0) sb.hitCd -= dt;
    if (sb.t > 0.65 && sb.hitCd <= 0) {
      const x2 = sb.x + Math.cos(sb.ang) * sb.len;
      const y2 = sb.y + Math.sin(sb.ang) * sb.len;
      const res = pointToLineDist(pl.x, pl.y, sb.x, sb.y, x2, y2);
      if (res.dist < 20) {
        sb.hitCd = 0.55;
        damageDungeonPlayer(pl.maxHp * 0.16 * dg.diff.dmgMul, '☀️ 灼傷');
      }
    }
    if (sb.t >= sb.dur) dg.solarBeam = null;
  }
}

function stepDungeonAdds(dt) {
  const tank = dg.mates[0] || dg.player;
  for (let i = dg.adds.length - 1; i >= 0; i--) {
    const a = dg.adds[i];
    if (a.hp <= 0) { dg.adds.splice(i, 1); continue; }
    if (a.hitFlash > 0) a.hitFlash = Math.max(0, a.hitFlash - dt);
    const tgt = tank && tank.hp > 0 ? tank : dg.player;
    const d = Math.hypot(tgt.x - a.x, tgt.y - a.y);
    if (d > a.r + 18) {
      a.x += ((tgt.x - a.x) / d) * (a.speed || 76) * dt;
      a.y += ((tgt.y - a.y) / d) * (a.speed || 76) * dt;
      resolveDungeonArenaBounds(a, a.r * 0.7);
    } else {
      a.atkCd -= dt;
      if (a.atkCd <= 0) {
        a.atkCd = 1.25;
        if (tgt === dg.player) damageDungeonPlayer(a.dmg || 24);
        else tgt.hp = Math.max(60, tgt.hp - (a.dmg || 24));
      }
    }
  }
  for (const py of dg.pylons) {
    if (py.hitFlash > 0) py.hitFlash = Math.max(0, py.hitFlash - dt);
  }
}

/* ---------- 通關結算戰績與 S/A/B 評級 ---------- */
function finishDungeon(win) {
  if (!dg || dg.over) return;
  dg.over = true;
  const modal = document.getElementById('dgResultModal');
  const card = document.getElementById('dgResultCard');
  modal.classList.remove('hidden');

  if (win) {
    playLevelUp();
    const { diff, stats } = dg;
    const score = 100 - stats.hitsTaken * 10 + stats.interrupts * 12 + stats.dodges * 8 + stats.pillarSaves * 15 + stats.soaks * 10;
    const rank = score >= 92 ? 'S' : score >= 70 ? 'A' : 'B';
    const rankBonus = rank === 'S' ? 1.35 : rank === 'A' ? 1.15 : 1.0;
    const mult = diff.rewardMul * rankBonus;

    let rewardHtml = '';
    if (dg.mode === 'trinity') {
      const firstManual = !dg.auto && !S.dgCleared;
      S.dgCleared = true;
      const g = Math.round(520 * mult);
      const hon = Math.round((dg.auto ? 14 : 32) * mult);
      const sh = Math.round(4 * mult);
      S.gold += g; S.honor += hon; S.legShard += sh;
      if (firstManual || !S.bag.some((i) => i.leg === 'leg_shareplate')) {
        const leg = makeLegendary('leg_shareplate');
        S.bag.unshift(leg);
        S.newLootCount++;
        playLegendaryDrop();
        rewardHtml = `<div class="dgLootBanner">🌟 獲得團本專屬傳奇：《分擔胸甲》！</div>`;
      } else {
        const extra = generateRandomItem(Math.min(6, S.mapTier + (dg.difficulty === 'epic' ? 2 : 1)), dg.difficulty === 'epic' ? 3 : 2);
        S.bag.unshift(extra);
        S.newLootCount++;
        rewardHtml = `<div class="dgLootBanner">🎁 戰利品：<b>${extra.name}</b></div>`;
      }
      rewardHtml += `<p style="margin:5px 0;font-size:12px;">金幣 +${fmt(g)} · 榮譽 +${hon} · 傳奇碎片 +${sh}</p>`;
    } else if (dg.mode === 'ruins') {
      S.ruinsCleared = (S.ruinsCleared || 0) + 1;
      const g = Math.round(560 * mult);
      const hon = Math.round(36 * mult);
      const fc = Math.round(14 * mult);
      const sh = Math.round(5 * mult);
      S.gold += g; S.honor += hon; S.friendCoin += fc; S.legShard += sh;
      const ring = makeLegendary('leg_bondring');
      S.bag.unshift(ring);
      S.newLootCount++;
      playLegendaryDrop();
      rewardHtml = `
        <div class="dgLootBanner">🌟 解謎通關專屬傳奇：《同心戒指》！</div>
        <p style="margin:5px 0;font-size:12px;">金幣 +${fmt(g)} · 榮譽 +${hon} · 友情幣 +${fc} · 傳奇碎片 +${sh}</p>
      `;
    } else {
      S.spireCleared = (S.spireCleared || 0) + 1;
      const g = Math.round(680 * mult);
      const sh = Math.round(6 * mult);
      const ch = Math.round(3 * mult);
      S.gold += g; S.legShard += sh; S.chaos += ch;
      const extra = generateRandomItem(6, rank === 'S' || dg.difficulty !== 'normal' ? 3 : 2);
      S.bag.unshift(extra);
      S.newLootCount++;
      playLegendaryDrop();
      rewardHtml = `
        <div class="dgLootBanner">⚡ 尖塔試煉秘寶：<b>${extra.name}</b>！</div>
        <p style="margin:5px 0;font-size:12px;">金幣 +${fmt(g)} · 傳奇碎片 +${sh} · 混亂寶珠 +${ch}</p>
      `;
    }
    saveGame();
    if (onHudUpdate) onHudUpdate();

    card.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <h3 style="margin:0;">🎉 副本討伐成功！</h3>
        <span class="dgRankBadge rank${rank}">評價 ${rank}</span>
      </div>
      <div class="dgStatGrid">
        <div><span>通關耗時</span><b>${dg.t.toFixed(1)}s</b></div>
        <div><span>你的輸出</span><b>${fmt(stats.playerDmg)}</b></div>
        <div><span>完美打斷</span><b>${stats.interrupts} 次</b></div>
        <div><span>閃避／掩體</span><b>${stats.dodges + stats.pillarSaves} 次</b></div>
      </div>
      ${rewardHtml}
      <div class="rowBtns">
        <button id="dgRetryBtn" class="btn teal" type="button">再刷一場</button>
        <button id="dgDoneBtn" class="btn primary" style="flex:1;" type="button">返回裂隙世界</button>
      </div>
    `;
  } else {
    card.innerHTML = `
      <h3 style="margin:0 0 8px;">😵 討伐失敗…</h3>
      <p style="font-size:12px;color:var(--ink-soft);line-height:1.5;">
        戰術貼士：<br/>
        • Boss 讀條時撳 <b>⚡ 打斷</b> 可暈王＋賺 +35% 易傷<br/>
        • P3 滅世波蓄力時企入 <b>石柱陰影安全區</b> 可零傷擋波<br/>
        • 記得幫裝備插上 <b>🛡️ 鋼鐵聖盾／✨ 晨光治癒陣／✦ 光環</b> 提升生存！
      </p>
      <div class="rowBtns">
        <button id="dgRetryBtn" class="btn teal" type="button">重新挑戰</button>
        <button id="dgDoneBtn" class="btn" style="flex:1;" type="button">返回整備</button>
      </div>
    `;
  }

  const retry = document.getElementById('dgRetryBtn');
  if (retry) {
    retry.onclick = () => {
      const { mode, auto, difficulty } = dg;
      if (mode === 'trinity') startTrinityDungeon(auto, difficulty);
      else if (mode === 'ruins') startResonanceRuins(difficulty);
      else startStormSpire(auto, difficulty);
    };
  }
  document.getElementById('dgDoneBtn').onclick = () => closeDungeon();
}

/* ---------- 副本實時 HUD 與技能掣冷卻更新 ---------- */
function syncDungeonControlsLive() {
  if (!dg) return;
  const pl = dg.player;

  /* 技能掣冷卻與光環狀態 */
  const instances = world.compiled?.instances || [];
  document.querySelectorAll('[data-dgsk]').forEach((btn) => {
    const idx = Number(btn.dataset.dgsk);
    const inst = instances[idx];
    if (!inst) return;
    if (inst.isAura) {
      btn.classList.toggle('chanOn', pl.activeAuras.has(inst.id));
      btn.classList.remove('nomp');
      return;
    }
    const cost = inst.isChannel ? inst.chanCost : inst.manaCost;
    btn.classList.toggle('nomp', pl.mp < cost);
    const ov = document.getElementById(`dgCd_${idx}`);
    const cdLeft = dg.cooldowns.get(inst.id) || 0;
    if (ov) {
      if (cdLeft > 0.03) {
        const deg = Math.round(Math.min(360, (cdLeft / Math.max(0.2, inst.cd)) * 360));
        ov.style.background = `conic-gradient(rgba(10,14,20,0.75) ${deg}deg, transparent 0deg)`;
      } else {
        ov.style.background = 'none';
      }
    }
  });

  /* 打斷掣讀條脈衝高亮＋翻滾冷卻 */
  const intBtn = document.getElementById('dgBtnInterrupt');
  if (intBtn) {
    const casting = !!(dg.boss && dg.boss.castT > 0);
    intBtn.classList.toggle('readyPulse', casting);
    intBtn.textContent = casting ? '⚡ 即刻打斷!' : '⚡ 打斷';
  }
  const dodgeBtn = document.getElementById('dgBtnDodge');
  if (dodgeBtn) {
    dodgeBtn.disabled = pl.dodgeCd > 0;
    dodgeBtn.textContent = pl.dodgeCd > 0 ? `💨 ${pl.dodgeCd.toFixed(1)}s` : '💨 翻滾';
  }

  /* 左上全隊實時血條與階段面板 */
  const partyHud = document.getElementById('dgPartyHud');
  if (partyHud) {
    const shTxt = pl.shield > 0 ? `+${Math.round(pl.shield)}` : '';
    const mateRows = dg.mates.map((m) => {
      const f = FRIEND_MAP[m.id];
      const pct = clamp((m.hp / Math.max(1, m.maxHp)) * 100, 0, 100);
      return `
        <div class="dgMateRow">
          <span class="dgRoleDot" style="background:${f?.color || '#fff'}"></span>
          <span class="dgMateName">${f?.name || m.id}</span>
          <div class="dgMiniBar"><i style="width:${pct}%"></i></div>
        </div>
      `;
    }).join('');
    partyHud.innerHTML = `
      <div class="dgHudCard">
        <div class="dgPhaseLine"><b>${dg.phaseLabel}</b><span>${Math.floor(dg.t)}s</span></div>
        <div class="dgSelfVital">❤️ ${Math.max(0, Math.round(pl.hp))}${shTxt}/${pl.maxHp} · 💧 ${Math.round(pl.mp)}/${pl.maxMp - pl.reservedMp}</div>
        <div class="dgMateList">${mateRows}</div>
      </div>
    `;
  }
}

/* ================= 副本高品質戰場渲染管線 ================= */
function drawDungeon() {
  if (!dgCtx || !dg) return;
  const c = dgCtx;
  const { W, H, boss, player } = dg;

  c.save();
  if (dg.shakeT > 0) {
    c.translate(rnd(-dg.shakeAmp, dg.shakeAmp), rnd(-dg.shakeAmp, dg.shakeAmp));
  }

  /* 1. 真實生態插畫戰場地板（裁切對準 Boss 祭壇石陣，徹底告別單調漸層！） */
  const bgImg = getImage(mapGroundUrl(dg.mapTierBg));
  if (bgImg) {
    // 裁切右上 Boss 圓形神殿祭壇區域並暗化氛圍，令特效與角色極度清晰
    const sx = bgImg.naturalWidth * 0.50;
    const sy = 0;
    const sw = bgImg.naturalWidth * 0.50;
    const sh = bgImg.naturalHeight * 0.56;
    c.drawImage(bgImg, sx, sy, sw, sh, 0, 0, W, H);
    c.fillStyle = dg.mode === 'ruins' ? 'rgba(24, 16, 8, 0.42)' : dg.mode === 'spire' ? 'rgba(10, 18, 32, 0.38)' : 'rgba(12, 8, 22, 0.48)';
    c.fillRect(0, 0, W, H);
  } else {
    const grad = c.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#201835');
    grad.addColorStop(1, '#100d1c');
    c.fillStyle = grad;
    c.fillRect(0, 0, W, H);
  }

  /* 戰場圓形懸崖／祭壇石環邊界 */
  c.save();
  const cx = W * 0.5;
  const cy = H * 0.52;
  c.strokeStyle = dg.mode === 'spire' ? 'rgba(135, 215, 255, 0.48)' : 'rgba(255, 215, 130, 0.24)';
  c.lineWidth = dg.mode === 'spire' ? 3 : 2;
  c.beginPath();
  c.ellipse(cx, cy, W * 0.45, H * 0.40, 0, 0, Math.PI * 2);
  c.stroke();
  c.restore();

  /* 2. P3 滅世衝擊波：即時繪製 4 根石柱身後嘅「安全陰影扇區」！ */
  if (dg.wipeCharge && boss) {
    const p = clamp(dg.wipeCharge.t / dg.wipeCharge.dur, 0, 1);
    c.save();
    // 危險紅紫全場擴張波
    c.fillStyle = `rgba(185, 32, 88, ${(0.12 + p * 0.22).toFixed(3)})`;
    c.fillRect(0, 0, W, H);
    c.strokeStyle = '#ff4d6d';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(boss.x, boss.y, p * Math.max(W, H) * 0.72, 0, Math.PI * 2);
    c.stroke();

    // 繪製每條石柱背後嘅綠色「安全陰影區」
    for (const pil of dg.pillars) {
      if (!pil.alive) continue;
      const bToP = Math.hypot(pil.x - boss.x, pil.y - boss.y);
      const ang = Math.atan2(pil.y - boss.y, pil.x - boss.x);
      const half = Math.atan2(pil.r + 14, Math.max(25, bToP));
      const far = Math.max(W, H);
      c.fillStyle = 'rgba(46, 204, 113, 0.28)';
      c.strokeStyle = 'rgba(105, 219, 124, 0.85)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(pil.x + Math.cos(ang - Math.PI / 2) * pil.r, pil.y + Math.sin(ang - Math.PI / 2) * pil.r);
      c.lineTo(boss.x + Math.cos(ang - half) * far, boss.y + Math.sin(ang - half) * far);
      c.lineTo(boss.x + Math.cos(ang + half) * far, boss.y + Math.sin(ang + half) * far);
      c.lineTo(pil.x + Math.cos(ang + Math.PI / 2) * pil.r, pil.y + Math.sin(ang + Math.PI / 2) * pil.r);
      c.closePath();
      c.fill();
      c.stroke();

      // 安全區標籤
      const lx = pil.x + Math.cos(ang) * 44;
      const ly = pil.y + Math.sin(ang) * 44;
      c.fillStyle = '#b2f2bb';
      c.font = '800 10px "Noto Sans TC", sans-serif';
      c.textAlign = 'center';
      c.fillText('🛡️ 安全區', lx, ly);
    }
    c.restore();
  }

  /* 3. 共鳴遺跡：6 座發光實體符文台＋連去中央巨像嘅金色能量導管 */
  if (dg.mode === 'ruins' && dg.runes.length > 0) {
    for (const r of dg.runes) {
      const lit = r.litOrder > 0;
      c.save();
      if (lit && boss) {
        c.strokeStyle = 'rgba(255, 217, 102, 0.8)';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(r.x, r.y);
        c.lineTo(boss.x, boss.y);
        c.stroke();
      }
      c.fillStyle = lit ? 'rgba(245, 196, 69, 0.34)' : 'rgba(18, 24, 38, 0.78)';
      c.strokeStyle = lit ? '#ffd97d' : 'rgba(180, 210, 255, 0.55)';
      c.lineWidth = lit ? 3 : 2;
      c.beginPath();
      c.ellipse(r.x, r.y, r.r, r.r * 0.72, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.font = '700 15px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#fff';
      c.fillText(r.sym, r.x, r.y - 2);
      c.font = '800 9.5px "Noto Sans TC", sans-serif';
      c.fillStyle = lit ? '#ffe082' : '#dbe4ff';
      c.fillText(lit ? `${r.name} #${r.litOrder}` : r.name, r.x, r.y + r.r * 0.72 + 9);
      c.restore();
    }
  }

  /* 4. 地面治癒陣／流沙漩渦／危險紅圈／分擔圈／扇形／直線／旋轉死光 */
  for (const hz of dg.healZones) {
    c.save();
    c.fillStyle = 'rgba(105, 219, 124, 0.24)';
    c.strokeStyle = '#69db7c';
    c.lineWidth = 2;
    c.setLineDash([7, 5]);
    c.beginPath();
    c.ellipse(hz.x, hz.y, hz.r, hz.r * 0.62, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
  }

  if (dg.vortex) {
    const v = dg.vortex;
    c.save();
    c.translate(v.x, v.y);
    c.rotate(dg.t * 3.2);
    c.strokeStyle = 'rgba(245, 184, 72, 0.58)';
    c.lineWidth = 2.5;
    for (let k = 1; k <= 3; k++) {
      c.beginPath();
      c.arc(0, 0, v.r * (k / 3), 0, Math.PI * 1.45);
      c.stroke();
    }
    c.restore();
  }

  for (const cn of dg.cones) {
    const p = clamp(cn.t / cn.dur, 0, 1);
    c.save();
    c.fillStyle = 'rgba(232, 62, 102, 0.22)';
    c.beginPath();
    c.moveTo(cn.x, cn.y);
    c.arc(cn.x, cn.y, cn.r, cn.ang - cn.halfAng, cn.ang + cn.halfAng);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(232, 62, 102, 0.34)';
    c.beginPath();
    c.moveTo(cn.x, cn.y);
    c.arc(cn.x, cn.y, cn.r * p, cn.ang - cn.halfAng, cn.ang + cn.halfAng);
    c.closePath();
    c.fill();
    c.strokeStyle = '#ff5c77';
    c.lineWidth = 2;
    c.stroke();
    c.restore();
  }

  for (const ln of dg.lines) {
    const p = clamp(ln.t / ln.dur, 0, 1);
    const ang = Math.atan2(ln.y2 - ln.y1, ln.x2 - ln.x1);
    const len = Math.hypot(ln.x2 - ln.x1, ln.y2 - ln.y1);
    c.save();
    c.translate(ln.x1, ln.y1);
    c.rotate(ang);
    c.fillStyle = 'rgba(255, 86, 112, 0.22)';
    c.fillRect(0, -ln.halfW, len, ln.halfW * 2);
    c.fillStyle = 'rgba(255, 196, 70, 0.42)';
    c.fillRect(0, -ln.halfW * p, len, ln.halfW * 2 * p);
    c.strokeStyle = '#ff6b7a';
    c.lineWidth = 1.8;
    c.strokeRect(0, -ln.halfW, len, ln.halfW * 2);
    c.restore();
  }

  for (const dc of dg.dangerCircles) {
    const p = clamp(dc.t / dc.dur, 0, 1);
    c.save();
    c.fillStyle = 'rgba(236, 67, 102, 0.24)';
    c.beginPath();
    c.ellipse(dc.x, dc.y, dc.r, dc.r * 0.65, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#ff5c77';
    c.lineWidth = 2.5;
    c.beginPath();
    c.ellipse(dc.x, dc.y, dc.r * p, dc.r * 0.65 * p, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  for (const sr of dg.soakRings) {
    const p = clamp(sr.t / sr.dur, 0, 1);
    c.save();
    c.fillStyle = 'rgba(255, 209, 102, 0.24)';
    c.strokeStyle = '#ffd166';
    c.lineWidth = 3;
    c.beginPath();
    c.ellipse(sr.x, sr.y, sr.r, sr.r * 0.68, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.ellipse(sr.x, sr.y, sr.r * (1 - p), sr.r * 0.68 * (1 - p), 0, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = '#fff4c2';
    c.font = '800 10.5px "Noto Sans TC", sans-serif';
    c.textAlign = 'center';
    c.fillText('🟡 集合分擔！', sr.x, sr.y - sr.r * 0.68 - 6);
    c.restore();
  }

  if (dg.solarBeam) {
    const sb = dg.solarBeam;
    const x2 = sb.x + Math.cos(sb.ang) * sb.len;
    const y2 = sb.y + Math.sin(sb.ang) * sb.len;
    c.save();
    c.lineCap = 'round';
    c.strokeStyle = sb.t < 0.65 ? 'rgba(255, 220, 100, 0.35)' : 'rgba(255, 180, 40, 0.85)';
    c.lineWidth = sb.t < 0.65 ? 8 : 22;
    c.beginPath();
    c.moveTo(sb.x, sb.y);
    c.lineTo(x2, y2);
    c.stroke();
    if (sb.t >= 0.65) {
      c.strokeStyle = '#fff9db';
      c.lineWidth = 7;
      c.stroke();
    }
    c.restore();
  }

  /* 點地移動目的地光環 */
  if (dg.moveTarget) {
    c.save();
    c.strokeStyle = 'rgba(105, 219, 124, 0.72)';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(dg.moveTarget.x, dg.moveTarget.y, 12, 7, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  /* 5. Y 軸排序繪製所有立體物件（石柱＋供能水晶＋小怪＋Boss＋隊友＋玩家！） */
  const drawables = [];
  for (const pil of dg.pillars) {
    if (pil.alive) drawables.push({ y: pil.y, fn: () => drawDungeonPillar(c, pil) });
  }
  for (const py of dg.pylons) {
    if (py.hp > 0) drawables.push({ y: py.y, fn: () => drawDungeonPylon(c, py) });
  }
  for (const a of dg.adds) {
    if (a.hp > 0) drawables.push({ y: a.y, fn: () => drawDungeonAdd(c, a) });
  }
  if (boss && boss.hp > 0) {
    drawables.push({ y: boss.y, fn: () => drawDungeonBoss(c, boss) });
  }
  for (const m of dg.mates) {
    if (m.hp > 0) drawables.push({ y: m.y, fn: () => drawDungeonMate(c, m) });
  }
  drawables.push({ y: player.y, fn: () => drawDungeonPlayer(c, player) });

  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();

  /* 6. 加色 VFX 與光束 */
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const b of dg.beams) {
    c.strokeStyle = b.color;
    c.lineWidth = 3.5;
    c.beginPath();
    c.moveTo(b.x1, b.y1);
    c.lineTo(b.x2, b.y2);
    c.stroke();
  }
  for (const fx of dg.vfx) {
    const img = getImage(vfxUrl(fx.name));
    if (img) {
      const D = fx.r * 2;
      c.globalAlpha = clamp(1 - fx.t / fx.dur, 0, 1);
      c.drawImage(img, fx.x - D / 2, fx.y - D / 2, D, D);
    }
  }
  c.restore();

  /* 7. 頂部 Boss 血條／護盾／讀條／易傷狀態 */
  if (boss && boss.hp > 0) {
    drawDungeonBossBar(c, W, boss);
  }

  /* 8. 跳字 */
  for (const f of dg.floats) {
    c.font = `900 ${f.size}px "Noto Sans TC", sans-serif`;
    c.textAlign = 'center';
    c.strokeStyle = 'rgba(0,0,0,0.85)';
    c.lineWidth = 3;
    c.strokeText(f.txt, f.x, f.y);
    c.fillStyle = f.color;
    c.fillText(f.txt, f.x, f.y);
  }

  c.restore();
}

function drawDungeonPillar(c, pil) {
  const img = getImage(propUrl('pillar'));
  c.fillStyle = 'rgba(0,0,0,0.42)';
  c.beginPath();
  c.ellipse(pil.x, pil.y + 4, pil.r + 4, pil.r * 0.55, 0, 0, Math.PI * 2);
  c.fill();
  if (img) {
    c.drawImage(img, pil.x - 28, pil.y - 76, 56, 86);
  } else {
    c.fillStyle = '#495057';
    c.fillRect(pil.x - 16, pil.y - 54, 32, 58);
  }
}

function drawDungeonPylon(c, py) {
  const img = getImage(propUrl('crystal'));
  const pulse = 1 + 0.06 * Math.sin(dg.t * 6);
  // 連向 Boss 嘅紫色供能鎖鏈
  if (dg.boss) {
    c.save();
    c.strokeStyle = 'rgba(180, 110, 255, 0.72)';
    c.lineWidth = 3;
    c.setLineDash([8, 6]);
    c.lineDashOffset = -dg.t * 40;
    c.beginPath();
    c.moveTo(py.x, py.y - 24);
    c.lineTo(dg.boss.x, dg.boss.y - 24);
    c.stroke();
    c.restore();
  }
  c.save();
  if (py.hitFlash > 0) c.filter = 'brightness(2.2)';
  if (img) c.drawImage(img, py.x - 28 * pulse, py.y - 62 * pulse, 56 * pulse, 68 * pulse);
  c.restore();
  // 血條
  const pct = clamp(py.hp / py.maxHp, 0, 1);
  c.fillStyle = 'rgba(0,0,0,0.75)';
  c.fillRect(py.x - 24, py.y - 70, 48, 6);
  c.fillStyle = '#b197fc';
  c.fillRect(py.x - 23, py.y - 69, 46 * pct, 4);
  c.fillStyle = '#e5dbff';
  c.font = '800 9.5px "Noto Sans TC", sans-serif';
  c.textAlign = 'center';
  c.fillText('💎 供能水晶', py.x, py.y - 74);
}

function drawDungeonAdd(c, a) {
  const img = getMonsterFrame(a.spr, 'run', dg.t, 0);
  c.fillStyle = 'rgba(0,0,0,0.34)';
  c.beginPath();
  c.ellipse(a.x, a.y + 4, a.r * 0.85, a.r * 0.42, 0, 0, Math.PI * 2);
  c.fill();
  if (img) {
    const h = a.isElite ? 76 : 54;
    const w = h * (img.naturalWidth / Math.max(1, img.naturalHeight));
    c.save();
    if (a.hitFlash > 0) c.filter = 'brightness(2.1)';
    c.drawImage(img, a.x - w / 2, a.y - h + 10, w, h);
    c.restore();
  }
  const pct = clamp(a.hp / a.maxHp, 0, 1);
  c.fillStyle = 'rgba(0,0,0,0.7)';
  c.fillRect(a.x - 20, a.y - (a.isElite ? 74 : 52), 40, 5);
  c.fillStyle = a.isElite ? '#fcc419' : '#ff6b6b';
  c.fillRect(a.x - 19, a.y - (a.isElite ? 73 : 51), 38 * pct, 3);
}

function drawDungeonBoss(c, boss) {
  c.fillStyle = 'rgba(0,0,0,0.45)';
  c.beginPath();
  c.ellipse(boss.x, boss.y + 8, boss.r * 1.15, boss.r * 0.52, 0, 0, Math.PI * 2);
  c.fill();

  const bImg = getMonsterFrame(boss.spr, boss.hitFlash > 0 ? 'hit' : 'idle', dg.t, 0);
  if (bImg) {
    const bh = 128;
    const bw = bh * (bImg.naturalWidth / Math.max(1, bImg.naturalHeight));
    c.save();
    if (dg.phase === 'puzzle') c.filter = 'grayscale(0.75) brightness(0.72)';
    else if (boss.hitFlash > 0) c.filter = 'brightness(2.1)';
    c.drawImage(bImg, boss.x - bw / 2, boss.y - bh + 22, bw, bh);
    c.restore();
  }

  /* 無敵結界或護盾外環 */
  if (boss.invuln || boss.shield > 0) {
    c.save();
    c.strokeStyle = boss.invuln ? 'rgba(177, 151, 252, 0.85)' : 'rgba(76, 201, 240, 0.85)';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(boss.x, boss.y - 36, 54, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  /* 暈眩／易傷標示 */
  if (boss.stunT > 0 || boss.vulnT > 0) {
    c.fillStyle = boss.stunT > 0 ? '#ffd43b' : '#ff8787';
    c.font = '900 11px "Noto Sans TC", sans-serif';
    c.textAlign = 'center';
    c.fillText(boss.stunT > 0 ? '💫 暈眩易傷 +35%' : '🔥 易傷 +35%', boss.x, boss.y - 108);
  }
}

function drawDungeonMate(c, m) {
  const f = FRIEND_MAP[m.id];
  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.beginPath();
  c.ellipse(m.x, m.y + 4, 15, 6.5, 0, 0, Math.PI * 2);
  c.fill();

  const act = m.moving ? 'run' : 'idle';
  const mImg = getHeroFrame(m.spr, act, (Math.floor(dg.t * (m.moving ? 10 : 6)) % 4) + 1);
  if (mImg) {
    const mh = 66;
    const mw = mh * (mImg.naturalWidth / Math.max(1, mImg.naturalHeight));
    c.save();
    c.translate(m.x, m.y + 8);
    c.scale(m.face, 1);
    c.drawImage(mImg, -mw / 2, -mh, mw, mh);
    c.restore();
  }
  const wpns = MATE_WEAPONS[m.id];
  if (wpns) {
    drawEquippedWeapons(c, {
      x: m.x, y: m.y, face: m.face,
      state: m.moving ? 'Move' : 'Idle',
      animT: dg.t,
      casting: m.castAnim > 0 ? { phase: 'rec', t: 0.1, dur: 0.25 } : null,
      isChanneling: false,
      mainItem: wpns.main, offItem: wpns.off, scale: 0.78,
    });
  }

  c.font = '800 10px "Noto Sans TC", sans-serif';
  c.textAlign = 'center';
  c.fillStyle = f?.color || '#fff';
  c.fillText(`${f?.name}·${m.role}`, m.x, m.y - 58);

  /* 解謎階段隊友頭頂線索氣泡（高於角色名牌唔重疊！） */
  if (m.bubble) {
    c.save();
    c.fillStyle = 'rgba(14, 20, 32, 0.94)';
    c.strokeStyle = '#ffd97d';
    c.lineWidth = 1.4;
    c.beginPath();
    c.roundRect(m.x - 40, m.y - 92, 80, 20, 6);
    c.fill();
    c.stroke();
    c.fillStyle = '#ffe082';
    c.font = '800 10.5px "Noto Sans TC", sans-serif';
    c.fillText(m.bubble, m.x, m.y - 78);
    c.restore();
  }
}

function drawDungeonPlayer(c, pl) {
  /* 翻滾殘影 */
  for (const tr of pl.dodgeTrail) {
    c.save();
    c.globalAlpha = 0.35 * (1 - tr.t / tr.dur);
    c.fillStyle = '#74c0fc';
    c.beginPath();
    c.arc(tr.x, tr.y - 24, 16, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  /* 玩家啟用嘅常駐光環地紋 */
  const auras = getDgActiveAuras();
  if (auras.length > 0) {
    c.save();
    auras.forEach((a, idx) => {
      const rx = 30 + idx * 7;
      c.strokeStyle = a.elemColor;
      c.globalAlpha = 0.6;
      c.lineWidth = 1.8;
      c.setLineDash([8, 6]);
      c.lineDashOffset = (idx % 2 === 0 ? -1 : 1) * dg.t * 28;
      c.beginPath();
      c.ellipse(pl.x, pl.y + 4, rx, rx * 0.45, 0, 0, Math.PI * 2);
      c.stroke();
    });
    c.restore();
  }

  c.fillStyle = 'rgba(0,0,0,0.36)';
  c.beginPath();
  c.ellipse(pl.x, pl.y + 5, 18, 7.5, 0, 0, Math.PI * 2);
  c.fill();

  const hDef = HEROES[S.hero] || HEROES[0];
  const pImg = getHeroFrame(hDef.spr, pl.moving ? 'run' : 'idle', (Math.floor(dg.t * 10) % 4) + 1);
  if (pImg) {
    const ph = 74;
    const pw = ph * (pImg.naturalWidth / Math.max(1, pImg.naturalHeight));
    c.save();
    c.translate(pl.x, pl.y + 9);
    c.scale(pl.face, 1);
    if (pl.dodgeT > 0) c.globalAlpha = 0.72;
    c.drawImage(pImg, -pw / 2, -ph, pw, ph);
    c.restore();
  }

  drawEquippedWeapons(c, {
    x: pl.x, y: pl.y, face: pl.face,
    state: pl.moving ? 'Move' : 'Idle',
    animT: dg.t,
    casting: pl.atkT > 0.06 ? { phase: 'rec', t: 0.1, dur: 0.22 } : null,
    isChanneling: false,
    mainItem: S.equipped['主手'] || null,
    offItem: S.equipped['副手'] || null,
    scale: 0.92,
  });

  /* 鋼鐵聖盾金光泡泡 */
  if (pl.shield > 0) {
    c.save();
    c.strokeStyle = pl.ironBarrierT > 0 ? '#ffd97d' : '#74c0fc';
    c.lineWidth = 2.2;
    c.beginPath();
    c.arc(pl.x, pl.y - 26, 32, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  /* 玩家頭頂小金三角識別標記 */
  c.fillStyle = '#ffd97d';
  c.beginPath();
  c.moveTo(pl.x, pl.y - 68);
  c.lineTo(pl.x - 5, pl.y - 76);
  c.lineTo(pl.x + 5, pl.y - 76);
  c.closePath();
  c.fill();
}

function drawDungeonBossBar(c, W, boss) {
  const barW = Math.min(246, W - 36);
  const bx = W / 2 - barW / 2;
  c.save();
  c.fillStyle = 'rgba(10, 14, 22, 0.82)';
  c.strokeStyle = 'rgba(255, 190, 120, 0.45)';
  c.lineWidth = 1.2;
  c.beginPath();
  c.roundRect(bx - 3, 9, barW + 6, 17, 8);
  c.fill();
  c.stroke();

  const pct = clamp(boss.hp / Math.max(1, boss.maxHp), 0, 1);
  c.fillStyle = boss.invuln ? '#845ef7' : '#e0315a';
  c.beginPath();
  c.roundRect(bx, 12, Math.max(4, barW * pct), 11, 5);
  c.fill();

  /* 階段刻度缺口（65% / 30%，置於血條上下邊緣唔遮字！） */
  if (dg.mode === 'trinity') {
    c.fillStyle = 'rgba(255, 232, 163, 0.85)';
    for (const mark of [0.65, 0.30]) {
      const mx = bx + barW * mark;
      c.fillRect(mx - 0.75, 9, 1.5, 3);
      c.fillRect(mx - 0.75, 23, 1.5, 3);
    }
  }

  if (boss.shield > 0) {
    c.fillStyle = '#4cc9f0';
    c.fillRect(bx, 25, barW * clamp(boss.shield / Math.max(1, boss.maxShield), 0, 1), 4);
  }

  c.fillStyle = '#fff';
  c.font = '800 10.5px "Noto Sans TC", sans-serif';
  c.textAlign = 'center';
  const label = dg.phase === 'puzzle'
    ? '🔒 符文封印中（依序踩上 3 枚發光符文台）'
    : boss.invuln
      ? `🛡️ ${boss.name} · 無敵（先破兩側水晶！）`
      : `👑 ${boss.name}  ${fmt(Math.max(0, boss.hp))} / ${fmt(boss.maxHp)}`;
  c.fillText(label, W / 2, 21);

  if (boss.castT > 0) {
    const cp = 1 - boss.castT / boss.castDur;
    c.fillStyle = 'rgba(0,0,0,0.75)';
    c.fillRect(bx, 31, barW, 10);
    c.fillStyle = '#ffd43b';
    c.fillRect(bx + 1, 32, (barW - 2) * cp, 8);
    c.fillStyle = '#181002';
    c.font = '900 9px "Noto Sans TC", sans-serif';
    c.fillText(`⚡ 讀條：${boss.castName}（快撳打斷！）`, W / 2, 39);
  }
  c.restore();
}

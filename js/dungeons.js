/* 全面重製 · 多房間捲動探索戰術副本引擎（v3）：
   - 徹底告別單格木樁房！每個副本都係完整 3 連通房間迷宮（DW=760 × DH=1540，鏡頭流暢跟隨）：
     • 室 1【前廳伏擊與機關陷阱】：避開週期性尖刺／電擊地陷，清剿先鋒守衛震碎能量閘門 1！
     • 室 2【精英守門／遺跡符文＋秘寶箱＋二選一強化聖壇】：打敗守門精英（或喺共鳴遺跡親身踩踏 6 座發光符文台），
       解鎖可打爆嘅【副本秘寶箱】同【狂暴聖壇 vs 聖佑聖壇】二選一增益，再衝入終極王座！
     • 室 3【終極首領聖殿】：Boss 頭條即時附帶「⏳ 下一招機制倒數時間軸」，支援多階段轉場、石柱掩體安全陰影、
       雙水晶破無敵、金色分擔隕石、360° 旋轉太陽死光、直線雷霆吐息！
   - 全新【隊長戰術指揮系統】：🎯 集火（全隊轉火＋增傷18%）／🛡️ 穩血（坦開盾＋補開群補陣）／💨 散開（全隊加速閃避）
   - 全面接入「人武一體同步動作骨架」（computeHeroRig + back/front 分層）同「三層不遮人特效」！ */

import { getHeroFrame, getMonsterFrame, getImage, mapGroundUrl, propUrl, vfxUrl } from './assets.js';
import { HEROES, FRIEND_MAP, PUZZLE_RUNES } from './data/world.js';
import { S, rnd, irnd, clamp, fmt, makeLegendary, generateRandomItem, saveGame } from './state.js';
import { world, recompileBuild } from './combat.js';
import { playHit, playClick, playLegendaryDrop, playLevelUp } from './audio.js';
import { computeHeroRig, drawHeroWeaponLayer } from './weaponVisuals.js';

export const DG_DIFFICULTIES = {
  normal: { key: 'normal', name: '普通', badge: '普通', hpMul: 1.0,  dmgMul: 1.0,  rewardMul: 1.0, color: '#63e6be' },
  heroic: { key: 'heroic', name: '英雄', badge: '英雄', hpMul: 1.55, dmgMul: 1.32, rewardMul: 1.5, color: '#74c0fc' },
  epic:   { key: 'epic',   name: '史詩', badge: '史詩', hpMul: 2.25, dmgMul: 1.68, rewardMul: 2.2, color: '#ffa94d' },
};

const DW = 760;
const DH = 1540;

/* 3 個連通房間與 2 條拱門走廊嘅精準幾何定義 */
const ROOM_RECTS = [
  { id: 1, name: '前廳陷阱', x1: 86,  x2: 674, y1: 1120, y2: 1468 }, // Room 1 (Start)
  { id: 2, name: '守門聖壇', x1: 86,  x2: 674, y1: 600,  y2: 1000 }, // Room 2 (Elites / Puzzle + Chest + Shrines)
  { id: 3, name: '首領聖殿', x1: 68,  x2: 692, y1: 82,   y2: 480  }, // Room 3 (Boss Sanctum)
];
const CORRIDORS = [
  { gateIdx: 0, x1: 306, x2: 454, y1: 980, y2: 1140 }, // Between R1 & R2
  { gateIdx: 1, x1: 306, x2: 454, y1: 460, y2: 620  }, // Between R2 & R3
];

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
    /* 點擊副本戰場任意位置直接移動（自動換算相機世界座標！） */
    dgCanvas.addEventListener('pointerdown', (e) => {
      if (!dg || dg.over) return;
      const rect = dgCanvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const wx = sx / dg.camScale + dg.camLeft;
      const wy = sy / dg.camScale + dg.camTop;
      dg.moveTarget = { x: clamp(wx, 70, DW - 70), y: clamp(wy, 86, DH - 72), t: 0.45 };
      if (dg.auto) dg.manualOverrideT = 1.6;
    });

    window.addEventListener('keydown', (e) => {
      if (!dg || dg.over) return;
      const k = e.key.toLowerCase();
      if (k === ' ') {
        e.preventDefault();
        triggerDungeonDodge();
      } else if (k === 'e') {
        triggerDungeonInterrupt();
      } else if (k >= '1' && k <= '6') {
        dgCastSkillByIdx(Number(k) - 1);
      }
    });
  }
}

export function isDungeonActive() {
  return !!dg;
}

/* 浮動戰術通話條（取代佔位嘅底部聊天室，同時同步寫入隊伍頻道記錄！） */
function dgCallout(senderId, text) {
  if (onChatCallback) onChatCallback('team', senderId, text);
  const bar = document.getElementById('dgToastBar');
  if (!bar) return;
  const f = senderId === 'sys' ? null : FRIEND_MAP[senderId];
  bar.innerHTML = f
    ? `<span class="dgCallName" style="color:${f.color}">${f.name}·${f.role}</span> ${text}`
    : `<span class="dgCallName" style="color:#ffd97d">📢 戰況</span> ${text}`;
  bar.classList.remove('hidden');
  clearTimeout(dgCallout._t);
  dgCallout._t = setTimeout(() => bar.classList.add('hidden'), 3600);
}

function showDgBanner(txt, tone = 'danger') {
  const el = document.getElementById('dgBanner');
  if (!el) return;
  el.textContent = txt;
  el.dataset.tone = tone;
  el.classList.remove('hidden');
  clearTimeout(showDgBanner._t);
  showDgBanner._t = setTimeout(() => el.classList.add('hidden'), 2800);
}

function updateRoomPillsUI() {
  const el = document.getElementById('dgRoomPills');
  if (!el || !dg) return;
  const names = dg.mode === 'ruins'
    ? ['室1 前廳', '室2 符文陣', '室3 巨像殿']
    : dg.mode === 'spire'
      ? ['室1 雷霆廊', '室2 雙子廳', '室3 古龍頂']
      : ['室1 暗影廊', '室2 聖壇廳', '室3 王座殿'];
  el.innerHTML = names.map((nm, i) => {
    const rId = i + 1;
    const done = dg.roomCleared[i];
    const cur = dg.curRoom === rId;
    return `<span class="dgRpill${cur ? ' cur' : ''}${done ? ' done' : ''}">${done ? '✓' : (rId === 3 ? '👑' : rId)} ${nm}</span>`;
  }).join('');
}

function updateModePillUI(isAuto) {
  const pill = document.getElementById('dgModePill');
  if (!pill) return;
  pill.textContent = isAuto ? '🤖 自動協助' : '🕹️ 手動';
  pill.style.borderColor = isAuto ? 'rgba(99, 230, 190, 0.55)' : 'rgba(240, 185, 56, 0.55)';
  pill.onclick = () => {
    if (!dg || dg.over) return;
    if (dg.mode === 'ruins' && dg.curRoom === 2 && !dg.ruinsSolved) {
      showDgBanner('🧩 符文室需親身走位踩上 3 枚發光符文台！', 'info');
      return;
    }
    playClick();
    dg.auto = !dg.auto;
    updateModePillUI(dg.auto);
    showDgBanner(dg.auto ? '🤖 智能輔助已開啟（會自動過房、開箱、打王）' : '🕹️ 已切換至全手動戰術操控', 'info');
  };
}

function createBaseDungeon(mode, difficulty, autoMode, mapTierBg, title) {
  if (!world.compiled) recompileBuild();
  const cs = world.compiled.charStats;
  const diff = DG_DIFFICULTIES[difficulty] || DG_DIFFICULTIES.normal;

  document.getElementById('dungeonOverlay').classList.remove('hidden');
  document.getElementById('dgResultModal').classList.add('hidden');
  document.getElementById('dgTitle').textContent = `${title} · ${diff.name}`;
  updateModePillUI(autoMode);

  fitDgCanvas();
  const W = dgCanvas.clientWidth || 400;
  const H = dgCanvas.clientHeight || 560;

  /* 預設開啟玩家已有嘅光環並計算魔力保留 */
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

  const state = {
    mode,
    difficulty: diff.key,
    diff,
    auto: autoMode,
    manualOverrideT: 0,
    mapTierBg,
    over: false,
    t: 0,
    W,
    H,
    camX: DW * 0.5,
    camY: 1320,
    camLeft: 0,
    camTop: 800,
    camScale: 1,
    shakeT: 0,
    shakeAmp: 0,

    curRoom: 1,
    roomCleared: [false, false, false],
    gatesOpen: [false, false],
    bossEngaged: false,
    phase: 1,
    phaseLabel: '室1 · 前廳伏擊',
    moveTarget: null,
    joy: { x: 0, y: 0 },

    /* 隊長戰術指揮狀態 */
    cmdState: {
      focusT: 0, focusCd: 0,
      defendT: 0, defendCd: 0,
      spreadT: 0, spreadCd: 0,
    },
    shrineBuff: null, // 'fury' | 'aegis'

    player: {
      x: DW * 0.5, y: 1410, face: 1, aimAngle: -Math.PI / 2,
      hp: cs.maxHp, maxHp: cs.maxHp,
      mp: availMp, maxMp: cs.maxMp, reservedMp,
      shield: 0, shieldT: 0,
      dodgeT: 0, dodgeCd: 0, dodgeTrail: [],
      casting: null, channelInst: null, channelTickT: 0,
      atkT: 0, poisonT: 0, moving: false,
      activeAuras,
      ironBarrierT: 0, ironBarrierRed: 0,
      warshoutT: 0, warshoutMore: 0, warshoutMoveInc: 0,
      endureRegenT: 0,
      moraleT: 0,
    },
    cooldowns: new Map(),

    /* 場地實體與機關 */
    traps: [],
    chests: [],
    shrines: [],
    pillars: [],
    pylons: [],
    adds: [],
    boss: null,
    mates: [],
    runes: [],
    answer: [],
    picked: [],
    ruinsSolved: false,

    /* 戰鬥危害與視覺 */
    dangerCircles: [],
    soakRings: [],
    cones: [],
    lines: [],
    solarBeam: null,
    vortex: null,
    wipeCharge: null,
    healZones: [],
    vfxGround: [],
    vfxAir: [],
    beams: [],
    floats: [],

    eventTimer: 4.5,
    eventStep: 0,
    nextMechLabel: '',
    hudTick: 0,

    stats: {
      playerDmg: 0,
      interrupts: 0,
      dodges: 0,
      soaks: 0,
      pillarSaves: 0,
      chestsOpened: 0,
      hitsTaken: 0,
    },
  };

  /* 室 1 週期性地刺／電擊陷阱（實質探索風險！） */
  state.traps = [
    { x: 260, y: 1280, r: 38, period: 4.2, phase: 0.0, hitCd: 0 },
    { x: 500, y: 1280, r: 38, period: 4.2, phase: 2.1, hitCd: 0 },
    { x: 380, y: 1185, r: 36, period: 3.8, phase: 1.0, hitCd: 0 },
  ];

  return state;
}

/* 預告下一招 Boss 機制名稱（顯示喺 Boss 血條下嘅倒數時間軸！） */
function previewNextBossMechName(mode, step) {
  if (mode === 'trinity') {
    const names = ['⚔️ 暗影扇形斬', '⚡ 深淵爆裂 (可打斷)', '🟡 金色分擔隕石', '👾 虛空小鬼＋劇毒', '🛡️ 深淵護盾 (破盾)'];
    return names[step % names.length];
  }
  if (mode === 'ruins') {
    const names = ['☀️ 360° 旋轉太陽死光', '🌪️ 流沙漩渦', '⚡ 太陽審判 (可打斷)', '🌋 大地裂縫衝擊'];
    return names[step % names.length];
  }
  const names = ['⚡ 直線雷霆吐息', '🌩️ 天穹落雷矩陣', '⚡ 蒼穹滅雷 (可打斷)', '🛡️ 雷電風盾 (破盾)'];
  return names[step % names.length];
}

function spawnRoom2Rewards(d) {
  /* 清除室 2 後生成「副本秘寶箱」＋「二選一強化聖壇」 */
  d.chests.push({ x: DW * 0.5, y: 785, r: 26, opened: false });
  d.shrines.push(
    { id: 'fury',  x: 240, y: 725, r: 28, name: '⚔️ 狂暴聖壇', desc: '全隊傷害 +25%', color: '#ff8787', claimed: false },
    { id: 'aegis', x: 520, y: 725, r: 28, name: '🛡️ 聖佑聖壇', desc: '全隊滿血＋35%聖盾', color: '#63e6be', claimed: false },
  );
}

/* ================= 副本 1：深淵王座（3 房多階段團本） ================= */
export function startTrinityDungeon(autoMode = false, difficulty = 'normal') {
  dg = createBaseDungeon('trinity', difficulty, autoMode, 5, '🏰 深淵王座');
  const { diff } = dg;

  /* 室 1 前廳伏擊小隊 */
  const hp1 = Math.round(460 * diff.hpMul);
  dg.adds = [
    { room: 1, name: '暗影哨兵', spr: 'shadowwraith', r: 22, x: 240, y: 1210, hp: hp1, maxHp: hp1, speed: 82, dmg: Math.round(24 * diff.dmgMul), atkCd: 1.1, hitFlash: 0 },
    { room: 1, name: '暗影哨兵', spr: 'shadowwraith', r: 22, x: 520, y: 1210, hp: hp1, maxHp: hp1, speed: 82, dmg: Math.round(24 * diff.dmgMul), atkCd: 1.1, hitFlash: 0 },
    { room: 1, name: '虛空小鬼', spr: 'voidimp',      r: 20, x: 380, y: 1235, hp: Math.round(hp1 * 0.8), maxHp: Math.round(hp1 * 0.8), speed: 92, dmg: Math.round(20 * diff.dmgMul), atkCd: 1.0, hitFlash: 0 },
    /* 室 2 精英守門員（門未開前處於待機） */
    { room: 2, name: '精英·深淵執政官', spr: 'gargoyle', isElite: true, r: 30, x: 270, y: 760, hp: Math.round(1350 * diff.hpMul), maxHp: Math.round(1350 * diff.hpMul), speed: 74, dmg: Math.round(38 * diff.dmgMul), atkCd: 1.25, hitFlash: 0 },
    { room: 2, name: '精英·深淵執政官', spr: 'gargoyle', isElite: true, r: 30, x: 490, y: 760, hp: Math.round(1350 * diff.hpMul), maxHp: Math.round(1350 * diff.hpMul), speed: 74, dmg: Math.round(38 * diff.dmgMul), atkCd: 1.25, hitFlash: 0 },
  ];

  /* 室 3 終極王座：4 根實體掩體石柱＋暗影君主 */
  dg.pillars = [
    { x: 205, y: 200, r: 24, alive: true },
    { x: 555, y: 200, r: 24, alive: true },
    { x: 205, y: 370, r: 24, alive: true },
    { x: 555, y: 370, r: 24, alive: true },
  ];
  const bHp = Math.round(5600 * diff.hpMul);
  dg.boss = {
    name: '深淵暗影君主', spr: 'shadowmonarch',
    x: DW * 0.5, y: 235, r: 42,
    hp: bHp, maxHp: bHp,
    shield: 0, maxShield: Math.round(920 * diff.hpMul), shieldT: 0,
    invuln: false, castT: 0, castDur: 2.9, castName: '', stunT: 0, vulnT: 0,
    atkCd: 1.4, atkAnim: 0, hitFlash: 0, face: 1,
    phaseTriggered2: false, phaseTriggered3: false,
  };
  dg.nextMechLabel = previewNextBossMechName('trinity', 0);

  dg.mates = [
    { id: 'tang', role: '坦克', spr: 'knight',      x: DW * 0.5 - 32, y: 1360, hp: 1450, maxHp: 1450, atkCd: 0.9, face: 1, moving: false, castAnim: 0 },
    { id: 'bao',  role: '補師', spr: 'healer',      x: DW * 0.5 - 70, y: 1425, hp: 820,  maxHp: 820,  atkCd: 1.2, face: 1, moving: false, castAnim: 0 },
    { id: 'kui',  role: '輸出', spr: 'mage',        x: DW * 0.5 + 72, y: 1420, hp: 760,  maxHp: 760,  atkCd: 0.85, face: -1, moving: false, castAnim: 0 },
    { id: 'cha',  role: '輸出', spr: 'swordswoman', x: DW * 0.5 + 34, y: 1365, hp: 860,  maxHp: 860,  atkCd: 0.8, face: -1, moving: false, castAnim: 0 },
  ];

  updateRoomPillsUI();
  renderDungeonControls();
  dgCallout('tang', '進入深淵前廳！小心腳下周期性尖刺陷阱，清完哨兵就破開第 1 道閘門！');
}

/* ================= 副本 2：共鳴遺跡（室1清怪 → 室2實地踩符文＋聖壇寶箱 → 室3巨像） ================= */
export function startResonanceRuins(difficulty = 'normal') {
  dg = createBaseDungeon('ruins', difficulty, false, 4, '🏛️ 共鳴遺跡');
  const { diff } = dg;

  const hp1 = Math.round(440 * diff.hpMul);
  dg.adds = [
    { room: 1, name: '遺跡沙蠍', spr: 'scorpion',  r: 22, x: 250, y: 1215, hp: hp1, maxHp: hp1, speed: 88, dmg: Math.round(24 * diff.dmgMul), atkCd: 1.1, hitFlash: 0 },
    { room: 1, name: '遺跡沙蠍', spr: 'scorpion',  r: 22, x: 510, y: 1215, hp: hp1, maxHp: hp1, speed: 88, dmg: Math.round(24 * diff.dmgMul), atkCd: 1.1, hitFlash: 0 },
    { room: 1, name: '沙岩魔像', spr: 'sandgolem', isElite: true, r: 28, x: 380, y: 1185, hp: Math.round(hp1 * 2.1), maxHp: Math.round(hp1 * 2.1), speed: 68, dmg: Math.round(32 * diff.dmgMul), atkCd: 1.3, hitFlash: 0 },
  ];

  /* 室 2：6 座實體發光符文台排列成太陽六芒陣！ */
  const shuffled = [...PUZZLE_RUNES].sort(() => Math.random() - 0.5);
  dg.answer = shuffled.slice(0, 3);
  dg.picked = [];
  const rcx = DW * 0.5;
  const rcy = 805;
  dg.runes = PUZZLE_RUNES.map((r, i) => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    return { ...r, x: rcx + Math.cos(ang) * 165, y: rcy + Math.sin(ang) * 112, r: 28, litOrder: 0, coolT: 0 };
  });

  const bHp = Math.round(4900 * diff.hpMul);
  dg.boss = {
    name: '遺跡沙漠巨像', spr: 'desertcolossus',
    x: DW * 0.5, y: 245, r: 44,
    hp: bHp, maxHp: bHp,
    shield: 0, maxShield: 0, shieldT: 0,
    invuln: false, castT: 0, castDur: 2.7, castName: '', stunT: 0, vulnT: 0,
    atkCd: 1.45, atkAnim: 0, hitFlash: 0, face: 1,
  };
  dg.nextMechLabel = previewNextBossMechName('ruins', 0);

  dg.mates = [
    { id: 'tang', role: '坦克', spr: 'knight', x: DW * 0.5 - 35, y: 1365, hp: 1400, maxHp: 1400, atkCd: 0.95, face: 1, moving: false, castAnim: 0, bubble: '' },
    { id: 'kui',  role: '輸出', spr: 'mage',   x: DW * 0.5 + 45, y: 1375, hp: 760,  maxHp: 760,  atkCd: 0.85, face: -1, moving: false, castAnim: 0, bubble: '' },
    { id: 'bao',  role: '補師', spr: 'healer', x: DW * 0.5 - 75, y: 1425, hp: 820,  maxHp: 820,  atkCd: 1.2, face: 1, moving: false, castAnim: 0, bubble: '' },
  ];

  updateRoomPillsUI();
  renderDungeonControls();
  dgCallout('kui', '先清晒前廳沙蠍守衛，之後入第 2 室一齊解開太陽六芒符文陣！');
}

/* ================= 副本 3：風暴尖塔（室1雷霆廊 → 室2寒霜雙子＋聖壇 → 室3風暴古龍） ================= */
export function startStormSpire(autoMode = false, difficulty = 'normal') {
  dg = createBaseDungeon('spire', difficulty, autoMode, 6, '⚡ 風暴尖塔');
  const { diff } = dg;

  const hp1 = Math.round(480 * diff.hpMul);
  dg.adds = [
    { room: 1, name: '雷尾電狼', spr: 'thunderwolf', r: 22, x: 230, y: 1220, hp: hp1, maxHp: hp1, speed: 94, dmg: Math.round(26 * diff.dmgMul), atkCd: 1.05, hitFlash: 0 },
    { room: 1, name: '雷尾電狼', spr: 'thunderwolf', r: 22, x: 530, y: 1220, hp: hp1, maxHp: hp1, speed: 94, dmg: Math.round(26 * diff.dmgMul), atkCd: 1.05, hitFlash: 0 },
    { room: 1, name: '精英·風暴元素', spr: 'stormelemental', isElite: true, r: 30, x: 380, y: 1185, hp: Math.round(1150 * diff.hpMul), maxHp: Math.round(1150 * diff.hpMul), speed: 74, dmg: Math.round(36 * diff.dmgMul), atkCd: 1.25, hitFlash: 0 },
    /* 室 2：寒霜雙子守衛 */
    { room: 2, name: '寒霜雙子·阿爾法', spr: 'crystalgolem', isElite: true, r: 32, x: 255, y: 760, hp: Math.round(1450 * diff.hpMul), maxHp: Math.round(1450 * diff.hpMul), speed: 74, dmg: Math.round(40 * diff.dmgMul), atkCd: 1.3, hitFlash: 0 },
    { room: 2, name: '寒霜雙子·貝塔',   spr: 'crystalgolem', isElite: true, r: 32, x: 505, y: 760, hp: Math.round(1450 * diff.hpMul), maxHp: Math.round(1450 * diff.hpMul), speed: 74, dmg: Math.round(40 * diff.dmgMul), atkCd: 1.3, hitFlash: 0 },
  ];

  const bHp = Math.round(5400 * diff.hpMul);
  dg.boss = {
    name: '天穹風暴古龍', spr: 'stormdragon',
    x: DW * 0.5, y: 230, r: 46,
    hp: bHp, maxHp: bHp,
    shield: 0, maxShield: Math.round(880 * diff.hpMul), shieldT: 0,
    invuln: false, castT: 0, castDur: 2.8, castName: '', stunT: 0, vulnT: 0,
    atkCd: 1.35, atkAnim: 0, hitFlash: 0, face: 1,
  };
  dg.nextMechLabel = previewNextBossMechName('spire', 0);

  dg.mates = [
    { id: 'tang', role: '坦克', spr: 'knight',      x: DW * 0.5 - 32, y: 1360, hp: 1450, maxHp: 1450, atkCd: 0.9, face: 1, moving: false, castAnim: 0 },
    { id: 'bao',  role: '補師', spr: 'healer',      x: DW * 0.5 - 70, y: 1425, hp: 820,  maxHp: 820,  atkCd: 1.2, face: 1, moving: false, castAnim: 0 },
    { id: 'jian', role: '輸出', spr: 'archer',      x: DW * 0.5 + 72, y: 1420, hp: 780,  maxHp: 780,  atkCd: 0.82, face: -1, moving: false, castAnim: 0 },
    { id: 'cha',  role: '輸出', spr: 'swordswoman', x: DW * 0.5 + 34, y: 1365, hp: 860,  maxHp: 860,  atkCd: 0.8, face: -1, moving: false, castAnim: 0 },
  ];

  updateRoomPillsUI();
  renderDungeonControls();
  dgCallout('jian', '尖塔 3 連關啟動！第 1 室雷霆先鋒殺到，記得善用右邊指揮掣調動隊友！');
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

/* ---------- 副本實戰控制列（搖桿＋戰術指揮列＋打斷翻滾＋完整真技能列） ---------- */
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
    <div class="dgLeftCol">
      <div class="dgCmdRow">
        <button id="dgCmdFocus"  class="dgCmdBtn" type="button" title="全隊強制轉火＋增傷18%">🎯 集火</button>
        <button id="dgCmdDefend" class="dgCmdBtn" type="button" title="坦開群盾＋補開大補陣">🛡️ 穩血</button>
        <button id="dgCmdSpread" class="dgCmdBtn" type="button" title="全隊加速閃避AoE">💨 散開</button>
      </div>
      <div id="dgJoy" class="dgJoyPad" aria-label="副本移動搖桿">
        <div id="dgJoyKnob" class="dgJoyKnob"></div>
      </div>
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
    const max = 26;
    if (d > max) { dx = (dx / d) * max; dy = (dy / d) * max; }
    if (dg) {
      dg.joy.x = dx / max;
      dg.joy.y = dy / max;
      dg.moveTarget = null;
      if (dg.auto) dg.manualOverrideT = 0.9;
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
  document.getElementById('dgCmdFocus').onclick = () => issueSquadCommand('focus');
  document.getElementById('dgCmdDefend').onclick = () => issueSquadCommand('defend');
  document.getElementById('dgCmdSpread').onclick = () => issueSquadCommand('spread');

  box.querySelectorAll('[data-dgsk]').forEach((btn) => {
    btn.onclick = () => dgCastSkillByIdx(Number(btn.dataset.dgsk));
  });
}

/* 隊長一鍵戰術指揮 AI 隊友！ */
function issueSquadCommand(cmd) {
  if (!dg || dg.over) return;
  const cs = dg.cmdState;
  const pl = dg.player;
  if (cmd === 'focus') {
    if (cs.focusCd > 0) return;
    playClick();
    cs.focusCd = 12;
    cs.focusT = 5.5;
    dg.vfxGround.push({ name: 'flamering', x: pl.x, y: pl.y, r: 95, t: 0, dur: 0.45 });
    dgCallout('cha', '收到【🎯 全軍集火】！5 秒內全隊傷害 +18% 鎖定優先目標！');
    dgFloat(pl.x, pl.y - 52, '🎯 全隊集火 (+18%傷)', '#ffa94d', 13);
  } else if (cmd === 'defend') {
    if (cs.defendCd > 0) return;
    playClick();
    cs.defendCd = 14;
    cs.defendT = 5.0;
    const sh = Math.round(pl.maxHp * 0.24);
    pl.shield = Math.max(pl.shield, sh);
    pl.shieldT = Math.max(pl.shieldT, 5.0);
    dg.healZones.push({ x: pl.x, y: pl.y, r: 105, t: 0, dur: 4.5, tickT: 0.2, healTick: Math.round(pl.maxHp * 0.08) });
    dg.vfxGround.push({ name: 'holyring', x: pl.x, y: pl.y, r: 105, t: 0, dur: 0.5 });
    dgCallout('bao', '收到【🛡️ 穩血防禦】！全隊套聖盾＋腳下展開大型群補結界！');
    dgFloat(pl.x, pl.y - 52, `🛡️ 戰術鐵壁 +${sh}盾`, '#63e6be', 13);
  } else if (cmd === 'spread') {
    if (cs.spreadCd > 0) return;
    playClick();
    cs.spreadCd = 10;
    cs.spreadT = 4.0;
    dgCallout('tang', '收到【💨 散開閃避】！全隊移速 +35% 拉開身位避開範圍技！');
    dgFloat(pl.x, pl.y - 52, '💨 疾行散開 (+35%速)', '#74c0fc', 13);
  }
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
  if (Math.hypot(vx, vy) < 0.15) { vx = pl.face; vy = 0; }
  const len = Math.hypot(vx, vy) || 1;
  for (let s = 1; s <= 4; s++) {
    pl.dodgeTrail.push({ x: pl.x, y: pl.y, t: 0, dur: 0.24 + s * 0.04 });
    pl.x += (vx / len) * 24;
    pl.y += (vy / len) * 24;
    constrainToDungeonRooms(pl, 16);
  }
  dgFloat(pl.x, pl.y - 44, '💨 閃避翻滾', '#74c0fc', 12);
}

function triggerDungeonInterrupt() {
  if (!dg || dg.over || !dg.boss || !dg.bossEngaged) return;
  if (dg.boss.castT > 0) {
    playLevelUp();
    dg.boss.castT = 0;
    dg.boss.stunT = 2.8;
    dg.boss.vulnT = 5.0;
    dg.stats.interrupts++;
    dg.shakeT = 0.22;
    dg.shakeAmp = 5;
    dg.vfxGround.push({ name: 'starburst', x: dg.boss.x, y: dg.boss.y, r: 95, t: 0, dur: 0.4 });
    showDgBanner('✅ 完美打斷！Boss 暈眩 2.8 秒＋全隊傷害 +35%！', 'success');
    dgCallout('tang', '神級打斷！！趁佢易傷 +35% 撳【🎯 集火】一波帶走！');
  } else {
    dgFloat(dg.player.x, dg.player.y - 44, 'Boss 未讀條', '#adb5bd', 11.5);
  }
}

/* 施放玩家任意已編譯插槽技（含旋風引導開關／光環／防禦技／真實前搖後搖！） */
function dgCastSkillByIdx(idx) {
  if (!dg || dg.over) return;
  const inst = (world.compiled?.instances || [])[idx];
  if (inst) dgCastSkillInstance(inst);
}

function dgCastSkillInstance(inst) {
  if (!dg || dg.over) return;
  const pl = dg.player;

  if (inst.isAura) {
    playClick();
    if (pl.activeAuras.has(inst.id)) {
      pl.activeAuras.delete(inst.id);
      dgFloat(pl.x, pl.y - 46, `關閉 ${inst.skill.name}`, '#adb5bd', 12);
    } else {
      const curPct = getDgActiveAuras().reduce((s, a) => s + (a.reservePct || 20), 0);
      if (curPct + (inst.reservePct || 20) > 75) {
        dgFloat(pl.x, pl.y - 46, '魔力保留達上限', '#ff6b6b', 12);
        return;
      }
      pl.activeAuras.add(inst.id);
      dg.vfxGround.push({ name: 'holyring', x: pl.x, y: pl.y, r: 78, t: 0, dur: 0.42 });
      dgFloat(pl.x, pl.y - 46, `✦ ${inst.skill.name}`, '#ffd97d', 13);
    }
    recomputeDgReservedMp();
    return;
  }

  /* 引導開關（例如無盡迴旋：再撳即停，唔會卡死！） */
  if (inst.isChannel) {
    if (pl.channelInst && pl.channelInst.id === inst.id) {
      pl.channelInst = null;
      return;
    }
    if (pl.mp < inst.chanCost) {
      dgFloat(pl.x, pl.y - 42, '💧 魔力不足', '#74c0fc', 11.5);
      return;
    }
    pl.channelInst = inst;
    pl.channelTickT = 0.05;
    return;
  }

  const cdLeft = dg.cooldowns.get(inst.id) || 0;
  if (cdLeft > 0) return;
  if (pl.mp < inst.manaCost) {
    dgFloat(pl.x, pl.y - 42, '💧 魔力不足', '#74c0fc', 11.5);
    return;
  }

  if (inst.isGuard) {
    pl.mp -= inst.manaCost;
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
      dg.vfxGround.push({ name: 'holyring', x: pl.x, y: pl.y, r: 85, t: 0, dur: 0.45 });
      dgFloat(pl.x, pl.y - 48, `🛡️ 鋼鐵聖盾 +${sh}`, '#ffd97d', 14);
    } else if (inst.skill.key === 'healinglight') {
      const heal = Math.round(pl.maxHp * (inst.skill.healPct || 0.22) * eff);
      pl.hp = Math.min(pl.maxHp, pl.hp + heal);
      pl.poisonT = 0;
      dg.healZones.push({ x: pl.x, y: pl.y, r: 98, t: 0, dur, tickT: 0.4, healTick: Math.round(pl.maxHp * 0.06 * eff) });
      dg.vfxGround.push({ name: 'holyring', x: pl.x, y: pl.y, r: 98, t: 0, dur: 0.5 });
      dgFloat(pl.x, pl.y - 48, `✨ 晨光治癒 +${heal}`, '#69db7c', 14);
    } else if (inst.skill.key === 'warshout') {
      pl.warshoutT = dur;
      pl.warshoutMore = (inst.skill.dmgMore || 0.22) * eff;
      pl.warshoutMoveInc = (inst.skill.moveInc || 0.16) * eff;
      dg.vfxGround.push({ name: 'flamering', x: pl.x, y: pl.y, r: 120, t: 0, dur: 0.45 });
      dgFloat(pl.x, pl.y - 48, '📯 不屈戰吼！', '#ffa94d', 13.5);
      for (const a of getActiveRoomEnemies()) {
        if (Math.hypot(a.x - pl.x, a.y - pl.y) < 160) applyDgDamage(a, Math.round(inst.avgDmg * 0.9), '#ffa94d', false, true);
      }
    }
    return;
  }

  /* 主動攻擊技能（啟動真實 wind → rec 動作骨架＋即時出傷！） */
  if (pl.atkT > 0) return;
  const target = pickBestDungeonTarget();
  if (!target) {
    dgFloat(pl.x, pl.y - 42, '附近無敵人（向前推進！）', '#ced4da', 11.5);
    return;
  }

  pl.mp -= inst.manaCost;
  pl.atkT = clamp(inst.cd * 0.42, 0.18, 0.38);
  dg.cooldowns.set(inst.id, clamp(inst.cd * 0.85, 0.28, 3.2));
  pl.face = target.x >= pl.x ? 1 : -1;
  pl.aimAngle = Math.atan2(target.y - pl.y, target.x - pl.x);
  pl.casting = { inst, phase: 'wind', t: 0, dur: 0.10, target };
}

function fireDungeonSkillPayload(inst, target) {
  if (!dg) return;
  const pl = dg.player;
  const tgt = target && target.hp > 0 ? target : pickBestDungeonTarget();
  if (!tgt) return;

  let dmgMul = 1.44;
  if (pl.warshoutT > 0) dmgMul *= (1 + pl.warshoutMore);
  if (pl.moraleT > 0) dmgMul *= 1.2;
  if (dg.shrineBuff === 'fury') dmgMul *= 1.25;
  if (dg.cmdState.focusT > 0) dmgMul *= 1.18;
  if (tgt === dg.boss && dg.boss.vulnT > 0) dmgMul *= 1.35;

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
    applyDgDamage(tgt, Math.max(5, Math.round(raw)), inst.elemColor, isCrit, true);
  }

  if (inst.skill.tags.includes('AoE') || inst.skill.tags.includes('Chaining')) {
    const around = getActiveRoomEnemies().filter((e) => e !== tgt && Math.hypot(e.x - tgt.x, e.y - tgt.y) < 120);
    for (const st of around.slice(0, 3)) {
      applyDgDamage(st, Math.max(4, Math.round(inst.avgDmg * 0.65 * dmgMul)), inst.elemColor, false, true);
    }
  }

  /* 地面 AoE 特效入 vfxGround（嚴格畫喺角色腳底唔遮人！） */
  const fxTarget = inst.isChannel ? pl : tgt;
  dg.vfxGround.push({ name: inst.skill.vfx || 'slashwave', x: fxTarget.x, y: fxTarget.y, r: inst.isChannel ? 74 : 68, t: 0, dur: 0.34 });
  if (!inst.isChannel) {
    dg.beams.push({ x1: pl.x, y1: pl.y - 22, x2: tgt.x, y2: tgt.y - 20, color: inst.elemColor, t: 0, dur: 0.16 });
  }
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

function getActiveRoomEnemies() {
  if (!dg) return [];
  const list = [];
  for (const py of dg.pylons) if (py.hp > 0) list.push(py);
  for (const a of dg.adds) {
    if (a.hp <= 0) continue;
    // 只鎖定已解鎖房間內嘅怪物
    if (a.room === 1 || (a.room === 2 && dg.gatesOpen[0])) list.push(a);
  }
  if (dg.boss && dg.boss.hp > 0 && dg.bossEngaged) list.push(dg.boss);
  return list;
}

function pickBestDungeonTarget() {
  const list = getActiveRoomEnemies();
  if (list.length === 0) return null;
  // 若有虛空供能水晶，優先鎖定最近水晶
  const livePylon = dg.pylons.find((p) => p.hp > 0);
  if (livePylon) return livePylon;
  const pl = dg.player;
  list.sort((a, b) => Math.hypot(a.x - pl.x, a.y - pl.y) - Math.hypot(b.x - pl.x, b.y - pl.y));
  return list[0];
}

function applyDgDamage(tgt, dmg, color, isCrit = false, fromPlayer = false) {
  if (!tgt || tgt.hp <= 0 || !dg) return;
  if (tgt === dg.boss && dg.boss.invuln) {
    dgFloat(tgt.x + rnd(-12, 12), tgt.y - 46, '🛡️ 無敵（先打水晶！）', '#b197fc', 12);
    return;
  }
  if (tgt.shield > 0) {
    const s = Math.min(tgt.shield, dmg);
    tgt.shield -= s;
    tgt.hp -= (dmg - s);
    if (tgt.shield <= 0 && tgt === dg.boss) {
      dg.boss.stunT = Math.max(dg.boss.stunT, 1.8);
      showDgBanner('💥 破盾成功！Boss 暈眩！', 'success');
    }
  } else {
    tgt.hp -= dmg;
  }
  if (fromPlayer) dg.stats.playerDmg += dmg;
  tgt.hitFlash = 0.12;
  playHit(isCrit);
  dgFloat(tgt.x + rnd(-12, 12), tgt.y - 38, isCrit ? `💥${fmt(dmg)}` : `${fmt(dmg)}`, isCrit ? '#ffd43b' : color, isCrit ? 16 : 12.5);

  if (dg.pylons.includes(tgt) && tgt.hp <= 0) {
    dg.vfxGround.push({ name: 'explosion', x: tgt.x, y: tgt.y, r: 78, t: 0, dur: 0.4 });
    const left = dg.pylons.filter((p) => p.hp > 0).length;
    if (left === 0 && dg.boss) {
      dg.boss.invuln = false;
      dg.boss.vulnT = 4.5;
      showDgBanner('💎 虛空水晶全破！君主無敵解除並易傷！', 'success');
      dgCallout('cha', '水晶打爆晒！王無敵破咗，即刻集火！');
    }
  }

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
  if (dg.cmdState.defendT > 0) mult *= 0.82;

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
  dgFloat(pl.x, pl.y - 42, label ? `${label} -${dmg}` : `-${dmg}`, '#ff5c77', 13.5);
  if (pl.hp <= 0) finishDungeon(false);
}

function dgFloat(x, y, txt, color, size = 12.5) {
  if (!dg) return;
  dg.floats.push({ x, y, txt, color, size, t: 0, dur: 0.82 });
}

/* 多房間石牆＋能量閘門＋實體掩體石柱碰撞約束 */
function constrainToDungeonRooms(ent, entR = 16) {
  if (!dg) return;
  /* 找出目前所有已開放區域（房間＋已開閘門走廊） */
  const rects = [ROOM_RECTS[0]];
  if (dg.gatesOpen[0]) {
    rects.push(CORRIDORS[0], ROOM_RECTS[1]);
  }
  if (dg.gatesOpen[1]) {
    rects.push(CORRIDORS[1], ROOM_RECTS[2]);
  }

  let inside = false;
  for (const r of rects) {
    if (ent.x >= r.x1 + entR && ent.x <= r.x2 - entR && ent.y >= r.y1 + entR && ent.y <= r.y2 - entR) {
      inside = true;
      break;
    }
  }
  if (!inside) {
    /* 投影回最近一個開放房間／走廊內部 */
    let bestX = ent.x;
    let bestY = ent.y;
    let bestD = Infinity;
    for (const r of rects) {
      const cx = clamp(ent.x, r.x1 + entR, r.x2 - entR);
      const cy = clamp(ent.y, r.y1 + entR, r.y2 - entR);
      const d = (ent.x - cx) ** 2 + (ent.y - cy) ** 2;
      if (d < bestD) { bestD = d; bestX = cx; bestY = cy; }
    }
    ent.x = bestX;
    ent.y = bestY;
  }

  /* 室 3 實體石柱掩體碰撞 */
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

function isInPillarShadow(px, py, bossX, bossY) {
  if (!dg) return false;
  for (const p of dg.pillars) {
    if (!p.alive) continue;
    const bToP = Math.hypot(p.x - bossX, p.y - bossY);
    const bToE = Math.hypot(px - bossX, py - bossY);
    if (bToE <= bToP + 4) continue;
    const angP = Math.atan2(p.y - bossY, p.x - bossX);
    const angE = Math.atan2(py - bossY, px - bossX);
    let diff = Math.abs(angE - angP);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff <= Math.atan2(p.r + 16, Math.max(25, bToP))) return true;
  }
  return false;
}

/* ================= 主更新循環 ================= */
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
  const cmd = dg.cmdState;

  /* 指揮技能冷卻倒數 */
  for (const k of ['focusT', 'focusCd', 'defendT', 'defendCd', 'spreadT', 'spreadCd']) {
    if (cmd[k] > 0) cmd[k] = Math.max(0, cmd[k] - dt);
  }

  /* 光環與自然回血魔 */
  let auraSpd = dg.shrineBuff === 'fury' ? 1.15 : 1.0;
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

  /* 處理玩家 casting 前搖 → 命中 → 後搖（驅動武器與身體同步揮劍／拉弓／舉杖！） */
  if (pl.casting) {
    pl.casting.t += dt;
    if (pl.casting.phase === 'wind' && pl.casting.t >= pl.casting.dur) {
      fireDungeonSkillPayload(pl.casting.inst, pl.casting.target);
      pl.casting = { inst: pl.casting.inst, phase: 'rec', t: 0, dur: 0.16 };
    } else if (pl.casting.phase === 'rec' && pl.casting.t >= pl.casting.dur) {
      pl.casting = null;
    }
  }

  /* 引導技能（例如無盡迴旋：人物同武器一齊轉並持續掃斬周圍敵人！） */
  if (pl.channelInst) {
    pl.channelTickT -= dt * auraSpd;
    if (pl.channelTickT <= 0) {
      if (pl.mp < pl.channelInst.chanCost) {
        pl.channelInst = null;
      } else {
        pl.mp -= pl.channelInst.chanCost;
        pl.channelTickT = 0.42;
        const near = getActiveRoomEnemies().filter((e) => Math.hypot(e.x - pl.x, e.y - pl.y) <= 135);
        if (near.length > 0) {
          fireDungeonSkillPayload(pl.channelInst, near[0]);
        } else {
          dg.vfxGround.push({ name: pl.channelInst.skill.vfx || 'whirlwind-ring', x: pl.x, y: pl.y, r: 72, t: 0, dur: 0.34 });
        }
      }
    }
  }

  /* 玩家移動：搖桿／WASD／點擊地面／智能輔助 */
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
    if (Math.hypot(dx, dy) > 8) { mx = dx; my = dy; }
    else dg.moveTarget = null;
  }

  if (dg.auto && dg.manualOverrideT <= 0 && !(dg.mode === 'ruins' && dg.curRoom === 2 && !dg.ruinsSolved)) {
    const steer = computeSmartPartySteer(pl, true);
    mx = steer.mx;
    my = steer.my;
    if (boss && dg.bossEngaged && boss.castT > 0 && boss.castT < 1.35) triggerDungeonInterrupt();
    autoCastPlayerDungeonSkills();
  }

  const mLen = Math.hypot(mx, my);
  if (mLen > 0.12) {
    let spd = 192;
    if (pl.dodgeT > 0) spd = 300;
    if (pl.warshoutT > 0) spd *= (1 + pl.warshoutMoveInc);
    if (cmd.spreadT > 0) spd *= 1.35;
    pl.x += (mx / mLen) * spd * dt;
    pl.y += (my / mLen) * spd * dt;
    if (Math.abs(mx) > 0.15) pl.face = mx >= 0 ? 1 : -1;
    constrainToDungeonRooms(pl, 16);
    pl.moving = true;
  } else {
    pl.moving = false;
  }
  if (dg.moveTarget) dg.moveTarget.t = Math.max(0, dg.moveTarget.t - dt);

  /* 相機流暢追蹤玩家位置 */
  dg.camX += (pl.x - dg.camX) * Math.min(1, dt * 7);
  dg.camY += (pl.y - dg.camY) * Math.min(1, dt * 7);

  /* 房間進度切換、開閘、寶箱、聖壇、共鳴符文陣邏輯！ */
  stepRoomProgression(dt);

  /* 地刺／雷電陷阱更新 */
  for (const tr of dg.traps) {
    if (tr.hitCd > 0) tr.hitCd -= dt;
    const cyc = (dg.t + tr.phase) % tr.period;
    const active = cyc >= tr.period - 0.85;
    if (active && tr.hitCd <= 0 && Math.hypot(pl.x - tr.x, pl.y - tr.y) <= tr.r) {
      tr.hitCd = 1.0;
      damageDungeonPlayer(pl.maxHp * 0.14 * dg.diff.dmgMul, '⚠️ 踩中地刺陷阱');
    }
  }

  /* 劇毒 DoT */
  if (pl.poisonT > 0) {
    pl.poisonT -= dt;
    pl.hp -= 14 * dg.diff.dmgMul * dt;
    if (pl.hp <= 0) { finishDungeon(false); return; }
  }

  /* 流沙漩渦 */
  if (dg.vortex) {
    dg.vortex.t += dt;
    if (dg.vortex.t >= dg.vortex.dur) dg.vortex = null;
    else {
      const dx = dg.vortex.x - pl.x;
      const dy = dg.vortex.y - pl.y;
      const d = Math.hypot(dx, dy);
      if (d > 16 && d < dg.vortex.r && pl.dodgeT <= 0) {
        pl.x += (dx / d) * 86 * dt;
        pl.y += (dy / d) * 86 * dt;
        constrainToDungeonRooms(pl, 16);
      }
      if (d < 34 && pl.dodgeT <= 0 && Math.random() < dt * 2.5) {
        damageDungeonPlayer(18 * dg.diff.dmgMul, '流沙絞殺');
      }
    }
  }

  /* 地面治癒陣（補全隊！） */
  for (let i = dg.healZones.length - 1; i >= 0; i--) {
    const hz = dg.healZones[i];
    hz.t += dt;
    hz.tickT -= dt;
    if (hz.tickT <= 0) {
      hz.tickT = 0.85;
      for (const u of [pl, ...dg.mates]) {
        if (u.hp > 0 && Math.hypot(u.x - hz.x, u.y - hz.y) <= hz.r) {
          u.hp = Math.min(u.maxHp, u.hp + hz.healTick);
          dgFloat(u.x, u.y - 34, `+${hz.healTick}`, '#69db7c', 11.5);
        }
      }
    }
    if (hz.t >= hz.dur) dg.healZones.splice(i, 1);
  }

  stepDungeonMates(dt);
  if (boss && boss.hp > 0 && dg.bossEngaged) stepDungeonBoss(dt);
  stepDungeonHazards(dt);
  stepDungeonAdds(dt);

  dg.vfxGround = dg.vfxGround.filter((f) => { f.t += dt; return f.t < f.dur; });
  dg.vfxAir = dg.vfxAir.filter((f) => { f.t += dt; return f.t < f.dur; });
  dg.beams = dg.beams.filter((b) => { b.t += dt; return b.t < b.dur; });
  dg.floats = dg.floats.filter((f) => { f.t += dt; f.y -= 24 * dt; return f.t < f.dur; });
}

function stepRoomProgression(dt) {
  const pl = dg.player;

  /* 判斷玩家身處邊個房間 */
  const newRoom = pl.y < 520 ? 3 : pl.y < 1040 ? 2 : 1;
  if (newRoom !== dg.curRoom) {
    dg.curRoom = newRoom;
    updateRoomPillsUI();
    if (newRoom === 2) {
      dg.phaseLabel = dg.mode === 'ruins' ? '室2 · 太陽符文陣' : '室2 · 精英守門室';
      if (dg.mode === 'ruins' && !dg.ruinsSolved) {
        /* 隊友就位報線索氣泡！ */
        dg.mates[0].bubble = `① ${dg.answer[0].sym}${dg.answer[0].name}`;
        dg.mates[1].bubble = `② ${dg.answer[1].sym}${dg.answer[1].name}`;
        dg.mates[2].bubble = `③ ${dg.answer[2].sym}${dg.answer[2].name}`;
        showDgBanner('🧩 睇隊友頭頂氣泡，親自依序踩上 3 枚發光符文台！', 'info');
        dgCallout('tang', `符文次序：①${dg.answer[0].sym}${dg.answer[0].name} → ②${dg.answer[1].sym}${dg.answer[1].name} → ③${dg.answer[2].sym}${dg.answer[2].name}！`);
      }
    } else if (newRoom === 3 && !dg.bossEngaged) {
      dg.bossEngaged = true;
      dg.phaseLabel = '室3 · 終極首領戰';
      dg.eventTimer = 4.2;
      showDgBanner(`👑 進入首領聖殿！${dg.boss.name} 甦醒！`, 'danger');
      dgCallout('tang', `王開波喇！睇實血條下面嘅機制倒數提示，隨時準備打斷同走位！`);
    }
  }

  /* 室 1 清完 → 震碎能量閘門 1！ */
  if (!dg.roomCleared[0] && dg.adds.filter((a) => a.room === 1 && a.hp > 0).length === 0) {
    dg.roomCleared[0] = true;
    dg.gatesOpen[0] = true;
    dg.shakeT = 0.25;
    dg.shakeAmp = 5;
    dg.vfxGround.push({ name: 'starburst', x: 380, y: 1060, r: 95, t: 0, dur: 0.5 });
    playLevelUp();
    updateRoomPillsUI();
    showDgBanner('🔓 室 1 肅清！能量閘門已打開，向北推進至第 2 室！', 'success');
    dgCallout('kui', '閘門開咗喇！跟住金色箭嘴行入第 2 室！');
  }

  /* 室 2 共鳴遺跡踩符文邏輯 */
  if (dg.mode === 'ruins' && dg.curRoom === 2 && !dg.ruinsSolved) {
    for (const r of dg.runes) {
      if (r.coolT > 0) r.coolT -= dt;
      if (r.litOrder > 0 || r.coolT > 0) continue;
      if (Math.hypot(pl.x - r.x, pl.y - r.y) <= r.r + 14) {
        const nextIdx = dg.picked.length;
        if (dg.answer[nextIdx] && dg.answer[nextIdx].id === r.id) {
          playLevelUp();
          r.litOrder = nextIdx + 1;
          dg.picked.push(r);
          dg.vfxGround.push({ name: 'holyring', x: r.x, y: r.y, r: 58, t: 0, dur: 0.45 });
          dgFloat(r.x, r.y - 36, `✨ 共鳴 #${r.litOrder}！`, '#ffd97d', 14);
          if (dg.picked.length >= 3) {
            dg.ruinsSolved = true;
            for (const m of dg.mates) m.bubble = '';
          }
        } else {
          playHit(false);
          r.coolT = 1.6;
          dg.picked = [];
          for (const x of dg.runes) x.litOrder = 0;
          const ang = Math.atan2(pl.y - r.y, pl.x - r.x);
          pl.x += Math.cos(ang) * 44;
          pl.y += Math.sin(ang) * 44;
          constrainToDungeonRooms(pl, 16);
          dg.moveTarget = null;
          dg.vfxGround.push({ name: 'explosion', x: r.x, y: r.y, r: 62, t: 0, dur: 0.32 });
          showDgBanner('❌ 踩錯次序！封印重置，再睇隊友氣泡！', 'danger');
        }
      }
    }
  }

  /* 室 2 清完（或符文解開）→ 生成秘寶箱＋二選一強化聖壇＋打開王座閘門 2！ */
  const room2Done = dg.mode === 'ruins'
    ? dg.ruinsSolved
    : (dg.gatesOpen[0] && dg.adds.filter((a) => a.room === 2 && a.hp > 0).length === 0);
  if (!dg.roomCleared[1] && room2Done) {
    dg.roomCleared[1] = true;
    dg.gatesOpen[1] = true;
    spawnRoom2Rewards(dg);
    dg.vfxGround.push({ name: 'starburst', x: 380, y: 540, r: 100, t: 0, dur: 0.55 });
    playLevelUp();
    updateRoomPillsUI();
    showDgBanner('🎁 室 2 突破！開秘寶箱＋二選一踩聖壇攞 Buff，再北上挑戰首領！', 'success');
    dgCallout('bao', '場中出現咗秘寶箱同兩座強化聖壇！行過去踩一座聖壇攞 Buff 再衝王房！');
  }

  /* 互動：開秘寶箱 */
  for (const ch of dg.chests) {
    if (ch.opened) continue;
    if (Math.hypot(pl.x - ch.x, pl.y - ch.y) <= ch.r + 24) {
      ch.opened = true;
      dg.stats.chestsOpened++;
      const g = Math.round(240 * dg.diff.rewardMul);
      const sh = Math.max(2, Math.round(2 * dg.diff.rewardMul));
      S.gold += g;
      S.legShard += sh;
      playLegendaryDrop();
      dg.vfxGround.push({ name: 'starburst', x: ch.x, y: ch.y, r: 82, t: 0, dur: 0.45 });
      dgFloat(ch.x, ch.y - 36, `🎁 秘寶箱！金幣+${g} 碎片+${sh}`, '#ffd97d', 14);
    }
  }

  /* 互動：二選一強化聖壇 */
  for (const sh of dg.shrines) {
    if (sh.claimed || dg.shrineBuff) continue;
    if (Math.hypot(pl.x - sh.x, pl.y - sh.y) <= sh.r + 20) {
      sh.claimed = true;
      dg.shrineBuff = sh.id;
      playLevelUp();
      dg.vfxGround.push({ name: 'holyring', x: sh.x, y: sh.y, r: 95, t: 0, dur: 0.55 });
      if (sh.id === 'fury') {
        showDgBanner('⚔️ 獲得【狂暴聖壇】：全隊傷害 +25%、攻速 +15%！', 'success');
      } else {
        pl.hp = pl.maxHp;
        pl.shield = Math.max(pl.shield, Math.round(pl.maxHp * 0.35));
        pl.shieldT = 45;
        for (const m of dg.mates) m.hp = m.maxHp;
        showDgBanner('🛡️ 獲得【聖佑聖壇】：全隊回滿血並獲 35% 永恆聖盾！', 'success');
      }
    }
  }
}

function autoCastPlayerDungeonSkills() {
  if (!dg || !world.compiled) return;
  const pl = dg.player;
  const hpRatio = pl.hp / Math.max(1, pl.maxHp);
  const tgt = pickBestDungeonTarget();
  for (const inst of world.compiled.instances) {
    if (inst.isAura) continue;
    const cd = dg.cooldowns.get(inst.id) || 0;
    if (cd > 0) continue;
    if (inst.isGuard) {
      if (inst.skill.key === 'healinglight' && hpRatio < 0.78) { dgCastSkillInstance(inst); return; }
      if (inst.skill.key === 'ironbarrier' && tgt && (hpRatio < 0.85 || dg.wipeCharge || dg.soakRings.length)) { dgCastSkillInstance(inst); return; }
      if (inst.skill.key === 'warshout' && tgt && Math.hypot(tgt.x - pl.x, tgt.y - pl.y) < 180) { dgCastSkillInstance(inst); return; }
    } else if (inst.isChannel) {
      if (tgt && Math.hypot(tgt.x - pl.x, tgt.y - pl.y) < 140) {
        if (!pl.channelInst && pl.mp >= inst.chanCost * 2) { dgCastSkillInstance(inst); return; }
      } else if (pl.channelInst && pl.channelInst.id === inst.id) {
        pl.channelInst = null;
      }
    } else if (tgt && pl.atkT <= 0 && pl.mp >= inst.manaCost) {
      dgCastSkillInstance(inst);
      return;
    }
  }
}

function computeSmartPartySteer(unit, isPlayer = false) {
  const pl = dg.player;

  /* 1) P3 滅世衝擊波 → 衝去最近石柱陰影身後！ */
  if (dg.wipeCharge && dg.pillars.length > 0 && dg.boss) {
    let bestP = null;
    let bestD = Infinity;
    for (const p of dg.pillars) {
      if (!p.alive) continue;
      const ang = Math.atan2(p.y - dg.boss.y, p.x - dg.boss.x);
      const sx = p.x + Math.cos(ang) * (p.r + 24);
      const sy = p.y + Math.sin(ang) * (p.r + 24);
      const d = Math.hypot(unit.x - sx, unit.y - sy);
      if (d < bestD) { bestD = d; bestP = { x: sx, y: sy }; }
    }
    if (bestP && Math.hypot(bestP.x - unit.x, bestP.y - unit.y) > 8) {
      return { mx: bestP.x - unit.x, my: bestP.y - unit.y };
    }
    return { mx: 0, my: 0 };
  }

  /* 2) 金色分擔隕石圈 */
  if (dg.soakRings.length > 0) {
    const sr = dg.soakRings[0];
    if (Math.hypot(sr.x - unit.x, sr.y - unit.y) > sr.r * 0.45) return { mx: sr.x - unit.x, my: sr.y - unit.y };
    return { mx: 0, my: 0 };
  }

  /* 3) 旋轉太陽死光切線躲避 */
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

  /* 4) 閃避紅圈與直線雷道 */
  const danger = dg.dangerCircles.find((c) => Math.hypot(unit.x - c.x, unit.y - c.y) < c.r + 18);
  if (danger) return { mx: unit.x - danger.x || 1, my: unit.y - danger.y || 1 };
  for (const ln of dg.lines) {
    const perp = pointToLineDist(unit.x, unit.y, ln.x1, ln.y1, ln.x2, ln.y2);
    if (perp.dist < ln.halfW + 16) return { mx: unit.x - perp.cx || 1, my: unit.y - perp.cy || 1 };
  }

  /* 5) 共鳴遺跡室 2 解謎期間：隊友站位到三個方尖碑旁報線索 */
  if (!isPlayer && dg.mode === 'ruins' && dg.curRoom === 2 && !dg.ruinsSolved) {
    const spots = [{ x: 145, y: 805 }, { x: 380, y: 650 }, { x: 615, y: 805 }];
    const idx = dg.mates.indexOf(unit);
    const sp = spots[idx] || spots[0];
    const d = Math.hypot(sp.x - unit.x, sp.y - unit.y);
    return d > 12 ? { mx: sp.x - unit.x, my: sp.y - unit.y } : { mx: 0, my: 0 };
  }

  /* 6) 自動探索推進：無敵人時自動開寶箱 → 踩聖壇 → 北上過閘門！ */
  const tgt = pickBestDungeonTarget();
  if (!tgt) {
    if (isPlayer) {
      const ch = dg.chests.find((c) => !c.opened);
      if (ch) return { mx: ch.x - unit.x, my: ch.y - unit.y };
      if (!dg.shrineBuff && dg.shrines.length > 0) return { mx: dg.shrines[0].x - unit.x, my: dg.shrines[0].y - unit.y };
      if (dg.gatesOpen[1] && unit.y > 420) return { mx: 380 - unit.x, my: 360 - unit.y };
      if (dg.gatesOpen[0] && unit.y > 880) return { mx: 380 - unit.x, my: 820 - unit.y };
      return { mx: 0, my: 0 };
    }
    // 隊友跟隨玩家身邊陣型
    const idx = dg.mates.indexOf(unit);
    const offs = [[-36, -34], [-58, 36], [58, 36], [36, -30]][idx] || [0, 30];
    const gx = pl.x + offs[0];
    const gy = pl.y + offs[1];
    return Math.hypot(gx - unit.x, gy - unit.y) > 18 ? { mx: gx - unit.x, my: gy - unit.y } : { mx: 0, my: 0 };
  }

  /* 7) 戰鬥站位（受「💨 散開」指揮影響會主動拉開！） */
  const spreadMul = dg.cmdState.spreadT > 0 ? 1.55 : 1.0;
  let gx = tgt.x;
  let gy = tgt.y + 80;
  if (unit.role === '坦克') {
    gx = tgt.x - 10;
    gy = tgt.y + 44;
  } else if (unit.role === '補師') {
    gx = pl.x - 62 * spreadMul;
    gy = pl.y + 46 * spreadMul;
  } else {
    const preferDist = (isPlayer ? 84 : (unit.spr === 'swordswoman' ? 54 : 124)) * spreadMul;
    const ang = isPlayer ? Math.PI * 0.52 : (unit.id === 'cha' ? 0.65 : 2.35);
    gx = tgt.x + Math.cos(ang) * preferDist;
    gy = tgt.y + Math.sin(ang) * preferDist;
  }
  const dx = gx - unit.x;
  const dy = gy - unit.y;
  return Math.hypot(dx, dy) > 16 ? { mx: dx, my: dy } : { mx: 0, my: 0 };
}

function stepDungeonMates(dt) {
  const pl = dg.player;
  const dmgBoost = (dg.shrineBuff === 'fury' ? 1.25 : 1) * (dg.cmdState.focusT > 0 ? 1.18 : 1);
  for (const m of dg.mates) {
    if (m.hp <= 0) continue;
    if (m.castAnim > 0) m.castAnim = Math.max(0, m.castAnim - dt);

    const steer = computeSmartPartySteer(m, false);
    const len = Math.hypot(steer.mx, steer.my);
    if (len > 0.1) {
      const sp = (dg.cmdState.spreadT > 0 ? 215 : 165) * dt;
      m.x += (steer.mx / len) * sp;
      m.y += (steer.my / len) * sp;
      if (Math.abs(steer.mx) > 0.2) m.face = steer.mx >= 0 ? 1 : -1;
      constrainToDungeonRooms(m, 14);
      m.moving = true;
    } else {
      m.moving = false;
    }

    m.atkCd -= dt;
    if (m.atkCd <= 0) {
      const tgt = pickBestDungeonTarget();
      if (m.role === '補師') {
        m.atkCd = 1.35;
        m.castAnim = 0.28;
        if (pl.poisonT > 0) {
          pl.poisonT = 0;
          dg.vfxGround.push({ name: 'holyring', x: pl.x, y: pl.y, r: 58, t: 0, dur: 0.35 });
          dgFloat(pl.x, pl.y - 38, '✨ 驅散劇毒', '#8fe3b0', 12);
        }
        const party = [pl, ...dg.mates].filter((u) => u.hp > 0).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
        const low = party[0];
        if (low && low.hp < low.maxHp * 0.90) {
          const heal = Math.round(low.maxHp * 0.16);
          low.hp = Math.min(low.maxHp, low.hp + heal);
          dg.beams.push({ x1: m.x, y1: m.y - 20, x2: low.x, y2: low.y - 16, color: '#69db7c', t: 0, dur: 0.2 });
          dgFloat(low.x, low.y - 34, `+${heal}`, '#69db7c', 12.5);
        } else if (tgt && Math.hypot(tgt.x - m.x, tgt.y - m.y) < 320) {
          applyDgDamage(tgt, Math.round(irnd(24, 36) * dmgBoost), '#8fe3b0', false, false);
        }
      } else if (tgt && Math.hypot(tgt.x - m.x, tgt.y - m.y) < (m.role === '坦克' ? 120 : 320)) {
        m.atkCd = m.role === '坦克' ? 1.05 : 0.9;
        m.castAnim = 0.24;
        m.face = tgt.x >= m.x ? 1 : -1;
        m.aimAngle = Math.atan2(tgt.y - m.y, tgt.x - m.x);
        const raw = m.role === '坦克' ? irnd(28, 42) : irnd(48, 74);
        applyDgDamage(tgt, Math.round(raw * dmgBoost), m.role === '坦克' ? '#74c0fc' : '#ffd43b', Math.random() < 0.25, false);
        if (m.role !== '坦克') {
          dg.beams.push({ x1: m.x, y1: m.y - 20, x2: tgt.x, y2: tgt.y - 22, color: m.spr === 'mage' ? '#63b3ff' : '#ffd166', t: 0, dur: 0.15 });
        }
      } else {
        m.atkCd = 0.35;
      }
    }
  }
}

function stepDungeonBoss(dt) {
  const boss = dg.boss;
  const pl = dg.player;
  const { diff } = dg;

  if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);
  if (boss.vulnT > 0) boss.vulnT = Math.max(0, boss.vulnT - dt);
  if (boss.atkAnim > 0) boss.atkAnim = Math.max(0, boss.atkAnim - dt);

  const hpPct = boss.hp / Math.max(1, boss.maxHp);
  if (dg.mode === 'trinity') {
    if (!boss.phaseTriggered2 && hpPct <= 0.65) {
      boss.phaseTriggered2 = true;
      dg.phase = 2;
      dg.phaseLabel = 'P2 · 虛空水晶';
      boss.invuln = true;
      const pHp = Math.round(780 * diff.hpMul);
      dg.pylons = [
        { name: '左虛空水晶', x: 155, y: 285, r: 24, hp: pHp, maxHp: pHp, hitFlash: 0 },
        { name: '右虛空水晶', x: 605, y: 285, r: 24, hp: pHp, maxHp: pHp, hitFlash: 0 },
      ];
      showDgBanner('💎 P2 虛空水晶降臨！擊破兩側水晶解除君主無敵！', 'danger');
      dgCallout('kui', '王開無敵盾！快撳【🎯 集火】同我一齊打爆左右兩座紫水晶！');
    } else if (!boss.phaseTriggered3 && hpPct <= 0.30) {
      boss.phaseTriggered3 = true;
      dg.phase = 3;
      dg.phaseLabel = 'P3 · 滅世深淵';
      boss.x = DW * 0.5;
      boss.y = 285;
      dg.wipeCharge = { t: 0, dur: 4.3 };
      showDgBanner('☢️ P3 滅世深淵衝擊波蓄力！衝入石柱身後綠色安全區！', 'danger');
      dgCallout('tang', '大絕蓄力中！！全部人即刻企去四條石柱背後嘅綠色陰影區！！');
    }
  }

  if (boss.stunT > 0) { boss.stunT -= dt; return; }
  if (dg.wipeCharge) return;

  /* Boss 跟隨坦克位置於王座內緩慢移動 */
  const tank = dg.mates[0];
  if (tank && tank.hp > 0 && !dg.solarBeam) {
    const gx = clamp(tank.x, 180, DW - 180);
    const gy = clamp(tank.y - 52, 145, 340);
    const dx = gx - boss.x;
    const dy = gy - boss.y;
    const d = Math.hypot(dx, dy);
    if (d > 14) {
      boss.x += (dx / d) * 52 * dt;
      boss.y += (dy / d) * 52 * dt;
      boss.face = dx >= 0 ? 1 : -1;
    }
  }

  if (boss.castT > 0) {
    boss.castT -= dt;
    if (boss.castT <= 0) {
      showDgBanner(`💥 ${boss.castName || '深淵爆裂'} 引爆！`, 'danger');
      for (let i = 0; i < 3; i++) {
        dg.dangerCircles.push({
          x: clamp(pl.x + rnd(-85, 85), 110, DW - 110),
          y: clamp(pl.y + rnd(-65, 65), 120, 440),
          r: 52, t: 0, dur: 0.9, dmg: Math.round(pl.maxHp * 0.24 * diff.dmgMul),
        });
      }
    }
  }

  if (boss.shield > 0) {
    boss.shieldT -= dt;
    if (boss.shieldT <= 0 && boss.shield > 0) {
      boss.shield = 0;
      showDgBanner('💥 破盾失敗！全隊受震盪衝擊！', 'danger');
      damageDungeonPlayer(pl.maxHp * 0.26 * diff.dmgMul, '破盾失敗');
    }
  }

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

  dg.eventTimer -= dt;
  if (dg.eventTimer <= 0) {
    dg.eventTimer = dg.mode === 'spire' ? 6.0 : 6.8;
    triggerModeBossMechanism();
    dg.nextMechLabel = previewNextBossMechName(dg.mode, dg.eventStep);
  }
}

function triggerModeBossMechanism() {
  const { boss, player: pl, diff } = dg;
  const step = dg.eventStep++;

  if (dg.mode === 'trinity') {
    const m = step % 5;
    if (m === 0) {
      const ang = Math.atan2(pl.y - boss.y, pl.x - boss.x);
      dg.cones.push({ x: boss.x, y: boss.y, ang, halfAng: 0.52, r: 215, t: 0, dur: 1.35, dmg: Math.round(pl.maxHp * 0.26 * diff.dmgMul) });
      showDgBanner('⚔️ 暗影扇形斬！側翻繞背閃避！', 'danger');
    } else if (m === 1) {
      boss.castName = '深淵爆裂';
      boss.castT = boss.castDur;
      showDgBanner('⚡ Boss 讀條「深淵爆裂」—— 快撳【⚡ 打斷】賺 +35% 易傷！', 'danger');
    } else if (m === 2) {
      dg.soakRings.push({
        x: clamp(pl.x + rnd(-45, 45), 140, DW - 140),
        y: clamp(pl.y + rnd(-35, 35), 160, 420),
        r: 58, t: 0, dur: 2.6, dmg: Math.round(pl.maxHp * 0.52 * diff.dmgMul),
      });
      showDgBanner('🟡 金色分擔隕石！企入圈內同隊友分傷賺 +20% 增傷！', 'info');
    } else if (m === 3) {
      pl.poisonT = 3.5;
      for (let i = 0; i < 2; i++) {
        const hp = Math.round(340 * diff.hpMul);
        dg.adds.push({ room: 3, name: '虛空小鬼', spr: 'voidimp', r: 20, x: boss.x + (i === 0 ? -85 : 85), y: boss.y + 48, hp, maxHp: hp, speed: 82, dmg: Math.round(22 * diff.dmgMul), atkCd: 1.2, hitFlash: 0 });
      }
      showDgBanner('👾 虛空小鬼＋劇毒來襲！', 'info');
    } else if (!boss.invuln) {
      boss.shield = boss.maxShield;
      boss.shieldT = 7.5;
      showDgBanner('🛡️ 深淵護盾展開！7.5 秒內集火擊破！', 'danger');
    }
  } else if (dg.mode === 'ruins') {
    const m = step % 4;
    if (m === 0) {
      const startAng = Math.atan2(pl.y - boss.y, pl.x - boss.x) - 0.9;
      dg.solarBeam = { x: boss.x, y: boss.y, ang: startAng, dir: Math.random() < 0.5 ? 1 : -1, speed: 1.05, len: 520, t: 0, dur: 4.0, hitCd: 0 };
      showDgBanner('☀️ 360° 旋轉太陽死光！圍住巨像走位閃開！', 'danger');
    } else if (m === 1) {
      dg.vortex = { x: DW * 0.5, y: 310, r: 190, t: 0, dur: 3.8 };
      showDgBanner('🌪️ 沙漠流沙漩渦！翻滾掙脫中心！', 'danger');
    } else if (m === 2) {
      boss.castName = '太陽審判';
      boss.castT = boss.castDur;
      showDgBanner('⚡ 巨像讀條「太陽審判」—— 快撳【⚡ 打斷】！', 'danger');
    } else {
      const ang = Math.atan2(pl.y - boss.y, pl.x - boss.x);
      dg.lines.push({ x1: boss.x, y1: boss.y, x2: boss.x + Math.cos(ang) * 440, y2: boss.y + Math.sin(ang) * 440, halfW: 30, t: 0, dur: 1.2, dmg: Math.round(pl.maxHp * 0.26 * diff.dmgMul) });
      showDgBanner('🌋 大地裂縫衝擊！橫向走開紅道！', 'danger');
    }
  } else {
    const m = step % 4;
    if (m === 0) {
      const ang = Math.atan2(pl.y - boss.y, pl.x - boss.x);
      dg.lines.push({ x1: boss.x, y1: boss.y, x2: boss.x + Math.cos(ang) * 450, y2: boss.y + Math.sin(ang) * 450, halfW: 32, t: 0, dur: 1.15, dmg: Math.round(pl.maxHp * 0.28 * diff.dmgMul) });
      showDgBanner('⚡ 古龍雷霆吐息！立即側翻！', 'danger');
    } else if (m === 1) {
      for (let i = 0; i < 4; i++) {
        dg.dangerCircles.push({
          x: 180 + (i % 2) * 400 + rnd(-45, 45),
          y: 180 + Math.floor(i / 2) * 185 + rnd(-30, 30),
          r: 52, t: 0, dur: 1.25, dmg: Math.round(pl.maxHp * 0.24 * diff.dmgMul),
        });
      }
      showDgBanner('🌩️ 天穹落雷矩陣！留意腳下空隙！', 'danger');
    } else if (m === 2) {
      boss.castName = '蒼穹滅雷';
      boss.castT = boss.castDur;
      showDgBanner('⚡ 古龍蓄力「蒼穹滅雷」—— 快撳【⚡ 打斷】！', 'danger');
    } else {
      boss.shield = boss.maxShield;
      boss.shieldT = 7.0;
      showDgBanner('🛡️ 風暴古龍張開雷盾！7 秒內集火擊破！', 'danger');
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

  if (dg.wipeCharge && boss) {
    dg.wipeCharge.t += dt;
    if (dg.wipeCharge.t >= dg.wipeCharge.dur) {
      dg.wipeCharge = null;
      dg.shakeT = 0.45;
      dg.shakeAmp = 9;
      dg.vfxGround.push({ name: 'voidorb', x: boss.x, y: boss.y, r: 360, t: 0, dur: 0.55 });
      if (isInPillarShadow(pl.x, pl.y, boss.x, boss.y)) {
        dg.stats.pillarSaves++;
        dg.boss.vulnT = 6.0;
        showDgBanner('🛡️ 完美石柱掩體擋波！君主陷入虛弱 6 秒！', 'success');
        dgFloat(pl.x, pl.y - 46, '🛡️ 掩體零傷擋波！', '#63e6be', 14);
      } else {
        damageDungeonPlayer(pl.maxHp * 0.52 * dg.diff.dmgMul, '💥 遭滅世波命中！');
      }
    }
  }

  for (let i = dg.dangerCircles.length - 1; i >= 0; i--) {
    const c = dg.dangerCircles[i];
    c.t += dt;
    if (c.t >= c.dur) {
      if (Math.hypot(pl.x - c.x, pl.y - c.y) <= c.r) damageDungeonPlayer(c.dmg, '💥 中紅圈');
      dg.vfxGround.push({ name: 'explosion', x: c.x, y: c.y, r: c.r, t: 0, dur: 0.3 });
      dg.dangerCircles.splice(i, 1);
    }
  }

  for (let i = dg.soakRings.length - 1; i >= 0; i--) {
    const s = dg.soakRings[i];
    s.t += dt;
    if (s.t >= s.dur) {
      const inside = [pl, ...dg.mates].filter((u) => u.hp > 0 && Math.hypot(u.x - s.x, u.y - s.y) <= s.r + 10);
      const count = Math.max(1, inside.length);
      dg.vfxGround.push({ name: 'starburst', x: s.x, y: s.y, r: s.r * 1.1, t: 0, dur: 0.4 });
      if (inside.includes(pl)) {
        dg.stats.soaks++;
        if (count >= 3) {
          pl.moraleT = 8.0;
          damageDungeonPlayer(Math.round((s.dmg / count) * 0.45), `🟡 ${count}人分擔`);
          showDgBanner(`✨ ${count} 人合力分擔！全隊士氣 +20%！`, 'success');
        } else {
          damageDungeonPlayer(Math.round(s.dmg / count), '🟡 分擔不足');
        }
      }
      dg.soakRings.splice(i, 1);
    }
  }

  for (let i = dg.cones.length - 1; i >= 0; i--) {
    const cn = dg.cones[i];
    cn.t += dt;
    if (cn.t >= cn.dur) {
      const dist = Math.hypot(pl.x - cn.x, pl.y - cn.y);
      let angDiff = Math.abs(Math.atan2(pl.y - cn.y, pl.x - cn.x) - cn.ang);
      if (angDiff > Math.PI) angDiff = Math.PI * 2 - angDiff;
      if (dist <= cn.r && angDiff <= cn.halfAng) damageDungeonPlayer(cn.dmg, '⚔️ 中暗影斬');
      dg.vfxGround.push({ name: 'slashwave', x: cn.x + Math.cos(cn.ang) * 75, y: cn.y + Math.sin(cn.ang) * 75, r: 95, t: 0, dur: 0.3 });
      dg.cones.splice(i, 1);
    }
  }

  for (let i = dg.lines.length - 1; i >= 0; i--) {
    const ln = dg.lines[i];
    ln.t += dt;
    if (ln.t >= ln.dur) {
      if (pointToLineDist(pl.x, pl.y, ln.x1, ln.y1, ln.x2, ln.y2).dist <= ln.halfW) {
        damageDungeonPlayer(ln.dmg, '⚡ 中直線衝擊');
      }
      dg.beams.push({ x1: ln.x1, y1: ln.y1, x2: ln.x2, y2: ln.y2, color: dg.mode === 'spire' ? '#74c0fc' : '#ff922b', t: 0, dur: 0.28 });
      dg.lines.splice(i, 1);
    }
  }

  if (dg.solarBeam && boss) {
    const sb = dg.solarBeam;
    sb.x = boss.x; sb.y = boss.y;
    sb.t += dt;
    sb.ang += sb.dir * sb.speed * dt;
    if (sb.hitCd > 0) sb.hitCd -= dt;
    if (sb.t > 0.65 && sb.hitCd <= 0) {
      const res = pointToLineDist(pl.x, pl.y, sb.x, sb.y, sb.x + Math.cos(sb.ang) * sb.len, sb.y + Math.sin(sb.ang) * sb.len);
      if (res.dist < 22) {
        sb.hitCd = 0.55;
        damageDungeonPlayer(pl.maxHp * 0.16 * dg.diff.dmgMul, '☀️ 死光灼傷');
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
    if (a.room === 2 && !dg.gatesOpen[0]) continue;
    const tgt = tank && tank.hp > 0 ? tank : dg.player;
    const d = Math.hypot(tgt.x - a.x, tgt.y - a.y);
    if (d > 420) continue;
    if (d > a.r + 18) {
      a.x += ((tgt.x - a.x) / d) * (a.speed || 78) * dt;
      a.y += ((tgt.y - a.y) / d) * (a.speed || 78) * dt;
      constrainToDungeonRooms(a, a.r * 0.7);
    } else {
      a.atkCd -= dt;
      if (a.atkCd <= 0) {
        a.atkCd = 1.25;
        if (tgt === dg.player) damageDungeonPlayer(a.dmg || 24);
        else tgt.hp = Math.max(60, tgt.hp - (a.dmg || 24));
      }
    }
  }
  for (const py of dg.pylons) if (py.hitFlash > 0) py.hitFlash = Math.max(0, py.hitFlash - dt);
}

/* ---------- 結算戰績與 S/A/B 評級 ---------- */
function finishDungeon(win) {
  if (!dg || dg.over) return;
  dg.over = true;
  dg.roomCleared[2] = win;
  updateRoomPillsUI();
  const modal = document.getElementById('dgResultModal');
  const card = document.getElementById('dgResultCard');
  modal.classList.remove('hidden');

  if (win) {
    playLevelUp();
    const { diff, stats } = dg;
    const score = 100 - stats.hitsTaken * 9 + stats.interrupts * 12 + stats.dodges * 8 + stats.pillarSaves * 15 + stats.chestsOpened * 8;
    const rank = score >= 92 ? 'S' : score >= 70 ? 'A' : 'B';
    const mult = diff.rewardMul * (rank === 'S' ? 1.35 : rank === 'A' ? 1.15 : 1.0);

    let rewardHtml = '';
    if (dg.mode === 'trinity') {
      const firstManual = !dg.auto && !S.dgCleared;
      S.dgCleared = true;
      const g = Math.round(560 * mult);
      const hon = Math.round((dg.auto ? 16 : 36) * mult);
      const sh = Math.round(5 * mult);
      S.gold += g; S.honor += hon; S.legShard += sh;
      if (firstManual || !S.bag.some((i) => i.leg === 'leg_shareplate')) {
        S.bag.unshift(makeLegendary('leg_shareplate'));
        S.newLootCount++;
        playLegendaryDrop();
        rewardHtml = `<div class="dgLootBanner">🌟 獲得團本專屬傳奇：《分擔胸甲》！</div>`;
      } else {
        const extra = generateRandomItem(Math.min(6, S.mapTier + 1), dg.difficulty === 'epic' ? 3 : 2);
        S.bag.unshift(extra);
        S.newLootCount++;
        rewardHtml = `<div class="dgLootBanner">🎁 戰利品：<b>${extra.name}</b></div>`;
      }
      rewardHtml += `<p style="margin:5px 0;font-size:12px;">金幣 +${fmt(g)} · 榮譽 +${hon} · 傳奇碎片 +${sh}</p>`;
    } else if (dg.mode === 'ruins') {
      S.ruinsCleared = (S.ruinsCleared || 0) + 1;
      const g = Math.round(600 * mult);
      const hon = Math.round(38 * mult);
      const fc = Math.round(16 * mult);
      const sh = Math.round(5 * mult);
      S.gold += g; S.honor += hon; S.friendCoin += fc; S.legShard += sh;
      S.bag.unshift(makeLegendary('leg_bondring'));
      S.newLootCount++;
      playLegendaryDrop();
      rewardHtml = `<div class="dgLootBanner">🌟 解謎通關傳奇：《同心戒指》！</div><p style="margin:5px 0;font-size:12px;">金幣 +${fmt(g)} · 榮譽 +${hon} · 友情幣 +${fc} · 碎片 +${sh}</p>`;
    } else {
      S.spireCleared = (S.spireCleared || 0) + 1;
      const g = Math.round(720 * mult);
      const sh = Math.round(6 * mult);
      const ch = Math.round(4 * mult);
      S.gold += g; S.legShard += sh; S.chaos += ch;
      const extra = generateRandomItem(6, rank === 'S' || dg.difficulty !== 'normal' ? 3 : 2);
      S.bag.unshift(extra);
      S.newLootCount++;
      playLegendaryDrop();
      rewardHtml = `<div class="dgLootBanner">⚡ 尖塔試煉秘寶：<b>${extra.name}</b>！</div><p style="margin:5px 0;font-size:12px;">金幣 +${fmt(g)} · 傳奇碎片 +${sh} · 混亂寶珠 +${ch}</p>`;
    }
    saveGame();
    if (onHudUpdate) onHudUpdate();

    card.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <h3 style="margin:0;">🎉 3 房迷宮討伐完成！</h3>
        <span class="dgRankBadge rank${rank}">評價 ${rank}</span>
      </div>
      <div class="dgStatGrid">
        <div><span>通關耗時</span><b>${dg.t.toFixed(1)}s</b></div>
        <div><span>你的輸出</span><b>${fmt(stats.playerDmg)}</b></div>
        <div><span>完美打斷</span><b>${stats.interrupts} 次</b></div>
        <div><span>閃避／寶箱</span><b>${stats.dodges + stats.pillarSaves} / ${stats.chestsOpened}</b></div>
      </div>
      ${rewardHtml}
      <div class="rowBtns">
        <button id="dgRetryBtn" class="btn teal" type="button">再刷一場</button>
        <button id="dgDoneBtn" class="btn primary" style="flex:1;" type="button">返回裂隙世界</button>
      </div>
    `;
  } else {
    card.innerHTML = `
      <h3 style="margin:0 0 8px;">😵 迷宮討伐失敗…</h3>
      <p style="font-size:12px;color:var(--ink-soft);line-height:1.5;">
        戰術貼士：<br/>
        • 善用左下 <b>🎯 集火 / 🛡️ 穩血 / 💨 散開</b> 隨時指揮 AI 隊友<br/>
        • 室 2 記得踩 <b>聖壇</b> 攞強效 Buff 再入王房<br/>
        • 留意 Boss 血條下嘅 <b>⏳ 下一招機制倒數</b> 提早預判！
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

function syncDungeonControlsLive() {
  if (!dg) return;
  const pl = dg.player;
  const cmd = dg.cmdState;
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
    if (inst.isChannel) {
      const on = pl.channelInst && pl.channelInst.id === inst.id;
      btn.classList.toggle('chanOn', !!on);
      btn.classList.toggle('nomp', pl.mp < inst.chanCost && !on);
      return;
    }
    btn.classList.toggle('nomp', pl.mp < inst.manaCost);
    const ov = document.getElementById(`dgCd_${idx}`);
    const cdLeft = dg.cooldowns.get(inst.id) || 0;
    if (ov) {
      ov.style.background = cdLeft > 0.03
        ? `conic-gradient(rgba(10,14,20,0.75) ${Math.round(Math.min(360, (cdLeft / Math.max(0.2, inst.cd)) * 360))}deg, transparent 0deg)`
        : 'none';
    }
  });

  const updCmd = (id, cd, active, lbl) => {
    const b = document.getElementById(id);
    if (!b) return;
    b.disabled = cd > 0;
    b.classList.toggle('on', active > 0);
    b.textContent = cd > 0 ? `${lbl.slice(0, 2)} ${Math.ceil(cd)}s` : lbl;
  };
  updCmd('dgCmdFocus', cmd.focusCd, cmd.focusT, '🎯 集火');
  updCmd('dgCmdDefend', cmd.defendCd, cmd.defendT, '🛡️ 穩血');
  updCmd('dgCmdSpread', cmd.spreadCd, cmd.spreadT, '💨 散開');

  const intBtn = document.getElementById('dgBtnInterrupt');
  if (intBtn) {
    const casting = !!(dg.boss && dg.bossEngaged && dg.boss.castT > 0);
    intBtn.classList.toggle('readyPulse', casting);
    intBtn.textContent = casting ? '⚡ 即刻打斷!' : '⚡ 打斷';
  }
  const dodgeBtn = document.getElementById('dgBtnDodge');
  if (dodgeBtn) {
    dodgeBtn.disabled = pl.dodgeCd > 0;
    dodgeBtn.textContent = pl.dodgeCd > 0 ? `💨 ${pl.dodgeCd.toFixed(1)}s` : '💨 翻滾';
  }

  const partyHud = document.getElementById('dgPartyHud');
  if (partyHud) {
    const shTxt = pl.shield > 0 ? `+${Math.round(pl.shield)}` : '';
    const mateRows = dg.mates.map((m) => {
      const f = FRIEND_MAP[m.id];
      const pct = clamp((m.hp / Math.max(1, m.maxHp)) * 100, 0, 100);
      return `<div class="dgMateRow"><span class="dgRoleDot" style="background:${f?.color || '#fff'}"></span><span class="dgMateName">${f?.name || m.id}</span><div class="dgMiniBar"><i style="width:${pct}%"></i></div></div>`;
    }).join('');
    partyHud.innerHTML = `
      <div class="dgHudCard">
        <div class="dgPhaseLine"><b>${dg.phaseLabel}</b><span>${Math.floor(dg.t)}s</span></div>
        <div class="dgSelfVital">❤️ ${Math.max(0, Math.round(pl.hp))}${shTxt}/${pl.maxHp} · 💧 ${Math.round(pl.mp)}/${pl.maxMp - pl.reservedMp}</div>
        ${dg.shrineBuff ? `<div class="dgBuffTag">${dg.shrineBuff === 'fury' ? '⚔️ 狂暴聖壇 (+25%傷)' : '🛡️ 聖佑聖壇'}</div>` : ''}
        <div class="dgMateList">${mateRows}</div>
      </div>
    `;
  }
}

/* ================= 副本多房間捲動渲染管線 ================= */
function drawDungeon() {
  if (!dgCtx || !dg) return;
  const c = dgCtx;
  const { W, H, boss, player } = dg;

  const camScale = clamp(W / 470, 0.78, 1.15);
  const viewW = W / camScale;
  const viewH = H / camScale;
  const camLeft = viewW >= DW ? (DW - viewW) / 2 : clamp(dg.camX - viewW / 2, 0, DW - viewW);
  const camTop = clamp(dg.camY - viewH / 2, 0, Math.max(0, DH - viewH));
  dg.camScale = camScale;
  dg.camLeft = camLeft;
  dg.camTop = camTop;

  c.save();
  c.fillStyle = '#090d16';
  c.fillRect(0, 0, W, H);

  if (dg.shakeT > 0) c.translate(rnd(-dg.shakeAmp, dg.shakeAmp), rnd(-dg.shakeAmp, dg.shakeAmp));
  c.scale(camScale, camScale);
  c.translate(-camLeft, -camTop);

  /* 1. 繪製 3 個連通神殿石室與拱門走廊（以真實生態底圖裁切鋪底＋立體石牆邊框！） */
  const bgImg = getImage(mapGroundUrl(dg.mapTierBg));
  const drawChamber = (r, tint) => {
    c.save();
    c.beginPath();
    c.roundRect(r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1, 16);
    c.clip();
    if (bgImg) {
      c.drawImage(bgImg, bgImg.naturalWidth * 0.48, 0, bgImg.naturalWidth * 0.52, bgImg.naturalHeight * 0.62, r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1);
      c.fillStyle = tint;
      c.fillRect(r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1);
    } else {
      c.fillStyle = '#1d1830';
      c.fillRect(r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1);
    }
    c.restore();

    /* 立體厚石牆外框 */
    c.strokeStyle = dg.mode === 'ruins' ? 'rgba(220, 172, 92, 0.55)' : dg.mode === 'spire' ? 'rgba(130, 212, 255, 0.55)' : 'rgba(176, 134, 240, 0.52)';
    c.lineWidth = 4;
    c.beginPath();
    c.roundRect(r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1, 16);
    c.stroke();
  };

  const tint = dg.mode === 'ruins' ? 'rgba(24, 15, 6, 0.42)' : dg.mode === 'spire' ? 'rgba(10, 18, 34, 0.36)' : 'rgba(12, 8, 22, 0.46)';
  for (const r of ROOM_RECTS) drawChamber(r, tint);
  for (const cor of CORRIDORS) {
    c.save();
    c.beginPath();
    c.rect(cor.x1, cor.y1, cor.x2 - cor.x1, cor.y2 - cor.y1);
    c.clip();
    if (bgImg) {
      c.drawImage(bgImg, bgImg.naturalWidth * 0.25, bgImg.naturalHeight * 0.45, bgImg.naturalWidth * 0.25, bgImg.naturalHeight * 0.25, cor.x1, cor.y1, cor.x2 - cor.x1, cor.y2 - cor.y1);
      c.fillStyle = tint;
      c.fillRect(cor.x1, cor.y1, cor.x2 - cor.x1, cor.y2 - cor.y1);
    } else {
      c.fillStyle = '#241b35';
      c.fillRect(cor.x1, cor.y1, cor.x2 - cor.x1, cor.y2 - cor.y1);
    }
    /* 石階紋理橫線 */
    c.strokeStyle = 'rgba(240, 210, 150, 0.14)';
    c.lineWidth = 1.5;
    for (let sy = cor.y1 + 20; sy < cor.y2; sy += 24) {
      c.beginPath();
      c.moveTo(cor.x1 + 4, sy);
      c.lineTo(cor.x2 - 4, sy);
      c.stroke();
    }
    c.restore();
    /* 走廊兩側厚石欄壁 */
    c.strokeStyle = dg.mode === 'ruins' ? 'rgba(220, 172, 92, 0.62)' : dg.mode === 'spire' ? 'rgba(130, 212, 255, 0.6)' : 'rgba(176, 134, 240, 0.58)';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(cor.x1, cor.y1 + 14); c.lineTo(cor.x1, cor.y2 - 14);
    c.moveTo(cor.x2, cor.y1 + 14); c.lineTo(cor.x2, cor.y2 - 14);
    c.stroke();
  }

  /* 兩道能量閘門（未開時發紫金封印光欄；開門後畫閃爍金色指路箭嘴！） */
  CORRIDORS.forEach((cor, idx) => {
    const gy = (cor.y1 + cor.y2) / 2;
    if (!dg.gatesOpen[idx]) {
      c.save();
      c.strokeStyle = '#ff6b7a';
      c.lineWidth = 6;
      c.shadowColor = '#ff4d6d';
      c.shadowBlur = 12;
      c.beginPath();
      c.moveTo(cor.x1 + 4, gy);
      c.lineTo(cor.x2 - 4, gy);
      c.stroke();
      c.shadowBlur = 0;
      c.fillStyle = '#ffe3e3';
      c.font = '800 11px "Noto Sans TC", sans-serif';
      c.textAlign = 'center';
      c.fillText('🔒 清完本室開啟', 380, gy - 10);
      c.restore();
    } else if (dg.curRoom <= idx + 1) {
      const bob = Math.sin(dg.t * 5) * 6;
      c.fillStyle = '#ffd97d';
      c.font = '900 14px "Noto Sans TC", sans-serif';
      c.textAlign = 'center';
      c.fillText('⬆️ 向北推進', 380, gy + bob);
    }
  });

  /* 2. 地刺／雷電陷阱、秘寶箱、強化聖壇、共鳴符文台 */
  for (const tr of dg.traps) {
    const cyc = (dg.t + tr.phase) % tr.period;
    const active = cyc >= tr.period - 0.85;
    const warn = !active && cyc >= tr.period - 1.7;
    c.save();
    c.fillStyle = active ? 'rgba(255, 77, 109, 0.45)' : warn ? 'rgba(255, 169, 77, 0.28)' : 'rgba(20, 26, 36, 0.65)';
    c.strokeStyle = active ? '#ff4d6d' : warn ? '#ffa94d' : 'rgba(255,255,255,0.22)';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(tr.x, tr.y, tr.r, tr.r * 0.65, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    if (active) {
      c.fillStyle = '#fff5f5';
      for (const [ox, oy] of [[-12, -4], [0, -8], [12, -4], [-6, 6], [6, 6]]) {
        c.beginPath();
        c.moveTo(tr.x + ox, tr.y + oy - 14);
        c.lineTo(tr.x + ox - 4, tr.y + oy + 2);
        c.lineTo(tr.x + ox + 4, tr.y + oy + 2);
        c.closePath();
        c.fill();
      }
    }
    c.restore();
  }

  for (const ch of dg.chests) {
    c.save();
    c.fillStyle = ch.opened ? 'rgba(90, 80, 65, 0.5)' : '#d99b26';
    c.strokeStyle = ch.opened ? '#6c757d' : '#fff3bf';
    c.lineWidth = 2.4;
    c.beginPath();
    c.roundRect(ch.x - 18, ch.y - 14, 36, 26, 5);
    c.fill();
    c.stroke();
    c.fillStyle = '#fff';
    c.font = '800 10.5px "Noto Sans TC", sans-serif';
    c.textAlign = 'center';
    c.fillText(ch.opened ? '已開啟' : '🎁 秘寶箱', ch.x, ch.y - 20);
    c.restore();
  }

  for (const sh of dg.shrines) {
    if (dg.shrineBuff && !sh.claimed) continue;
    c.save();
    c.fillStyle = sh.claimed ? 'rgba(255,255,255,0.08)' : `${sh.color}33`;
    c.strokeStyle = sh.color;
    c.lineWidth = 2.5;
    c.beginPath();
    c.ellipse(sh.x, sh.y, sh.r, sh.r * 0.68, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#fff';
    c.font = '800 10.5px "Noto Sans TC", sans-serif';
    c.textAlign = 'center';
    c.fillText(sh.claimed ? '✓ 已啟動' : sh.name, sh.x, sh.y - 22);
    if (!sh.claimed) {
      c.fillStyle = '#ffe8a3';
      c.font = '700 9.5px "Noto Sans TC", sans-serif';
      c.fillText(sh.desc, sh.x, sh.y + 30);
    }
    c.restore();
  }

  if (dg.mode === 'ruins' && dg.runes.length > 0) {
    for (const r of dg.runes) {
      const lit = r.litOrder > 0;
      c.save();
      c.fillStyle = lit ? 'rgba(245, 196, 69, 0.36)' : 'rgba(18, 24, 38, 0.8)';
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
      c.font = '800 10px "Noto Sans TC", sans-serif';
      c.fillStyle = lit ? '#ffe082' : '#dbe4ff';
      c.fillText(lit ? `${r.name} #${r.litOrder}` : r.name, r.x, r.y + 28);
      c.restore();
    }
  }

  /* 3. P3 石柱陰影安全區＋Boss 地面預警＋底層技能 VFX（嚴格喺角色腳底，絕不遮人！） */
  drawDungeonGroundHazardsAndVfx(c);

  /* 4. Y 軸排序繪製所有實體（石柱／水晶／小怪／Boss／隊友／玩家同步骨架！） */
  const drawables = [];
  for (const pil of dg.pillars) if (pil.alive) drawables.push({ y: pil.y, fn: () => drawDungeonPillar(c, pil) });
  for (const py of dg.pylons) if (py.hp > 0) drawables.push({ y: py.y, fn: () => drawDungeonPylon(c, py) });
  for (const a of dg.adds) if (a.hp > 0) drawables.push({ y: a.y, fn: () => drawDungeonAdd(c, a) });
  if (boss && boss.hp > 0) drawables.push({ y: boss.y, fn: () => drawDungeonBoss(c, boss) });
  for (const m of dg.mates) if (m.hp > 0) drawables.push({ y: m.y, fn: () => drawDungeonMate(c, m) });
  drawables.push({ y: player.y, fn: () => drawDungeonPlayer(c, player) });

  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();

  /* 5. 頂層光束與跳字 */
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const b of dg.beams) {
    c.strokeStyle = b.color;
    c.lineWidth = 3.2;
    c.beginPath();
    c.moveTo(b.x1, b.y1);
    c.lineTo(b.x2, b.y2);
    c.stroke();
  }
  c.restore();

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

  /* 6. 螢幕空間 HUD：頂部 Boss 血條＋「下一招機制倒數時間軸」＋右上多房間迷你地圖！ */
  if (boss && boss.hp > 0 && dg.bossEngaged) {
    drawDungeonBossBarAndTimeline(c, W, boss);
  }
  drawDungeonMinimap(c, W);
}

function drawDungeonGroundHazardsAndVfx(c) {
  const { boss } = dg;
  if (dg.wipeCharge && boss) {
    const p = clamp(dg.wipeCharge.t / dg.wipeCharge.dur, 0, 1);
    c.save();
    c.fillStyle = `rgba(185, 32, 88, ${(0.14 + p * 0.22).toFixed(3)})`;
    c.fillRect(68, 82, 624, 398);
    c.strokeStyle = '#ff4d6d';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(boss.x, boss.y, p * 420, 0, Math.PI * 2);
    c.stroke();

    for (const pil of dg.pillars) {
      if (!pil.alive) continue;
      const bToP = Math.hypot(pil.x - boss.x, pil.y - boss.y);
      const ang = Math.atan2(pil.y - boss.y, pil.x - boss.x);
      const half = Math.atan2(pil.r + 14, Math.max(25, bToP));
      const far = 420;
      c.fillStyle = 'rgba(46, 204, 113, 0.30)';
      c.strokeStyle = 'rgba(105, 219, 124, 0.88)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(pil.x + Math.cos(ang - Math.PI / 2) * pil.r, pil.y + Math.sin(ang - Math.PI / 2) * pil.r);
      c.lineTo(boss.x + Math.cos(ang - half) * far, boss.y + Math.sin(ang - half) * far);
      c.lineTo(boss.x + Math.cos(ang + half) * far, boss.y + Math.sin(ang + half) * far);
      c.lineTo(pil.x + Math.cos(ang + Math.PI / 2) * pil.r, pil.y + Math.sin(ang + Math.PI / 2) * pil.r);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = '#b2f2bb';
      c.font = '800 10.5px "Noto Sans TC", sans-serif';
      c.textAlign = 'center';
      c.fillText('🛡️ 安全區', pil.x + Math.cos(ang) * 46, pil.y + Math.sin(ang) * 46);
    }
    c.restore();
  }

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
    c.fillStyle = 'rgba(232, 62, 102, 0.36)';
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
    c.lineWidth = 2.4;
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
    c.save();
    c.lineCap = 'round';
    c.strokeStyle = sb.t < 0.65 ? 'rgba(255, 220, 100, 0.35)' : 'rgba(255, 180, 40, 0.85)';
    c.lineWidth = sb.t < 0.65 ? 8 : 22;
    c.beginPath();
    c.moveTo(sb.x, sb.y);
    c.lineTo(sb.x + Math.cos(sb.ang) * sb.len, sb.y + Math.sin(sb.ang) * sb.len);
    c.stroke();
    if (sb.t >= 0.65) {
      c.strokeStyle = '#fff9db';
      c.lineWidth = 7;
      c.stroke();
    }
    c.restore();
  }

  if (dg.moveTarget) {
    c.save();
    c.strokeStyle = 'rgba(105, 219, 124, 0.72)';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(dg.moveTarget.x, dg.moveTarget.y, 12, 7, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  /* 底層地面技能特效（旋風氣流／聖光陣／爆破波全部放喺角色腳底，絕唔遮人！） */
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const fx of dg.vfxGround) {
    const img = getImage(vfxUrl(fx.name));
    if (!img) continue;
    const D = fx.r * 2;
    c.save();
    c.globalAlpha = clamp(1 - fx.t / fx.dur, 0, 1) * 0.78;
    c.translate(fx.x, fx.y + 2);
    c.scale(1, 0.5);
    c.drawImage(img, -D / 2, -D / 2, D, D);
    c.restore();
  }
  c.restore();
}

function drawDungeonPillar(c, pil) {
  const img = getImage(propUrl('pillar'));
  c.fillStyle = 'rgba(0,0,0,0.42)';
  c.beginPath();
  c.ellipse(pil.x, pil.y + 4, pil.r + 4, pil.r * 0.55, 0, 0, Math.PI * 2);
  c.fill();
  if (img) c.drawImage(img, pil.x - 28, pil.y - 78, 56, 88);
}

function drawDungeonPylon(c, py) {
  const img = getImage(propUrl('crystal'));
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
  if (img) c.drawImage(img, py.x - 28, py.y - 62, 56, 68);
  c.restore();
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
    const bh = 130;
    const bw = bh * (bImg.naturalWidth / Math.max(1, bImg.naturalHeight));
    c.save();
    if (boss.hitFlash > 0) c.filter = 'brightness(2.1)';
    c.drawImage(bImg, boss.x - bw / 2, boss.y - bh + 22, bw, bh);
    c.restore();
  }
  if (boss.invuln || boss.shield > 0) {
    c.save();
    c.strokeStyle = boss.invuln ? 'rgba(177, 151, 252, 0.85)' : 'rgba(76, 201, 240, 0.85)';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(boss.x, boss.y - 36, 56, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }
  if (boss.stunT > 0 || boss.vulnT > 0) {
    c.fillStyle = boss.stunT > 0 ? '#ffd43b' : '#ff8787';
    c.font = '900 11px "Noto Sans TC", sans-serif';
    c.textAlign = 'center';
    c.fillText(boss.stunT > 0 ? '💫 暈眩易傷 +35%' : '🔥 易傷 +35%', boss.x, boss.y - 110);
  }
}

function drawDungeonMate(c, m) {
  const f = FRIEND_MAP[m.id];
  const wpns = MATE_WEAPONS[m.id];
  const mOpts = {
    x: m.x, y: m.y, face: m.face,
    state: m.moving ? 'Move' : 'Idle',
    animT: dg.t,
    casting: m.castAnim > 0 ? { phase: 'rec', t: 0.28 - m.castAnim, dur: 0.28 } : null,
    isChanneling: false,
    mainItem: wpns?.main || null, offItem: wpns?.off || null,
    aimAngle: m.aimAngle, scale: 0.78,
  };
  const rig = computeHeroRig(mOpts);

  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.beginPath();
  c.ellipse(m.x, m.y + 4, 15, 6.5, 0, 0, Math.PI * 2);
  c.fill();

  drawHeroWeaponLayer(c, rig, mOpts, 'back');
  const mImg = getHeroFrame(m.spr, m.moving ? 'run' : 'idle', (Math.floor(dg.t * (m.moving ? 10 : 6)) % 4) + 1);
  if (mImg) {
    const mh = 66;
    const mw = mh * (mImg.naturalWidth / Math.max(1, mImg.naturalHeight));
    c.save();
    c.translate(m.x + rig.bodyOffsetX * m.face, m.y + 8 + rig.bodyOffsetY);
    c.rotate(rig.bodyTilt * m.face);
    c.scale(rig.bodyScaleX, rig.bodyScaleY);
    c.drawImage(mImg, -mw / 2, -mh, mw, mh);
    c.restore();
  }
  drawHeroWeaponLayer(c, rig, mOpts, 'front');

  c.font = '800 10px "Noto Sans TC", sans-serif';
  c.textAlign = 'center';
  c.fillStyle = f?.color || '#fff';
  c.fillText(`${f?.name}·${m.role}`, m.x, m.y - 58);

  if (m.bubble) {
    c.save();
    c.fillStyle = 'rgba(14, 20, 32, 0.94)';
    c.strokeStyle = '#ffd97d';
    c.lineWidth = 1.4;
    c.beginPath();
    c.roundRect(m.x - 42, m.y - 92, 84, 20, 6);
    c.fill();
    c.stroke();
    c.fillStyle = '#ffe082';
    c.font = '800 10.5px "Noto Sans TC", sans-serif';
    c.fillText(m.bubble, m.x, m.y - 78);
    c.restore();
  }
}

function drawDungeonPlayer(c, pl) {
  for (const tr of pl.dodgeTrail) {
    c.save();
    c.globalAlpha = 0.35 * (1 - tr.t / tr.dur);
    c.fillStyle = '#74c0fc';
    c.beginPath();
    c.arc(tr.x, tr.y - 24, 16, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  /* 腳底光環陣 */
  getDgActiveAuras().forEach((a, idx) => {
    const rx = 30 + idx * 7;
    c.save();
    c.strokeStyle = a.elemColor;
    c.globalAlpha = 0.56;
    c.lineWidth = 1.8;
    c.setLineDash([8, 6]);
    c.lineDashOffset = (idx % 2 === 0 ? -1 : 1) * dg.t * 28;
    c.beginPath();
    c.ellipse(pl.x, pl.y + 4, rx, rx * 0.45, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  });

  c.fillStyle = 'rgba(0,0,0,0.36)';
  c.beginPath();
  c.ellipse(pl.x, pl.y + 5, 18, 7.5, 0, 0, Math.PI * 2);
  c.fill();

  /* 統一「人武一體」動作骨架（與大世界完全一致：旋風轉人劍同速旋轉、弓拉弦、杖舉法！） */
  const wOpts = {
    x: pl.x, y: pl.y, face: pl.face,
    state: pl.channelInst ? 'Channeling' : pl.casting ? 'Attacking' : pl.moving ? 'Move' : 'Idle',
    animT: dg.t,
    casting: pl.casting,
    isChanneling: !!pl.channelInst,
    channelKey: pl.channelInst?.skill?.key || null,
    mainItem: S.equipped['主手'] || null,
    offItem: S.equipped['副手'] || null,
    aimAngle: pl.aimAngle,
    ironBarrierT: pl.ironBarrierT,
    warshoutT: pl.warshoutT,
    scale: 0.94,
  };
  const rig = computeHeroRig(wOpts);

  drawHeroWeaponLayer(c, rig, wOpts, 'back');

  const hDef = HEROES[S.hero] || HEROES[0];
  const act = pl.channelInst || pl.casting ? 'attack' : pl.moving ? 'run' : 'idle';
  const fIdx = pl.channelInst ? 3 : (Math.floor(dg.t * 10) % 4) + 1;
  const pImg = getHeroFrame(hDef.spr, act, fIdx);
  if (pImg) {
    const ph = 74;
    const pw = ph * (pImg.naturalWidth / Math.max(1, pImg.naturalHeight));
    c.save();
    c.translate(pl.x + rig.bodyOffsetX * pl.face, pl.y + 9 + rig.bodyOffsetY);
    c.rotate(rig.bodyTilt * pl.face);
    c.scale(rig.bodyScaleX, rig.bodyScaleY);
    if (pl.dodgeT > 0) c.globalAlpha = 0.72;
    c.drawImage(pImg, -pw / 2, -ph, pw, ph);
    c.restore();
  }

  drawHeroWeaponLayer(c, rig, wOpts, 'front');

  if (pl.shield > 0) {
    c.save();
    c.strokeStyle = pl.ironBarrierT > 0 ? '#ffd97d' : '#74c0fc';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(pl.x, pl.y - 26, 33, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  c.fillStyle = '#ffd97d';
  c.beginPath();
  c.moveTo(pl.x, pl.y - 68);
  c.lineTo(pl.x - 5, pl.y - 76);
  c.lineTo(pl.x + 5, pl.y - 76);
  c.closePath();
  c.fill();
}

/* 專業團本頂部條：Boss 血條＋階段刻度＋「⏳ 下一招機制倒數時間軸」 */
function drawDungeonBossBarAndTimeline(c, W, boss) {
  const barW = Math.min(238, W - 96);
  const bx = W / 2 - barW / 2;
  c.save();
  c.fillStyle = 'rgba(10, 14, 22, 0.86)';
  c.strokeStyle = 'rgba(255, 190, 120, 0.48)';
  c.lineWidth = 1.2;
  c.beginPath();
  c.roundRect(bx - 3, 8, barW + 6, 17, 8);
  c.fill();
  c.stroke();

  const pct = clamp(boss.hp / Math.max(1, boss.maxHp), 0, 1);
  c.fillStyle = boss.invuln ? '#845ef7' : '#e0315a';
  c.beginPath();
  c.roundRect(bx, 11, Math.max(4, barW * pct), 11, 5);
  c.fill();

  if (dg.mode === 'trinity') {
    c.fillStyle = 'rgba(255, 232, 163, 0.85)';
    for (const mark of [0.65, 0.30]) {
      const mx = bx + barW * mark;
      c.fillRect(mx - 0.75, 8, 1.5, 3);
      c.fillRect(mx - 0.75, 22, 1.5, 3);
    }
  }
  if (boss.shield > 0) {
    c.fillStyle = '#4cc9f0';
    c.fillRect(bx, 24, barW * clamp(boss.shield / Math.max(1, boss.maxShield), 0, 1), 3.5);
  }

  c.fillStyle = '#fff';
  c.font = '800 10px "Noto Sans TC", sans-serif';
  c.textAlign = 'center';
  const label = boss.invuln
    ? `🛡️ ${boss.name} · 無敵（破兩側水晶！）`
    : `👑 ${boss.name}  ${fmt(Math.max(0, boss.hp))} / ${fmt(boss.maxHp)}`;
  c.fillText(label, W / 2, 20);

  /* 讀條 OR 下一招機制倒數時間軸膠囊！ */
  if (boss.castT > 0) {
    const cp = 1 - boss.castT / boss.castDur;
    c.fillStyle = 'rgba(0,0,0,0.82)';
    c.fillRect(bx, 29, barW, 11);
    c.fillStyle = '#ffd43b';
    c.fillRect(bx + 1, 30, (barW - 2) * cp, 9);
    c.fillStyle = '#181002';
    c.font = '900 9px "Noto Sans TC", sans-serif';
    c.fillText(`⚡ 讀條：${boss.castName}（即刻撳打斷！）`, W / 2, 38);
  } else if (dg.nextMechLabel) {
    const cdTxt = `⏳ ${Math.max(0.1, dg.eventTimer).toFixed(1)}s 後：${dg.nextMechLabel}`;
    c.font = '700 9.5px "Noto Sans TC", sans-serif';
    const tw = Math.min(barW + 10, c.measureText(cdTxt).width + 16);
    c.fillStyle = 'rgba(14, 20, 34, 0.84)';
    c.strokeStyle = 'rgba(240, 195, 105, 0.35)';
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(W / 2 - tw / 2, 29, tw, 15, 7);
    c.fill();
    c.stroke();
    c.fillStyle = '#ffe8a3';
    c.fillText(cdTxt, W / 2, 40);
  }
  c.restore();
}

/* 右上角多房間即時迷你地圖（3 間房＋閘門＋寶箱＋聖壇＋怪＋隊友！） */
function drawDungeonMinimap(c, W) {
  const mw = 46;
  const mh = 92;
  const rx = W - mw - 7;
  const ry = 8;
  const sx = (x) => rx + (x / DW) * mw;
  const sy = (y) => ry + (y / DH) * mh;

  c.save();
  c.fillStyle = 'rgba(10, 14, 22, 0.74)';
  c.strokeStyle = 'rgba(235, 214, 172, 0.32)';
  c.lineWidth = 1;
  c.beginPath();
  c.roundRect(rx, ry, mw, mh, 7);
  c.fill();
  c.stroke();

  ROOM_RECTS.forEach((r, idx) => {
    c.fillStyle = dg.roomCleared[idx] ? 'rgba(81, 207, 102, 0.22)' : dg.curRoom === r.id ? 'rgba(240, 185, 56, 0.24)' : 'rgba(255, 255, 255, 0.08)';
    c.fillRect(sx(r.x1), sy(r.y1), ((r.x2 - r.x1) / DW) * mw, ((r.y2 - r.y1) / DH) * mh);
  });

  /* 閘門顏色（紅=鎖、綠=開） */
  CORRIDORS.forEach((cor, idx) => {
    c.fillStyle = dg.gatesOpen[idx] ? '#51cf66' : '#ff6b7a';
    c.fillRect(sx(cor.x1), sy((cor.y1 + cor.y2) / 2) - 1, ((cor.x2 - cor.x1) / DW) * mw, 2);
  });

  for (const ch of dg.chests) {
    if (!ch.opened) { c.fillStyle = '#ffd43b'; c.fillRect(sx(ch.x) - 2, sy(ch.y) - 2, 4, 4); }
  }
  for (const a of getActiveRoomEnemies()) {
    c.fillStyle = a === dg.boss ? '#ff4d6d' : '#ff8787';
    c.beginPath();
    c.arc(sx(a.x), sy(a.y), a === dg.boss ? 2.8 : 1.5, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.arc(sx(dg.player.x), sy(dg.player.y), 2.3, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

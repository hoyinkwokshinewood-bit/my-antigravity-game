/* 等角刷圖戰鬥引擎（T1–T6）：
   - 遵循 Method-A：地面純平鋪插畫，12 種場景 Prop 獨立底座推開碰撞＋嚴格 Y 軸前後排序
   - 角色五態狀態機（Idle / Move / Attacking / Channeling / Dead）＋前後搖＋引導開關制（手動停定絕不自動閂）
   - 28 件傳奇觸發引擎（逐裝備實例 ID 獨立 ICD、深度上限 1 防無限迴圈、雷鳴護手 golden-arc 金色電弧）
   - 第 6 階段掉寶光柱與過濾系統（白／藍／黃／通貨／橙紅傳奇高光柱＋地面名牌自動垂直防重疊＋點擊／自動吸取） */

import {
  getImage, getHeroFrame, getMonsterFrame, getPetFrame, mapGroundUrl, propUrl, vfxUrl, ensureHeroLoaded,
} from './assets.js';
import { ELEM, HERO_STATE_ZH } from './data/skills.js';
import { RARITY_INFO } from './data/items.js';
import { HEROES, MAPS, PETS, FRIEND_MAP } from './data/world.js';
import {
  S, rnd, irnd, clamp, pick, fmt, xpNeeded, generateRandomItem, saveGame,
} from './state.js';
import { compileAllEquippedSkills, compileSkillInstance } from './pipeline.js';
import { playHit, playLegendaryDrop, playRareDrop, playLevelUp } from './audio.js';

const WORLD_W = 1920;
const WORLD_H = 1280;
const START_POS = { x: 210, y: 1095 };
const BOSS_ARENA = { x: 1550, y: 215, r: 225 };

/* Prop 視覺尺寸與碰撞半徑 */
const PROP_SPECS = {
  pillar:   { w: 92,  h: 138, colR: 24 },
  tablet:   { w: 84,  h: 112, colR: 22 },
  tree:     { w: 146, h: 172, colR: 28 },
  sakura:   { w: 152, h: 176, colR: 28 },
  crystal:  { w: 102, h: 128, colR: 25 },
  statue:   { w: 112, h: 154, colR: 28 },
  arch:     { w: 168, h: 178, colR: 32 },
  bush:     { w: 96,  h: 78,  colR: 16 },
  deadtree: { w: 132, h: 156, colR: 24 },
  rocks:    { w: 106, h: 84,  colR: 24 },
  torch:    { w: 68,  h: 116, colR: 16 },
  wall:     { w: 146, h: 118, colR: 32 },
};

export const world = {
  t: 0,
  props: [],
  monsters: [],
  dyingMonsters: [],
  boss: null,
  portal: null,
  projectiles: [],
  groundZones: [],
  vfxList: [],
  hitSparks: [],
  beams: [],
  floats: [],
  loots: [],
  orbitBlades: [],
  decoy: null,

  camX: START_POS.x,
  camY: START_POS.y,
  shakeT: 0,
  shakeAmp: 0,
  rollingDmgAvg: 28,

  compiled: null,
  cooldowns: new Map(),
  icdMap: new Map(),
  auroraPhase: 0,
  auroraTimer: 0,

  joyVec: { x: 0, y: 0 },
  keys: {},
  pausedForModal: false,
  callbacks: {
    onToast: null,
    onChatSys: null,
    onBossClearManual: null,
    onBuildChanged: null,
  },
};

export const heroEnt = {
  x: START_POS.x,
  y: START_POS.y,
  face: 1,
  hp: 150,
  maxHp: 150,
  mp: 64,
  maxMp: 64,
  shield: 0,
  shieldT: 0,

  state: 'Idle',
  animT: 0,
  hitT: 0,
  deadT: 0,

  /* 前後搖與引導狀態 */
  casting: null, // { inst, phase: 'wind'|'rec', t, dur, targetX, targetY }
  channelInst: null,
  channelTickT: 0,
  channelDur: 0,
  shadowBootT: 0,

  /* 28 傳奇狀態追蹤 */
  skullStacks: 0,
  skullT: 0,
  oathStacks: 0,
  oathAcc: 0,
  staticStacks: 0,
  staticDist: 0,
  galeReady: false,
  galeDist: 0,
  ashTrailDist: 0,
  twinBuff: null, // 'Fire' | 'Cold'
  silentReady: false,
  arcaneMpSpent: 0,
  arcaneSurgeT: 0,
  prismSpellCount: 0,
  thousandBowCount: 0,
  vortexPullT: 0,

  petX: START_POS.x - 48,
  petY: START_POS.y + 24,
  petAtkT: 1.5,
  petFace: 1,
};

export function recompileBuild() {
  world.compiled = compileAllEquippedSkills();
  const cs = world.compiled.charStats;
  heroEnt.maxHp = cs.maxHp;
  heroEnt.maxMp = cs.maxMp;
  heroEnt.hp = clamp(heroEnt.hp, 1, heroEnt.maxHp);
  heroEnt.mp = clamp(heroEnt.mp, 0, heroEnt.maxMp);

  if (heroEnt.channelInst) {
    const stillHas = world.compiled.instances.find((i) => i.id === heroEnt.channelInst.id);
    heroEnt.channelInst = stillHas || null;
  }
  if (world.callbacks.onBuildChanged) world.callbacks.onBuildChanged();
}

function addScreenShake(amp, dur) {
  world.shakeAmp = Math.max(world.shakeAmp, amp);
  world.shakeT = Math.max(world.shakeT, dur);
}

export function spawnFloatText(x, y, txt, color = '#fff', size = 14, isCrit = false) {
  if (world.floats.length > 55) world.floats.shift();
  world.floats.push({ x: x + rnd(-10, 10), y, txt, color, size, isCrit, t: 0, dur: isCrit ? 0.95 : 0.78 });
}

function spawnVfx(vfxName, x, y, radius, dur = 0.45, plane = 'disc', spin = false) {
  if (world.vfxList.length > 42) world.vfxList.shift();
  world.vfxList.push({ vfxName, x, y, radius, t: 0, dur, plane, spin, rot: rnd(0, Math.PI * 2) });
}

function spawnHitSpark(elemKey, x, y, dmgVal, isCrit) {
  world.rollingDmgAvg = world.rollingDmgAvg * 0.92 + dmgVal * 0.08;
  const ratio = dmgVal / Math.max(1, world.rollingDmgAvg);
  const tier = isCrit || ratio > 1.75 ? 2 : ratio < 0.55 ? 0 : 1;
  const sizeScale = tier === 2 ? 1.55 : tier === 1 ? 1.0 : 0.62;
  const hitName = (ELEM[elemKey] || ELEM.phys).hitVfx;
  if (world.hitSparks.length > 45) world.hitSparks.shift();
  world.hitSparks.push({
    vfxName: hitName,
    x: x + rnd(-8, 8),
    y: y - 18 + rnd(-8, 8),
    size: 74 * sizeScale,
    tier,
    rot: rnd(0, Math.PI * 2),
    t: 0,
    dur: tier === 2 ? 0.34 : 0.24,
  });
}

/* 檢查傳奇單實例 ICD（支援雙持兩把同名傳奇各自獨立計時！） */
function checkAndUseIcd(key, baseSec) {
  const scale = world.compiled?.charStats.icdScale || 1.0;
  const cd = baseSec * scale;
  const readyAt = world.icdMap.get(key) || 0;
  if (world.t < readyAt) return false;
  world.icdMap.set(key, world.t + cd);
  return true;
}

/* 產生裂隙地圖：Method-A 24 件立體 Prop＋預分布怪包＋右上圓形競技場巨型 Boss */
export function startRiftMap(tier = S.mapTier, keepLoop = false) {
  S.mapTier = clamp(tier, 1, 6);
  if (!keepLoop) S.mapLoop = 1;
  const mDef = MAPS[S.mapTier];

  world.props = [];
  world.monsters = [];
  world.dyingMonsters = [];
  world.projectiles = [];
  world.groundZones = [];
  world.vfxList = [];
  world.hitSparks = [];
  world.beams = [];
  world.loots = [];
  world.orbitBlades = [];
  world.portal = null;
  world.pausedForModal = false;

  heroEnt.x = START_POS.x;
  heroEnt.y = START_POS.y;
  heroEnt.petX = START_POS.x - 46;
  heroEnt.petY = START_POS.y + 22;
  heroEnt.casting = null;
  heroEnt.deadT = 0;

  if (!world.compiled) recompileBuild();
  if (!keepLoop) {
    heroEnt.hp = heroEnt.maxHp;
    heroEnt.mp = heroEnt.maxMp;
  }
  world.camX = heroEnt.x;
  world.camY = heroEnt.y;

  /* 鋪設 24 件 Method-A 場景物件（避開出生點、主幹道中心與 Boss 競技場中心） */
  for (let i = 0; i < 24; i++) {
    const pKind = mDef.props[i % mDef.props.length];
    const spec = PROP_SPECS[pKind] || PROP_SPECS.rocks;
    let px = 200;
    let py = 200;
    for (let tries = 0; tries < 18; tries++) {
      px = rnd(130, WORLD_W - 130);
      py = rnd(140, WORLD_H - 130);
      const dStart = Math.hypot(px - START_POS.x, py - START_POS.y);
      const dBoss = Math.hypot(px - BOSS_ARENA.x, py - BOSS_ARENA.y);
      if (dStart > 165 && (dBoss > BOSS_ARENA.r + 35 || Math.abs(dBoss - BOSS_ARENA.r) < 18)) break;
    }
    world.props.push({ kind: pKind, x: px, y: py, w: spec.w, h: spec.h, colR: spec.colR });
  }

  /* 沿左下石路→中段環路→右上競技場分布 4 大怪包（嚴格對齊地面插畫道路與圓環！） */
  const packCenters = [
    { x: 485,  y: 865 },
    { x: 835,  y: 615 },
    { x: 660,  y: 470 },
    { x: 1185, y: 395 },
  ];

  let monIdSeq = 1;
  for (let pIdx = 0; pIdx < packCenters.length; pIdx++) {
    const c = packCenters[pIdx];
    const count = irnd(9, 11);
    for (let i = 0; i < count; i++) {
      const tDef = pick(mDef.monsters);
      const isElite = i === 0 && (pIdx >= 1 || Math.random() < 0.65);
      const hpScale = mDef.hpMul * (1 + (S.mapLoop - 1) * 0.14) * (isElite ? 3.2 : 1);
      const maxHp = Math.round(tDef.hp * hpScale);
      const shield = isElite && S.mapTier === 3 ? Math.round(maxHp * 0.25) : 0;
      world.monsters.push({
        id: monIdSeq++,
        name: isElite ? `精英·${tDef.name}` : tDef.name,
        spr: tDef.spr,
        isElite,
        isBoss: false,
        x: clamp(c.x + rnd(-145, 145), 90, WORLD_W - 90),
        y: clamp(c.y + rnd(-115, 115), 100, WORLD_H - 90),
        r: isElite ? 28 : 21,
        scale: isElite ? 1.28 : 1.0,
        hp: maxHp,
        maxHp,
        shield,
        maxShield: shield,
        dmg: Math.round(tDef.dmg * mDef.dmgMul * (isElite ? 1.45 : 1)),
        speed: tDef.speed * (isElite ? 1.08 : 1),
        weight: tDef.weight * (isElite ? 1.7 : 1),
        face: -1,
        animT: rnd(0, 5),
        atkCd: rnd(0.4, 1.2),
        atkAnim: 0,
        hitFlash: 0,
        stunT: 0,
        slowT: 0,
        slowPct: 0,
        poisonT: 0,
        poisonDps: 0,
        kbX: 0,
        kbY: 0,
      });
    }
  }

  /* 右上競技場生成專屬巨型 24 格／生態 Boss */
  const bDef = mDef.boss;
  const bossMaxHp = Math.round(bDef.hp * mDef.hpMul * (1 + (S.mapLoop - 1) * 0.18));
  const bossShield = bDef.shieldPct ? Math.round(bossMaxHp * bDef.shieldPct) : 0;
  const bossEnt = {
    id: monIdSeq++,
    name: bDef.name,
    spr: bDef.spr,
    isElite: true,
    isBoss: true,
    x: BOSS_ARENA.x,
    y: BOSS_ARENA.y,
    r: 44,
    scale: bDef.scale || 1.65,
    hp: bossMaxHp,
    maxHp: bossMaxHp,
    shield: bossShield,
    maxShield: bossShield,
    dmg: Math.round(bDef.dmg * mDef.dmgMul),
    speed: bDef.speed,
    weight: 4.5,
    face: -1,
    animT: 0,
    atkCd: 1.4,
    atkAnim: 0,
    hitFlash: 0,
    stunT: 0,
    slowT: 0,
    slowPct: 0,
    poisonT: 0,
    poisonDps: 0,
    kbX: 0,
    kbY: 0,
  };
  world.boss = bossEnt;
  world.monsters.push(bossEnt);
}

/* Method-A Prop 底座碰撞推開 */
function resolvePropCollision(ent, entR = 16) {
  for (const p of world.props) {
    const dx = ent.x - p.x;
    const dy = ent.y - p.y;
    const minD = p.colR + entR;
    const d = Math.hypot(dx, dy);
    if (d > 0.001 && d < minD) {
      const push = minD - d;
      ent.x += (dx / d) * push;
      ent.y += (dy / d) * push;
    }
  }
  ent.x = clamp(ent.x, 55, WORLD_W - 55);
  ent.y = clamp(ent.y, 75, WORLD_H - 55);
}

function findNearestEnemy(x, y, maxRange = Infinity, excludeSet = null) {
  let best = null;
  let bestD = maxRange;
  for (const m of world.monsters) {
    if (m.hp <= 0) continue;
    if (excludeSet && excludeSet.has(m.id)) continue;
    const d = Math.hypot(m.x - x, m.y - y);
    if (d < bestD) {
      bestD = d;
      best = m;
    }
  }
  return best;
}

/* 觸發施放鈎 castTriggered()：無前搖、零耗魔、唔入冷卻、唔改角色狀態機、深度上限 1 防無限循環 */
export function castTriggered(inst, originX, originY, targetEnt = null, dmgScale = 1.0, triggerDepth = 1) {
  if (!inst || triggerDepth > 1) return;
  executeSkillPayload(inst, originX, originY, targetEnt, {
    isTriggered: true,
    dmgScale,
    triggerDepth,
  });
}

/* 玩家主動／引導觸發施放入口 */
export function tryActivateSkill(inst) {
  if (!inst || heroEnt.state === 'Dead') return false;

  /* 引導技能採開關制 */
  if (inst.isChannel) {
    if (heroEnt.channelInst && heroEnt.channelInst.id === inst.id) {
      stopChanneling();
      return true;
    }
    if (heroEnt.mp < inst.chanCost) return false;
    heroEnt.casting = null;
    heroEnt.channelInst = inst;
    heroEnt.channelTickT = 0.05;
    heroEnt.channelDur = 0;
    heroEnt.shadowBootT = 0;
    return true;
  }

  /* 一般主動技能檢查冷卻與前搖中 */
  const cdLeft = world.cooldowns.get(inst.id) || 0;
  if (cdLeft > 0) return false;
  if (heroEnt.casting && heroEnt.casting.phase === 'wind') return false;

  const freeBySilent = heroEnt.silentReady && !inst.isChannel;
  const needMp = freeBySilent ? 0 : inst.manaCost;
  if (heroEnt.mp < needMp) return false;

  if (heroEnt.channelInst) stopChanneling();

  heroEnt.mp -= needMp;
  spendMpHook(needMp);

  const tgt = findNearestEnemy(heroEnt.x, heroEnt.y, Math.max(inst.radius + 90, 360));
  const tx = tgt ? tgt.x : heroEnt.x + heroEnt.face * 150;
  const ty = tgt ? tgt.y : heroEnt.y;
  if (tgt) heroEnt.face = tgt.x >= heroEnt.x ? 1 : -1;

  heroEnt.casting = {
    inst,
    phase: 'wind',
    t: 0,
    dur: inst.windup,
    tx,
    ty,
    paidMp: needMp,
    usedSilent: freeBySilent,
  };
  if (freeBySilent) heroEnt.silentReady = false;
  return true;
}

function stopChanneling() {
  if (heroEnt.channelInst) {
    if (world.compiled?.charStats.hasLeg('leg_silentcore') && heroEnt.channelDur >= 2.0) {
      heroEnt.silentReady = true;
      spawnFloatText(heroEnt.x, heroEnt.y - 54, '✨ 靜默蓄勢就緒！', '#a46bff', 13, false);
    }
  }
  heroEnt.channelInst = null;
  heroEnt.channelDur = 0;
}

function spendMpHook(amount) {
  if (amount <= 0 || !world.compiled?.charStats.hasLeg('leg_arcanerobe')) return;
  if (heroEnt.arcaneSurgeT > 0) return;
  heroEnt.arcaneMpSpent += amount;
  if (heroEnt.arcaneMpSpent >= 50) {
    heroEnt.arcaneMpSpent = 0;
    heroEnt.arcaneSurgeT = 4.0;
    spawnFloatText(heroEnt.x, heroEnt.y - 58, '🔮 奧術湧動 (+20% More)', '#6cb8ff', 13.5, false);
  }
}

/* 執行技能實際效果（前搖完成嗰一格或 castTriggered 即時呼叫） */
function executeSkillPayload(inst, ox, oy, forcedTarget = null, opts = {}) {
  const cs = world.compiled.charStats;
  const sk = inst.skill;
  const triggerDepth = opts.triggerDepth || 0;
  let moreMul = opts.dmgScale || 1.0;

  if (!opts.isTriggered) {
    inst.castCounter = (inst.castCounter || 0) + 1;
    if (inst.hasCharge4 && inst.castCounter % 4 === 0) {
      moreMul *= 2.4;
      spawnFloatText(ox, oy - 56, '💥 蓄力大爆發！', '#ffd166', 15, true);
    }
    if (opts.usedSilent) moreMul *= 1.4;
    if (heroEnt.galeReady && cs.hasLeg('leg_galewings')) {
      moreMul *= 1.25;
      heroEnt.galeReady = false;
    }
    if (heroEnt.arcaneSurgeT > 0 && inst.tags.includes('Spell')) {
      moreMul *= 1.2;
    }
    if (cs.hasLeg('leg_twinring')) {
      if (inst.tags.includes('Fire') && heroEnt.twinBuff === 'Fire') {
        moreMul *= 1.35;
        heroEnt.twinBuff = null;
      } else if (inst.tags.includes('Cold') && heroEnt.twinBuff === 'Cold') {
        moreMul *= 1.35;
        heroEnt.twinBuff = null;
      }
      if (inst.tags.includes('Fire')) heroEnt.twinBuff = 'Cold';
      else if (inst.tags.includes('Cold')) heroEnt.twinBuff = 'Fire';
    }
    if (cs.hasLeg('leg_auroragloves')) {
      const phaseElem = ['Fire', 'Cold', 'Lightning'][world.auroraPhase % 3];
      if (inst.tags.includes(phaseElem)) moreMul *= 1.2;
    }

    /* 輔助／傳奇施放附帶效果 */
    if (inst.hasEcho && Math.random() < 0.24) {
      setTimeout(() => {
        if (heroEnt.state !== 'Dead') castTriggered(inst, heroEnt.x, heroEnt.y, null, 0.85, 1);
      }, 130);
    }
    if (inst.hasMultistrike || (HEROES[S.hero]?.spr === 'swordswoman' && Math.random() < 0.18)) {
      setTimeout(() => {
        if (heroEnt.state !== 'Dead') castTriggered(inst, heroEnt.x, heroEnt.y, null, 0.65, 1);
      }, 110);
    }
    if (inst.hasNovaProc && Math.random() < 0.25) {
      spawnVfx('frostring', ox, oy, 115, 0.4, 'disc', false);
      damageArea(ox, oy, 115, inst, moreMul * 0.65, triggerDepth + 1);
    }
    if (inst.hasSwordProc && Math.random() < 0.3) {
      const swInst = compileSkillInstance('swords', [], cs);
      castTriggered(swInst, ox, oy, null, 0.7, 1);
    }
    if (inst.hasPetRes) {
      heroEnt.petAtkT = 0.02;
    }
    /* 奧術稜鏡：每第 3 招法術折射重施 */
    if (cs.hasLeg('leg_arcaneprism') && inst.tags.includes('Spell')) {
      heroEnt.prismSpellCount++;
      if (heroEnt.prismSpellCount >= 3) {
        heroEnt.prismSpellCount = 0;
        setTimeout(() => {
          if (heroEnt.state !== 'Dead') castTriggered(inst, heroEnt.x, heroEnt.y, null, 0.5, 1);
        }, 150);
      }
    }
    /* 同心戒指：結契拍檔協同追擊 */
    if (cs.hasLeg('leg_bondring')) {
      const chance = S.bondId ? 0.35 : 0.2;
      if (Math.random() < chance) {
        setTimeout(() => {
          if (heroEnt.state !== 'Dead') castTriggered(inst, heroEnt.x, heroEnt.y, null, 0.55, 1);
        }, 140);
      }
    }
  }

  const tgt = forcedTarget && forcedTarget.hp > 0
    ? forcedTarget
    : findNearestEnemy(ox, oy, Math.max(inst.radius + 140, 380));

  /* 1. 連鎖電弧類（雷霆連鎖／電弧閃電鏈） */
  if (sk.plane === 'beam') {
    if (!tgt) return;
    let totalChains = inst.chains;
    if (!opts.isTriggered && cs.hasLeg('leg_conductbelt') && heroEnt.staticStacks > 0) {
      totalChains += heroEnt.staticStacks;
      heroEnt.staticStacks = 0;
    }
    fireChainLightning(inst, ox, oy, tgt, totalChains, moreMul, triggerDepth);
    return;
  }

  /* 2. 刀刃漩渦環繞飛刀 */
  if (sk.blades) {
    spawnVfx(sk.vfx, ox, oy, inst.radius, 0.5, 'disc', true);
    world.orbitBlades = [];
    for (let i = 0; i < sk.blades; i++) {
      world.orbitBlades.push({
        angle: (Math.PI * 2 * i) / sk.blades,
        r: inst.radius,
        t: 0,
        dur: sk.orbitDur || 4.0,
        tickCd: 0,
        inst,
        moreMul,
      });
    }
    return;
  }

  /* 3. 閃爍打擊瞬移連斬 */
  if (sk.jumps) {
    let curTgt = tgt;
    const hitIds = new Set();
    const jumps = Math.min(sk.jumps, world.monsters.length);
    for (let j = 0; j < jumps; j++) {
      if (!curTgt) break;
      hitIds.add(curTgt.id);
      heroEnt.x = clamp(curTgt.x + rnd(-26, 26), 65, WORLD_W - 65);
      heroEnt.y = clamp(curTgt.y + rnd(-18, 18), 80, WORLD_H - 65);
      spawnVfx('slashwave', heroEnt.x, heroEnt.y, 78, 0.28, 'disc', true);
      dealSkillDamage(curTgt, inst, moreMul, triggerDepth);
      curTgt = findNearestEnemy(heroEnt.x, heroEnt.y, 260, hitIds);
    }
    return;
  }

  /* 4. 天降地面類（隕石火雨／毒雨） */
  if (sk.key === 'meteor' || sk.key === 'toxicrain') {
    const count = inst.projCount;
    for (let i = 0; i < count; i++) {
      const baseT = tgt || { x: ox + heroEnt.face * 130, y: oy };
      const gx = clamp(baseT.x + rnd(-65, 65), 70, WORLD_W - 70);
      const gy = clamp(baseT.y + rnd(-55, 55), 85, WORLD_H - 70);
      spawnVfx(sk.vfx, gx, gy, inst.aoeR, 0.52, sk.plane, false);
      damageArea(gx, gy, inst.aoeR, inst, moreMul, triggerDepth);
      if (sk.groundDur || inst.hasGroundProc) {
        spawnGroundZone(gx, gy, inst.aoeR * 0.9, sk.groundDur || 3.0, inst, moreMul * 0.42);
      }
    }
    return;
  }

  /* 5. 投射物類（寒冰彈／烈焰爆彈／幻影飛刃／飛劍陣／電火花／龍捲箭雨） */
  if (sk.proj) {
    let count = inst.projCount;
    let bowMul = 1.0;
    let forceFan = false;
    if (!opts.isTriggered && cs.hasLeg('leg_thousandbow')) {
      heroEnt.thousandBowCount++;
      if (heroEnt.thousandBowCount % 5 === 0) {
        forceFan = true;
        spawnFloatText(ox, oy - 54, '🏹 千羽滿弓齊射！', '#ffd166', 13.5, false);
      } else {
        bowMul = 0.85;
      }
    }

    const baseAng = tgt ? Math.atan2(tgt.y - oy, tgt.x - ox) : (heroEnt.face >= 0 ? 0 : Math.PI);
    const speedBoost = S.talents.g_key ? 1.3 : 1.0;
    const pSpeed = (sk.projSpeed || 370) * speedBoost;

    for (let i = 0; i < count; i++) {
      let ang = baseAng;
      if (inst.isNova) {
        ang = (Math.PI * 2 * i) / count;
      } else if (count > 1) {
        const spread = forceFan ? 0.95 : (sk.fanSpread || 0.48);
        ang = baseAng - spread / 2 + (spread * i) / (count - 1);
      }
      world.projectiles.push({
        x: ox,
        y: oy - 16,
        vx: Math.cos(ang) * pSpeed,
        vy: Math.sin(ang) * pSpeed,
        speed: pSpeed,
        traveled: 0,
        maxDist: Math.max(240, inst.radius),
        pierceLeft: inst.pierce,
        chainsLeft: inst.chains,
        canFork: inst.hasFork,
        canReturn: cs.hasLeg('leg_returnquiver'),
        returning: false,
        homing: !!sk.homing,
        bounces: sk.bounces ? inst.chains : 0,
        aoeR: sk.aoeR ? inst.aoeR : 0,
        isStarNova: inst.isNova,
        hitSet: new Set(),
        inst,
        moreMul: moreMul * bowMul,
        triggerDepth,
      });
    }
    return;
  }

  /* 6. 近身／自身圓盤範圍類（無盡迴旋／風暴裂地斬／冰霜新星／旋風斬／烈焰光環／屍爆） */
  const cx = sk.key === 'detonate' && tgt ? tgt.x : ox;
  const cy = sk.key === 'detonate' && tgt ? tgt.y : oy;
  const fxName = inst.elem === 'void' && sk.vfx === 'flamering' ? 'voidorb' : sk.vfx;
  spawnVfx(fxName, cx, cy, inst.radius, inst.isChannel ? 0.46 : 0.42, 'disc', !!sk.spin);
  damageArea(cx, cy, inst.radius, inst, moreMul, triggerDepth);
  if (inst.hasGroundProc) {
    spawnGroundZone(cx, cy, inst.radius * 0.85, 3.0, inst, moreMul * 0.35);
  }
}

/* 連鎖閃電傳導（支援《雷鳴護手》每次彈跳 +12% More + golden-arc 金色電弧，以及《風暴心臟》重訪 Boss） */
function fireChainLightning(inst, startX, startY, firstTgt, maxChains, baseMore, triggerDepth) {
  const cs = world.compiled.charStats;
  const hasThunderGloves = cs.hasLeg('leg_thundergloves');
  const allowRevisit = cs.hasLeg('leg_stormheart');

  const visitCount = new Map();
  let prevX = startX;
  let prevY = startY - 22;
  let cur = firstTgt;

  for (let hop = 0; hop <= maxChains; hop++) {
    if (!cur) break;
    const prevVisits = visitCount.get(cur.id) || 0;
    visitCount.set(cur.id, prevVisits + 1);

    let hopMore = baseMore;
    if (hasThunderGloves && hop > 0) {
      hopMore *= 1 + 0.12 * hop;
    }
    if (prevVisits > 0) {
      hopMore *= Math.pow(0.7, prevVisits);
    }

    world.beams.push({
      x1: prevX,
      y1: prevY,
      x2: cur.x,
      y2: cur.y - 22,
      golden: hasThunderGloves,
      color: hasThunderGloves ? '#ffd43b' : inst.elemColor,
      t: 0,
      dur: 0.24,
    });

    dealSkillDamage(cur, inst, hopMore, triggerDepth);
    prevX = cur.x;
    prevY = cur.y - 22;

    /* 尋找下一跳目標 */
    let next = null;
    let bestD = 230;
    for (const m of world.monsters) {
      if (m.hp <= 0 || m.id === cur.id) continue;
      const v = visitCount.get(m.id) || 0;
      if (!allowRevisit && v > 0) continue;
      if (allowRevisit && v >= 3) continue;
      const d = Math.hypot(m.x - cur.x, m.y - cur.y);
      if (d < bestD) {
        bestD = d;
        next = m;
      }
    }
    /* 若附近得返 Boss 一隻且有風暴心臟，容許同附近石柱折射彈返 Boss */
    if (!next && allowRevisit && firstTgt.hp > 0 && (visitCount.get(firstTgt.id) || 0) < 3) {
      prevX = firstTgt.x + rnd(-75, 75);
      prevY = firstTgt.y + rnd(-55, 55);
      next = firstTgt;
    }
    cur = next;
  }
}

function spawnGroundZone(x, y, r, dur, inst, tickMore, isMolten = false) {
  if (world.groundZones.length > 18) world.groundZones.shift();
  world.groundZones.push({
    x, y, r, t: 0, dur, tickT: 0.35, inst, tickMore, isMolten,
    elem: isMolten ? 'fire' : inst.elem,
  });
}

function damageArea(cx, cy, radius, inst, moreMul, triggerDepth) {
  for (const m of world.monsters) {
    if (m.hp <= 0) continue;
    if (Math.hypot(m.x - cx, m.y - cy) <= radius + m.r * 0.65) {
      dealSkillDamage(m, inst, moreMul, triggerDepth);
    }
  }
}

/* 單次傷害結算（嚴格經管線區間＋暴擊＋28 傳奇命中／暴擊／擊殺觸發） */
function dealSkillDamage(target, inst, extraMore = 1.0, triggerDepth = 0) {
  if (!target || target.hp <= 0) return;
  const cs = world.compiled.charStats;

  let raw = rnd(inst.dmgMin, inst.dmgMax) * extraMore;

  /* 近戰傳奇動態 More 加成：裂顱者之盔、決鬥者之戒 */
  if (inst.tags.includes('Melee')) {
    if (cs.hasLeg('leg_skullhelm') && heroEnt.skullStacks > 0) {
      raw *= 1 + 0.04 * heroEnt.skullStacks;
    }
    if (cs.hasLeg('leg_duelistring')) {
      const nearby = world.monsters.filter((m) => m.hp > 0 && Math.hypot(m.x - heroEnt.x, m.y - heroEnt.y) < 210).length;
      if (nearby <= 1) raw *= 1.25;
      else if (nearby < 5) raw *= 1 + 0.25 * ((5 - nearby) / 4);
    }
  }

  const isCrit = Math.random() * 100 < inst.critChance;
  if (isCrit) raw *= inst.critMult;

  /* 血誓腰帶：近戰暴擊燃燒 1% 最大生命換 +30% More */
  if (isCrit && inst.tags.includes('Melee') && cs.hasLeg('leg_bloodbelt')) {
    if (heroEnt.hp > heroEnt.maxHp * 0.15 && checkAndUseIcd('leg_bloodbelt', 0.5)) {
      heroEnt.hp -= heroEnt.maxHp * 0.01;
      raw *= 1.3;
    }
  }

  const finalDmg = Math.max(1, Math.round(raw));

  /* 扣護盾先、再扣血 */
  if (target.shield > 0) {
    const sDmg = Math.min(target.shield, finalDmg);
    target.shield -= sDmg;
    const rem = finalDmg - sDmg;
    if (rem > 0) target.hp -= rem;
  } else {
    target.hp -= finalDmg;
  }

  /* 吸血回復 */
  if (inst.leech > 0) {
    heroEnt.hp = Math.min(heroEnt.maxHp, heroEnt.hp + finalDmg * inst.leech);
  }

  /* 異常狀態（若無元素聚能封印） */
  if (!inst.noAilment) {
    if (inst.skill.slow || inst.elem === 'ice') {
      target.slowT = 2.0;
      target.slowPct = inst.skill.slow || 0.3;
    }
    if (inst.skill.poison || inst.elem === 'poison') {
      target.poisonT = 3.0;
      target.poisonDps = Math.max(target.poisonDps, finalDmg * 0.32);
    }
  }

  /* 打擊感：閃白、體重擊退、0.12 秒硬直、屬性命中爆效、暴擊金色跳字 */
  target.hitFlash = 0.13;
  if (!target.isBoss) target.stunT = Math.max(target.stunT, 0.11);
  const ang = Math.atan2(target.y - heroEnt.y, target.x - heroEnt.x);
  const kbForce = (isCrit ? 125 : 75) / Math.max(0.5, target.weight || 1);
  target.kbX += Math.cos(ang) * kbForce;
  target.kbY += Math.sin(ang) * kbForce;

  spawnHitSpark(inst.elem, target.x, target.y, finalDmg, isCrit);
  playHit(isCrit);
  spawnFloatText(
    target.x,
    target.y - (target.isBoss ? 58 : 34),
    isCrit ? `💥${fmt(finalDmg)}` : `${fmt(finalDmg)}`,
    isCrit ? '#ffd43b' : inst.elemColor,
    isCrit ? 18 : 13.5,
    isCrit
  );

  /* ---- 暴擊觸發引擎（深度 <= 0 先觸發，嚴防自我無限循環！） ---- */
  if (isCrit && triggerDepth === 0) {
    if (inst.hasCritBoom) {
      spawnVfx('explosion', target.x, target.y, 70, 0.32, 'disc', false);
      damageArea(target.x, target.y, 70, inst, 0.35, 1);
    }

    if (inst.tags.includes('Melee')) {
      if (cs.hasLeg('leg_skullhelm')) {
        heroEnt.skullStacks = Math.min(5, heroEnt.skullStacks + 1);
        heroEnt.skullT = 4.0;
      }

      /* 《暴君之劍》逐把裝備實例獨立 ICD 觸發劍內所有［冰冷、法術］！ */
      for (const eq of cs.equippedLegs) {
        if (eq.key !== 'leg_tyrant') continue;
        const trigList = world.compiled.itemTriggerSkills.get(eq.item.id);
        if (!trigList || trigList.length === 0) continue;
        if (checkAndUseIcd(`tyrant_${eq.item.id}`, 0.25)) {
          for (const tInst of trigList) {
            castTriggered(tInst, heroEnt.x, heroEnt.y, target, 1.0, 1);
          }
        }
      }
    }

    /* 《虛空之眼》暴擊開虛空裂隙 */
    if (cs.hasLeg('leg_voideye') && checkAndUseIcd('leg_voideye', 2.0)) {
      const voidInst = compileSkillInstance('frostnova', [], cs);
      voidInst.elem = 'void';
      voidInst.elemColor = ELEM.void.color;
      spawnVfx('voidorb', target.x, target.y, 92, 0.6, 'disc', true);
      spawnGroundZone(target.x, target.y, 90, 2.0, voidInst, 0.45);
    }
  }

  /* 死亡判定與爆寶 */
  if (target.hp <= 0) {
    onMonsterKilled(target, inst, triggerDepth);
  }
}

function onMonsterKilled(mon, killerInst, triggerDepth) {
  mon.hp = 0;
  S.kills++;
  S.bondCharge = Math.min(100, S.bondCharge + (mon.isBoss ? 25 : mon.isElite ? 4 : 1.2));

  /* 夜璃（虛空法師）擊殺回魔特性 */
  if (HEROES[S.hero]?.spr === 'voidmage') {
    heroEnt.mp = Math.min(heroEnt.maxMp, heroEnt.mp + 2.5);
  }

  const cs = world.compiled.charStats;

  /* 《灰燼之心》擊殺暗影爆破（死者最大生命 15% 虛空範圍傷） */
  if (cs.hasLeg('leg_ashheart') && triggerDepth === 0) {
    const boomDmg = Math.max(8, Math.round(mon.maxHp * 0.15));
    spawnVfx('shadoworb', mon.x, mon.y, 96, 0.42, 'disc', false);
    for (const other of world.monsters) {
      if (other.hp <= 0 || other.id === mon.id) continue;
      if (Math.hypot(other.x - mon.x, other.y - mon.y) <= 98) {
        other.hp -= boomDmg;
        spawnHitSpark('void', other.x, other.y, boomDmg, false);
        spawnFloatText(other.x, other.y - 30, `${fmt(boomDmg)}`, '#b884ff', 12.5, false);
        if (other.hp <= 0) onMonsterKilled(other, killerInst, 1);
      }
    }
  }

  /* 《屍爆》連鎖爆屍 */
  if (killerInst?.skill.corpsePct && triggerDepth === 0) {
    const cDmg = Math.round(mon.maxHp * killerInst.skill.corpsePct);
    spawnVfx('explosion', mon.x, mon.y, 92, 0.38, 'disc', false);
    for (const other of world.monsters) {
      if (other.hp <= 0 || other.id === mon.id) continue;
      if (Math.hypot(other.x - mon.x, other.y - mon.y) <= 95) {
        other.hp -= cDmg;
        if (other.hp <= 0) onMonsterKilled(other, killerInst, 1);
      }
    }
  }

  /* 《瘟疫面具》中毒敵人死亡爆毒雲（唔自我連鎖） */
  if (cs.hasLeg('leg_plaguemask') && mon.poisonT > 0 && triggerDepth === 0) {
    const pInst = compileSkillInstance('toxicrain', [], cs);
    spawnVfx('poison', mon.x, mon.y, 85, 0.55, 'disc', false);
    spawnGroundZone(mon.x, mon.y, 82, 2.0, pInst, 0.4);
  }

  /* 死亡漸隱演出 */
  world.dyingMonsters.push({
    spr: mon.spr, x: mon.x, y: mon.y, scale: mon.scale, face: mon.face, t: 0, dur: 0.55,
  });

  /* 經驗與金幣結算 */
  const mDef = MAPS[S.mapTier];
  const xpGain = Math.round((mon.isBoss ? 140 : mon.isElite ? 28 : 8) * mDef.xpMul);
  grantXp(xpGain);

  const goldAmt = Math.round(irnd(4, 9) * mDef.goldMul * cs.goldMul * (mon.isBoss ? 14 : mon.isElite ? 3.5 : 1));
  S.gold += goldAmt;

  /* 噴出戰利品弧線與第 6 階段光柱 */
  spawnMonsterDrops(mon);

  if (mon.isBoss) {
    addScreenShake(5, 0.24);
    S.highestTierCleared = Math.max(S.highestTierCleared, Math.min(6, S.mapTier + 1));
    world.portal = {
      x: clamp(mon.x + 65, 140, WORLD_W - 120),
      y: clamp(mon.y + 35, 140, WORLD_H - 120),
      t: 0,
    };
    spawnFloatText(mon.x, mon.y - 72, '🌀 裂隙傳送門開啟！', '#23d19c', 16, true);
    saveGame();
  }
}

function grantXp(amount) {
  S.xp += amount;
  let leveled = false;
  while (S.xp >= xpNeeded(S.lv)) {
    S.xp -= xpNeeded(S.lv);
    S.lv++;
    leveled = true;
  }
  if (leveled) {
    recompileBuild();
    heroEnt.hp = heroEnt.maxHp;
    heroEnt.mp = heroEnt.maxMp;
    playLevelUp();
    spawnFloatText(heroEnt.x, heroEnt.y - 68, `🎉 升至 Lv.${S.lv}！（天賦點 +1）`, '#ffd43b', 16, true);
    saveGame();
  }
}

/* 第 6 階段：戰利品弧線噴出＋五級掉寶光柱 */
function spawnMonsterDrops(mon) {
  const dropRoll = mon.isBoss ? 3 : mon.isElite ? (Math.random() < 0.75 ? 1 : 0) : (Math.random() < 0.2 ? 1 : 0);

  for (let i = 0; i < dropRoll; i++) {
    let forceRar = null;
    if (mon.isBoss && i === 0) {
      forceRar = Math.random() < 0.42 ? 3 : 2;
    }
    const item = generateRandomItem(S.mapTier, forceRar);
    pushGroundLoot({
      kind: 'item',
      rarity: item.rarity,
      label: item.rarity === 3 ? `★ ${item.name}` : item.name,
      item,
      x: mon.x,
      y: mon.y,
    });
    if (item.rarity === 3) {
      playLegendaryDrop();
      if (world.callbacks.onToast) world.callbacks.onToast(`🔶 傳奇降臨：《${item.name}》！`, true);
      if (world.callbacks.onChatSys) world.callbacks.onChatSys(`🌟 恭喜！你喺 ${MAPS[S.mapTier].name} 刷出傳奇《${item.name}》！`);
    } else if (item.rarity === 2) {
      playRareDrop();
    }
  }

  /* Boss 必跌 3 塊傳奇碎片＋通貨掉落 */
  if (mon.isBoss) {
    pushGroundLoot({
      kind: 'shard',
      rarity: 3,
      amount: 3,
      label: '傳奇碎片 ×3',
      x: mon.x + rnd(-25, 25),
      y: mon.y + rnd(-15, 15),
    });
  }
  if (mon.isBoss || (mon.isElite && Math.random() < 0.45)) {
    const isChaos = Math.random() < 0.45;
    pushGroundLoot({
      kind: isChaos ? 'chaos' : 'transmute',
      rarity: 2,
      amount: 1,
      label: isChaos ? '混亂寶珠 ×1' : '變異結晶 ×1',
      x: mon.x + rnd(-20, 20),
      y: mon.y + rnd(-20, 20),
    });
  }
}

function pushGroundLoot(entry) {
  const ang = rnd(0, Math.PI * 2);
  const dist = rnd(28, 72);
  world.loots.push({
    ...entry,
    id: Math.random().toString(36).slice(2),
    sx: entry.x,
    sy: entry.y,
    tx: clamp(entry.x + Math.cos(ang) * dist, 75, WORLD_W - 75),
    ty: clamp(entry.y + Math.sin(ang) * dist, 90, WORLD_H - 75),
    x: entry.x,
    y: entry.y,
    arcT: 0,
    arcDur: 0.36,
    age: 0,
    screenLabelRect: null,
  });
  if (world.loots.length > 40) {
    pickupLoot(world.loots[0], true);
  }
}

export function pickupLoot(loot, silent = false) {
  const idx = world.loots.indexOf(loot);
  if (idx >= 0) world.loots.splice(idx, 1);

  if (loot.kind === 'shard') {
    S.legShard += loot.amount || 1;
    if (!silent) spawnFloatText(loot.x, loot.y - 24, `+${loot.amount} 傳奇碎片`, '#ff9843', 13);
  } else if (loot.kind === 'chaos') {
    S.chaos += loot.amount || 1;
    if (!silent) spawnFloatText(loot.x, loot.y - 24, '+1 混亂寶珠', '#23d19c', 13);
  } else if (loot.kind === 'transmute') {
    S.transmute += loot.amount || 1;
    if (!silent) spawnFloatText(loot.x, loot.y - 24, '+1 變異結晶', '#6cb8ff', 13);
  } else if (loot.kind === 'item' && loot.item) {
    if (S.autoSmeltWhiteBlue && loot.item.rarity <= 1) {
      S.essence += 1;
      if (!silent) spawnFloatText(loot.x, loot.y - 20, '自動熔煉 +1精華', '#a3b2bc', 11.5);
    } else {
      S.bag.unshift(loot.item);
      if (S.bag.length > 90) S.bag.pop();
      S.newLootCount++;
      if (!silent && loot.item.rarity >= 2 && world.callbacks.onToast && loot.item.rarity !== 3) {
        world.callbacks.onToast(`執到 ${loot.item.name}`, false);
      }
    }
  }
}

/* 英雄受傷（含阿嶽反傷、荊棘壁壘、不屈重甲護盾、影縫斗篷脫險、分擔胸甲寵物擋死） */
function damageHero(rawDmg, attacker) {
  if (heroEnt.state === 'Dead') return;
  const cs = world.compiled.charStats;

  let oathMul = 1.0;
  if (cs.hasLeg('leg_oathring') && heroEnt.oathStacks > 0) {
    oathMul = Math.pow(0.97, heroEnt.oathStacks);
  }

  let dmg = Math.max(1, Math.round(rawDmg * cs.dmgTakenMul * oathMul));

  if (heroEnt.shield > 0) {
    const absorbed = Math.min(heroEnt.shield, dmg);
    heroEnt.shield -= absorbed;
    dmg -= absorbed;
  }
  heroEnt.hp -= dmg;
  heroEnt.hitT = 0.22;

  /* 反傷：阿嶽特性 或 《荊棘壁壘》 */
  if (attacker && attacker.hp > 0) {
    let thorns = 0;
    if (HEROES[S.hero]?.spr === 'knight') thorns += rawDmg * 0.3;
    if (cs.hasLeg('leg_thornshield') && checkAndUseIcd('leg_thornshield', 0.25)) {
      thorns += Math.min(heroEnt.maxHp * 0.08, rawDmg * 0.35);
    }
    if (thorns > 0) {
      const tVal = Math.max(2, Math.round(thorns));
      for (const m of world.monsters) {
        if (m.hp > 0 && Math.hypot(m.x - heroEnt.x, m.y - heroEnt.y) < 115) {
          m.hp -= tVal;
          spawnFloatText(m.x, m.y - 28, `反傷 ${tVal}`, '#e8a33d', 11.5);
          if (m.hp <= 0) onMonsterKilled(m, null, 1);
        }
      }
    }
  }

  /* 《影縫斗篷》跌穿 35% 自動影步留殘影 */
  if (heroEnt.hp > 0 && heroEnt.hp < heroEnt.maxHp * 0.35 && cs.hasLeg('leg_shadowcloak') && checkAndUseIcd('leg_shadowcloak', 12.0)) {
    world.decoy = { x: heroEnt.x, y: heroEnt.y, t: 0, dur: 2.2 };
    heroEnt.x = clamp(heroEnt.x - heroEnt.face * 115, 70, WORLD_W - 70);
    spawnVfx('voidorb', world.decoy.x, world.decoy.y, 75, 0.5, 'disc', true);
    spawnFloatText(heroEnt.x, heroEnt.y - 54, '🌑 影縫瞬步脫險！', '#b884ff', 13.5);
  }

  /* 《不屈重甲》跌穿 30% 開啟 22% 最大生命護盾 */
  if (heroEnt.hp > 0 && heroEnt.hp < heroEnt.maxHp * 0.3 && cs.hasLeg('leg_unyielding') && checkAndUseIcd('leg_unyielding', 20.0)) {
    heroEnt.shield = Math.round(heroEnt.maxHp * 0.22);
    heroEnt.shieldT = 5.0;
    spawnFloatText(heroEnt.x, heroEnt.y - 58, `🛡️ 不屈護盾 +${heroEnt.shield}`, '#ffd166', 14);
  }

  /* 致命一擊保護：《分擔胸甲》寵物替死 或 進入復活倒數 */
  if (heroEnt.hp <= 0) {
    if (cs.hasLeg('leg_shareplate') && checkAndUseIcd('leg_shareplate', 30.0)) {
      heroEnt.hp = Math.round(heroEnt.maxHp * 0.4);
      spawnFloatText(heroEnt.x, heroEnt.y - 60, '🐾 寵物替你擋下致命一擊！', '#ff8ac2', 14.5, true);
      return;
    }

    /* 前搖期間死亡：退還已扣 MP、唔入冷卻！ */
    if (heroEnt.casting && heroEnt.casting.phase === 'wind') {
      heroEnt.mp = Math.min(heroEnt.maxMp, heroEnt.mp + (heroEnt.casting.paidMp || 0));
      heroEnt.casting = null;
    }
    stopChanneling();
    heroEnt.hp = 0;
    heroEnt.state = 'Dead';
    heroEnt.deadT = 2.2;
    spawnFloatText(heroEnt.x, heroEnt.y - 48, '💫 倒下重整中…', '#ff6b6b', 14);
  }
}

/* 結契合擊大招（由放置與擊殺充能滿 100% 施放） */
export function triggerBondUltimate() {
  if (!S.bondId || S.bondCharge < 100) return false;
  S.bondCharge = 0;
  const friend = FRIEND_MAP[S.bondId];
  const burstDmg = Math.round((world.compiled?.instances[0]?.avgDmg || 45) * 14);
  spawnVfx('rainbowburst', heroEnt.x, heroEnt.y, 260, 0.75, 'disc', false);
  addScreenShake(6, 0.28);
  for (const m of world.monsters) {
    if (m.hp <= 0) continue;
    if (Math.hypot(m.x - heroEnt.x, m.y - heroEnt.y) <= 320) {
      m.hp -= burstDmg;
      spawnHitSpark('arcane', m.x, m.y, burstDmg, true);
      spawnFloatText(m.x, m.y - 45, `💞${fmt(burstDmg)}`, '#ff7aa8', 19, true);
      if (m.hp <= 0) onMonsterKilled(m, null, 1);
    }
  }
  heroEnt.hp = Math.min(heroEnt.maxHp, heroEnt.hp + Math.round(heroEnt.maxHp * 0.45));
  spawnFloatText(heroEnt.x, heroEnt.y - 72, `💞 與 ${friend?.name || '拍檔'} 合擊覺醒！`, '#ff7aa8', 16.5, true);
  return true;
}

/* 主戰鬥更新迴圈 */
export function updateWorld(dt) {
  if (!world.compiled) recompileBuild();
  if (world.pausedForModal) return;

  world.t += dt;
  const cs = world.compiled.charStats;
  const instances = world.compiled.instances;

  if (world.shakeT > 0) world.shakeT = Math.max(0, world.shakeT - dt);
  world.auroraTimer += dt;
  if (world.auroraTimer >= 4.0) {
    world.auroraTimer -= 4.0;
    world.auroraPhase = (world.auroraPhase + 1) % 3;
  }

  /* 技能冷卻倒數 */
  for (const [k, v] of world.cooldowns.entries()) {
    if (v > 0) world.cooldowns.set(k, Math.max(0, v - dt));
  }

  /* Buff 倒數 */
  if (heroEnt.skullT > 0) {
    heroEnt.skullT -= dt;
    if (heroEnt.skullT <= 0) heroEnt.skullStacks = 0;
  }
  if (heroEnt.shieldT > 0) {
    heroEnt.shieldT -= dt;
    if (heroEnt.shieldT <= 0) heroEnt.shield = 0;
  }
  if (heroEnt.arcaneSurgeT > 0) heroEnt.arcaneSurgeT = Math.max(0, heroEnt.arcaneSurgeT - dt);
  if (heroEnt.hitT > 0) heroEnt.hitT = Math.max(0, heroEnt.hitT - dt);
  heroEnt.animT += dt;

  /* 死亡復活處理 */
  if (heroEnt.state === 'Dead') {
    heroEnt.deadT -= dt;
    if (heroEnt.deadT <= 0) {
      heroEnt.state = 'Idle';
      heroEnt.hp = heroEnt.maxHp;
      heroEnt.mp = heroEnt.maxMp;
      spawnVfx('holyring', heroEnt.x, heroEnt.y, 90, 0.45, 'disc', false);
    }
    return;
  }

  /* 生命與魔力自然回復 */
  heroEnt.hp = Math.min(heroEnt.maxHp, heroEnt.hp + cs.lifeRegen * dt);
  heroEnt.mp = Math.min(heroEnt.maxMp, heroEnt.mp + cs.mpRegen * dt);

  /* 計算移動輸入（手動：搖桿＋WASD；全自動／半自動無搖桿時由 AI 尋路刷怪／執橙裝／入傳送門） */
  let moveX = world.joyVec.x;
  let moveY = world.joyVec.y;
  if (world.keys.w || world.keys.arrowup) moveY -= 1;
  if (world.keys.s || world.keys.arrowdown) moveY += 1;
  if (world.keys.a || world.keys.arrowleft) moveX -= 1;
  if (world.keys.d || world.keys.arrowright) moveX += 1;

  const hasManualInput = Math.hypot(moveX, moveY) > 0.12;
  const isAutoMove = S.controlMode === 'auto' || (S.controlMode === 'semi' && !hasManualInput);

  if (isAutoMove) {
    /* 優先順序：1. 執附近高價值裝備 → 2. 傳送門已開則入傳送門 → 3. 找最近怪群／Boss */
    const nearGoodLoot = world.loots.find(
      (l) => l.arcT >= l.arcDur && (l.rarity >= 2 || l.kind !== 'item' || !S.lootFilter) && Math.hypot(l.x - heroEnt.x, l.y - heroEnt.y) < 220
    );
    if (nearGoodLoot) {
      moveX = nearGoodLoot.x - heroEnt.x;
      moveY = nearGoodLoot.y - heroEnt.y;
    } else if (world.portal) {
      moveX = world.portal.x - heroEnt.x;
      moveY = world.portal.y - heroEnt.y;
    } else {
      const target = findNearestEnemy(heroEnt.x, heroEnt.y);
      if (target) {
        const primary = instances[0];
        const desiredDist = primary.tags.includes('Melee') || primary.skill.plane === 'disc'
          ? Math.max(48, primary.radius * 0.65)
          : Math.min(185, primary.radius * 0.68);
        const d = Math.hypot(target.x - heroEnt.x, target.y - heroEnt.y);
        if (d > desiredDist) {
          moveX = target.x - heroEnt.x;
          moveY = target.y - heroEnt.y;
        } else {
          moveX = 0;
          moveY = 0;
        }
      }
    }
  }

  /* 前搖與後搖更新（前搖不可移動取消，後搖一旦有移動輸入即取消收招！） */
  let canMove = true;
  if (heroEnt.casting) {
    heroEnt.casting.t += dt;
    if (heroEnt.casting.phase === 'wind') {
      canMove = false;
      if (heroEnt.casting.t >= heroEnt.casting.dur) {
        const c = heroEnt.casting;
        world.cooldowns.set(c.inst.id, c.inst.cd);
        executeSkillPayload(c.inst, heroEnt.x, heroEnt.y, null, { usedSilent: c.usedSilent });
        heroEnt.casting = {
          inst: c.inst,
          phase: 'rec',
          t: 0,
          dur: c.inst.recovery,
        };
      }
    } else if (heroEnt.casting.phase === 'rec') {
      if (Math.hypot(moveX, moveY) > 0.15 || heroEnt.casting.t >= heroEnt.casting.dur) {
        heroEnt.casting = null;
      } else {
        canMove = false;
      }
    }
  }

  /* 引導技能更新（手動模式停定唔會自動閂！只有再撳掣或 MP 燒乾先閂） */
  if (heroEnt.channelInst) {
    const ch = heroEnt.channelInst;
    heroEnt.channelDur += dt;
    heroEnt.channelTickT -= dt;
    if (heroEnt.channelTickT <= 0) {
      if (heroEnt.mp < ch.chanCost) {
        stopChanneling();
      } else {
        heroEnt.mp -= ch.chanCost;
        spendMpHook(ch.chanCost);
        heroEnt.channelTickT = 0.5 / clamp(ch.speedFactor, 0.7, 2.2);
        executeSkillPayload(ch, heroEnt.x, heroEnt.y);
      }
    }

    /* 《無形之靴》引導每 0.8 秒免費自動發射幻影飛刃 */
    if (heroEnt.channelInst && cs.hasLeg('leg_shadowboots')) {
      heroEnt.shadowBootT += dt;
      if (heroEnt.shadowBootT >= 0.8) {
        heroEnt.shadowBootT -= 0.8;
        const bladeInst = compileSkillInstance('phantomblades', [], cs);
        castTriggered(bladeInst, heroEnt.x, heroEnt.y, null, 1.0, 1);
      }
    }

    /* 《旋渦腰封》引導每秒拉怪聚攏 */
    if (heroEnt.channelInst && cs.hasLeg('leg_vortexbelt')) {
      heroEnt.vortexPullT += dt;
      if (heroEnt.vortexPullT >= 1.0) {
        heroEnt.vortexPullT -= 1.0;
        spawnVfx('vortex', heroEnt.x, heroEnt.y, 145, 0.35, 'disc', true);
        for (const m of world.monsters) {
          if (m.hp <= 0) continue;
          const d = Math.hypot(heroEnt.x - m.x, heroEnt.y - m.y);
          if (d > 24 && d < 210) {
            const pull = m.isBoss ? 18 : 42;
            m.x += ((heroEnt.x - m.x) / d) * pull;
            m.y += ((heroEnt.y - m.y) / d) * pull;
          }
        }
      }
    }
  }

  /* AI 自動施放邏輯（全自動模式 或 手動開啟「自動施放」） */
  if (S.controlMode === 'auto' || S.autoCast) {
    const nearEnemy = findNearestEnemy(heroEnt.x, heroEnt.y, 320);
    if (nearEnemy) {
      for (const inst of instances) {
        if (inst.isChannel) {
          if (!heroEnt.channelInst && heroEnt.mp >= inst.chanCost * 2 && Math.hypot(nearEnemy.x - heroEnt.x, nearEnemy.y - heroEnt.y) <= inst.radius + 35) {
            tryActivateSkill(inst);
            break;
          }
        } else if (!heroEnt.channelInst && !heroEnt.casting) {
          const cdLeft = world.cooldowns.get(inst.id) || 0;
          if (cdLeft <= 0 && heroEnt.mp >= inst.manaCost) {
            tryActivateSkill(inst);
            break;
          }
        }
      }
    } else if (heroEnt.channelInst && (S.controlMode === 'auto' || S.autoCast)) {
      /* 自動模式下周圍無怪先省魔收起引導；純手動絕不自動閂 */
      stopChanneling();
    }
  }

  /* 角色實際位移＋移動觸發傳奇（導電鎖鏈、疾風之翼、灰燼行者、守誓者之戒） */
  const mLen = Math.hypot(moveX, moveY);
  let movedDist = 0;
  if (canMove && mLen > 0.12) {
    let spd = cs.runSpeed;
    if (heroEnt.channelInst && !cs.hasLeg('leg_shadowboots')) {
      const baseSlow = heroEnt.channelInst.skill.chanSlow || 0.78;
      spd *= heroEnt.channelInst.moveCastBoost ? (1 + baseSlow) * 0.5 : baseSlow;
    }
    const step = spd * dt;
    const nx = (moveX / mLen) * step;
    const ny = (moveY / mLen) * step;
    heroEnt.x += nx;
    heroEnt.y += ny;
    if (Math.abs(nx) > 0.2) heroEnt.face = nx >= 0 ? 1 : -1;
    resolvePropCollision(heroEnt, 16);
    movedDist = step;
  }

  if (movedDist > 0) {
    heroEnt.oathStacks = Math.max(0, heroEnt.oathStacks - dt * 2.5);
    if (cs.hasLeg('leg_conductbelt')) {
      heroEnt.staticDist += movedDist;
      if (heroEnt.staticDist >= 160) {
        heroEnt.staticDist -= 160;
        heroEnt.staticStacks = Math.min(3, heroEnt.staticStacks + 1);
      }
    }
    if (cs.hasLeg('leg_galewings') && !heroEnt.galeReady) {
      heroEnt.galeDist += movedDist;
      if (heroEnt.galeDist >= 210) {
        heroEnt.galeDist = 0;
        heroEnt.galeReady = true;
      }
    }
    if (cs.hasLeg('leg_ashwalker')) {
      heroEnt.ashTrailDist += movedDist;
      if (heroEnt.ashTrailDist >= 64) {
        heroEnt.ashTrailDist = 0;
        const fireInst = compileSkillInstance('flameaura', [], cs);
        spawnGroundZone(heroEnt.x, heroEnt.y, 46, 2.0, fireInst, 0.4, true);
      }
    }
  } else if (cs.hasLeg('leg_oathring')) {
    heroEnt.oathAcc += dt;
    if (heroEnt.oathAcc >= 1.0) {
      heroEnt.oathAcc -= 1.0;
      heroEnt.oathStacks = Math.min(5, Math.floor(heroEnt.oathStacks + 1));
    }
  }

  /* 更新角色五態顯示狀態 */
  if (heroEnt.channelInst) heroEnt.state = 'Channeling';
  else if (heroEnt.casting) heroEnt.state = 'Attacking';
  else if (movedDist > 0.05) heroEnt.state = 'Move';
  else heroEnt.state = 'Idle';

  /* 更新 24 格出戰寵物跟隨與協同攻擊 */
  const activePet = PETS.find((p) => S.pets[p.id]?.active);
  if (activePet) {
    const goalX = heroEnt.x - heroEnt.face * 48;
    const goalY = heroEnt.y + 20;
    const pd = Math.hypot(goalX - heroEnt.petX, goalY - heroEnt.petY);
    if (pd > 10) {
      heroEnt.petX += ((goalX - heroEnt.petX) / pd) * Math.min(pd, cs.runSpeed * 1.12 * dt);
      heroEnt.petY += ((goalY - heroEnt.petY) / pd) * Math.min(pd, cs.runSpeed * 1.12 * dt);
      if (Math.abs(goalX - heroEnt.petX) > 1) heroEnt.petFace = goalX >= heroEnt.petX ? 1 : -1;
    }
    heroEnt.petAtkT -= dt;
    if (heroEnt.petAtkT <= 0) {
      const petTgt = findNearestEnemy(heroEnt.petX, heroEnt.petY, 240);
      if (petTgt) {
        heroEnt.petAtkT = 2.0;
        const pDmg = Math.max(5, Math.round((instances[0]?.avgDmg || 25) * 0.45 * (1 + 0.25 * (S.talents.g5 || 0))));
        world.beams.push({
          x1: heroEnt.petX, y1: heroEnt.petY - 16, x2: petTgt.x, y2: petTgt.y - 18,
          golden: false, color: (ELEM[activePet.elem] || ELEM.fire).color, t: 0, dur: 0.18,
        });
        petTgt.hp -= pDmg;
        spawnHitSpark(activePet.elem, petTgt.x, petTgt.y, pDmg, false);
        spawnFloatText(petTgt.x, petTgt.y - 26, `${fmt(pDmg)}`, (ELEM[activePet.elem] || ELEM.fire).color, 11.5);
        if (petTgt.hp <= 0) onMonsterKilled(petTgt, null, 1);
      } else {
        heroEnt.petAtkT = 0.5;
      }
    }
  }

  /* 更新投射物（支援回風箭袋回飛、穿透、叉射、連鎖彈跳、星墜護符落星、烈焰爆彈範圍爆破） */
  updateProjectiles(dt, cs);

  /* 更新刀刃漩渦環繞飛刀 */
  for (let i = world.orbitBlades.length - 1; i >= 0; i--) {
    const b = world.orbitBlades[i];
    b.t += dt;
    b.angle += dt * 6.5;
    b.tickCd -= dt;
    if (b.tickCd <= 0) {
      b.tickCd = 0.42;
      const bx = heroEnt.x + Math.cos(b.angle) * b.r * 0.85;
      const by = heroEnt.y + Math.sin(b.angle) * b.r * 0.55;
      damageArea(bx, by, 42, b.inst, b.moreMul * 0.55, 1);
    }
    if (b.t >= b.dur) world.orbitBlades.splice(i, 1);
  }

  /* 更新持續地面與《熔心法典》結束裂紋 */
  for (let i = world.groundZones.length - 1; i >= 0; i--) {
    const gz = world.groundZones[i];
    gz.t += dt;
    gz.tickT -= dt;
    if (gz.tickT <= 0) {
      gz.tickT = 0.45;
      damageArea(gz.x, gz.y, gz.r, gz.inst, gz.tickMore, 1);
    }
    if (gz.t >= gz.dur) {
      const ended = world.groundZones.splice(i, 1)[0];
      if (!ended.isMolten && cs.hasLeg('leg_moltentome')) {
        const mInst = compileSkillInstance('flameaura', [], cs);
        spawnGroundZone(ended.x, ended.y, ended.r * 0.85, 3.0, mInst, 0.45, true);
      }
    }
  }

  /* 更新怪物群與 Boss 行動 */
  updateMonsters(dt);

  /* 更新掉落弧線與自動吸取 */
  for (let i = world.loots.length - 1; i >= 0; i--) {
    const l = world.loots[i];
    l.age += dt;
    if (l.arcT < l.arcDur) {
      l.arcT = Math.min(l.arcDur, l.arcT + dt);
      const p = l.arcT / l.arcDur;
      l.x = l.sx + (l.tx - l.sx) * p;
      l.y = l.sy + (l.ty - l.sy) * p - Math.sin(p * Math.PI) * 34;
    } else {
      const dist = Math.hypot(l.x - heroEnt.x, l.y - heroEnt.y);
      const autoRadius = l.kind !== 'item' ? 145 : S.controlMode === 'auto' ? 88 : 44;
      if (dist <= autoRadius) {
        pickupLoot(l);
      }
    }
  }

  /* 檢查進入通關傳送門 */
  if (world.portal) {
    world.portal.t += dt;
    if (Math.hypot(heroEnt.x - world.portal.x, heroEnt.y - world.portal.y) < 46) {
      /* 自動吸晒場上剩餘通貨同傳奇先過門！ */
      for (const rem of [...world.loots]) {
        if (rem.kind !== 'item' || rem.rarity >= 2) pickupLoot(rem, true);
      }
      if (S.controlMode === 'auto') {
        S.mapLoop++;
        heroEnt.hp = Math.min(heroEnt.maxHp, heroEnt.hp + Math.round(heroEnt.maxHp * 0.3));
        startRiftMap(S.mapTier, true);
      } else if (world.callbacks.onBossClearManual) {
        world.pausedForModal = true;
        world.callbacks.onBossClearManual(S.mapTier, S.mapLoop);
      }
    }
  }

  /* 清理視覺特效佇列 */
  if (world.decoy) {
    world.decoy.t += dt;
    if (world.decoy.t >= world.decoy.dur) world.decoy = null;
  }
  world.vfxList = world.vfxList.filter((f) => { f.t += dt; return f.t < f.dur; });
  world.hitSparks = world.hitSparks.filter((f) => { f.t += dt; return f.t < f.dur; });
  world.beams = world.beams.filter((b) => { b.t += dt; return b.t < b.dur; });
  world.floats = world.floats.filter((f) => { f.t += dt; f.y -= 26 * dt; return f.t < f.dur; });
  world.dyingMonsters = world.dyingMonsters.filter((d) => { d.t += dt; return d.t < d.dur; });

  /* 平滑鏡頭追蹤 */
  const camLerp = 1 - Math.exp(-7.5 * dt);
  world.camX += (heroEnt.x - world.camX) * camLerp;
  world.camY += (heroEnt.y - world.camY) * camLerp;
}

function updateProjectiles(dt, cs) {
  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const p = world.projectiles[i];
    if (p.returning) {
      const ang = Math.atan2(heroEnt.y - 16 - p.y, heroEnt.x - p.x);
      p.vx = Math.cos(ang) * p.speed * 1.1;
      p.vy = Math.sin(ang) * p.speed * 1.1;
    } else if (p.homing) {
      const ht = findNearestEnemy(p.x, p.y, 260, p.hitSet);
      if (ht) {
        const desired = Math.atan2(ht.y - 16 - p.y, ht.x - p.x);
        const cur = Math.atan2(p.vy, p.vx);
        let diff = desired - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const nextAng = cur + clamp(diff, -7 * dt, 7 * dt);
        p.vx = Math.cos(nextAng) * p.speed;
        p.vy = Math.sin(nextAng) * p.speed;
      }
    }

    const step = p.speed * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.traveled += step;

    let removeProj = false;
    for (const m of world.monsters) {
      if (m.hp <= 0 || p.hitSet.has(m.id)) continue;
      if (Math.hypot(m.x - p.x, m.y - 16 - p.y) <= m.r + 16) {
        p.hitSet.add(m.id);
        const hitScale = p.returning ? 0.6 : 1.0;

        if (p.aoeR > 0) {
          spawnVfx(p.inst.elem === 'void' ? 'voidorb' : 'explosion', m.x, m.y, p.aoeR, 0.36, 'disc', false);
          damageArea(m.x, m.y, p.aoeR, p.inst, p.moreMul * hitScale, p.triggerDepth);
        } else {
          dealSkillDamage(m, p.inst, p.moreMul * hitScale, p.triggerDepth);
        }

        /* 《星墜護符》投射物命中降星隕 */
        if (p.triggerDepth === 0 && cs.hasLeg('leg_starpendant') && Math.random() < 0.18 && checkAndUseIcd('leg_starpendant', 1.0)) {
          spawnVfx('starburst', m.x, m.y, 88, 0.44, 'disc', false);
          damageArea(m.x, m.y, 88, p.inst, 1.25, 1);
        }

        /* 叉射（Fork） */
        if (p.canFork) {
          p.canFork = false;
          const baseA = Math.atan2(p.vy, p.vx);
          for (const delta of [-0.38, 0.38]) {
            world.projectiles.push({
              ...p,
              vx: Math.cos(baseA + delta) * p.speed,
              vy: Math.sin(baseA + delta) * p.speed,
              traveled: p.traveled * 0.5,
              canFork: false,
              canReturn: false,
              hitSet: new Set(p.hitSet),
              moreMul: p.moreMul * 0.55,
            });
          }
        }

        /* 投射物連鎖彈跳（食埋雷鳴護手每次彈跳 +12% More 同金色電弧！） */
        if (p.chainsLeft > 0) {
          const nextT = findNearestEnemy(m.x, m.y, 240, p.hitSet);
          if (nextT) {
            p.chainsLeft--;
            if (cs.hasLeg('leg_thundergloves')) {
              p.moreMul *= 1.12;
              world.beams.push({
                x1: m.x, y1: m.y - 18, x2: nextT.x, y2: nextT.y - 18,
                golden: true, color: '#ffd43b', t: 0, dur: 0.2,
              });
            }
            const na = Math.atan2(nextT.y - 16 - p.y, nextT.x - p.x);
            p.vx = Math.cos(na) * p.speed;
            p.vy = Math.sin(na) * p.speed;
            p.traveled = 0;
            break;
          }
        }

        if (p.pierceLeft > 0) {
          p.pierceLeft--;
        } else {
          removeProj = true;
          break;
        }
      }
    }

    if (!removeProj && p.traveled >= p.maxDist) {
      if (p.canReturn && !p.returning) {
        p.returning = true;
        p.canReturn = false;
        p.traveled = 0;
        p.hitSet.clear();
      } else {
        removeProj = true;
      }
    }
    if (!removeProj && p.returning && Math.hypot(heroEnt.x - p.x, heroEnt.y - 16 - p.y) < 26) {
      removeProj = true;
    }

    if (removeProj) world.projectiles.splice(i, 1);
  }
}

function updateMonsters(dt) {
  const aggroTarget = world.decoy || heroEnt;
  for (let i = world.monsters.length - 1; i >= 0; i--) {
    const m = world.monsters[i];
    if (m.hp <= 0) {
      world.monsters.splice(i, 1);
      continue;
    }
    m.animT += dt;
    if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
    if (m.atkAnim > 0) m.atkAnim = Math.max(0, m.atkAnim - dt);
    if (m.slowT > 0) m.slowT = Math.max(0, m.slowT - dt);

    if (m.poisonT > 0) {
      m.poisonT -= dt;
      m.hp -= m.poisonDps * dt;
      if (m.hp <= 0) {
        onMonsterKilled(m, null, 1);
        world.monsters.splice(i, 1);
        continue;
      }
    }

    /* 擊退阻尼 */
    if (Math.abs(m.kbX) > 0.5 || Math.abs(m.kbY) > 0.5) {
      m.x += m.kbX * dt;
      m.y += m.kbY * dt;
      const damp = Math.exp(-9 * dt);
      m.kbX *= damp;
      m.kbY *= damp;
      resolvePropCollision(m, m.r * 0.65);
    }

    if (m.stunT > 0) {
      m.stunT -= dt;
      continue;
    }

    const d = Math.hypot(aggroTarget.x - m.x, aggroTarget.y - m.y);
    const wakeDist = m.isBoss ? 360 : 310;
    if (d < wakeDist) {
      m.face = aggroTarget.x >= m.x ? 1 : -1;
      const atkReach = m.r + 24;
      if (d > atkReach) {
        const slowFactor = m.slowT > 0 ? 1 - m.slowPct : 1;
        const sp = m.speed * slowFactor * dt;
        m.x += ((aggroTarget.x - m.x) / d) * sp;
        m.y += ((aggroTarget.y - m.y) / d) * sp;
        m.moving = true;
        resolvePropCollision(m, m.r * 0.65);
      } else {
        m.moving = false;
        m.atkCd -= dt;
        if (m.atkCd <= 0) {
          m.atkCd = m.isBoss ? 1.35 : 1.15;
          m.atkAnim = 0.35;
          if (!world.decoy) damageHero(m.dmg, m);
        }
      }
    } else {
      m.moving = false;
    }
  }
}

/* ================= 渲染管線（等角地圖＋Method-A Y 軸深度排序＋加色 VFX＋第 6 階段防重疊光柱） ================= */
export function renderWorld(canvas, ctx) {
  const W = canvas.clientWidth || 380;
  const H = canvas.clientHeight || 380;
  if (!W || !H) return;

  const mDef = MAPS[S.mapTier];
  /* 英雄約佔畫面高度 15% 嘅標準鏡頭縮放 */
  const camScale = clamp(H / 470, 0.82, 1.32);
  const viewW = W / camScale;
  const viewH = H / camScale;

  let shakeX = 0;
  let shakeY = 0;
  if (world.shakeT > 0) {
    shakeX = rnd(-world.shakeAmp, world.shakeAmp);
    shakeY = rnd(-world.shakeAmp, world.shakeAmp);
  }

  const camLeft = clamp(world.camX - viewW / 2, 0, Math.max(0, WORLD_W - viewW)) + shakeX;
  const camTop = clamp(world.camY - viewH / 2, 0, Math.max(0, WORLD_H - viewH)) + shakeY;

  ctx.save();
  ctx.fillStyle = mDef.bgTint;
  ctx.fillRect(0, 0, W, H);

  ctx.scale(camScale, camScale);
  ctx.translate(-camLeft, -camTop);

  /* 1. 鋪設 Method-A 全景地面插畫（單張完整 1920×1280 對齊左下入口、中段圓環與右上 Boss 競技場！） */
  const gImg = getImage(mapGroundUrl(S.mapTier));
  if (gImg) {
    ctx.drawImage(gImg, 0, 0, WORLD_W, WORLD_H);
  }

  /* 繪製左下→右上主石路指引紋與右上圓形 Boss 競技場魔法陣 */
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 235, 175, 0.24)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(BOSS_ARENA.x, BOSS_ARENA.y, BOSS_ARENA.r, BOSS_ARENA.r * 0.62, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(BOSS_ARENA.x, BOSS_ARENA.y, BOSS_ARENA.r * 0.72, BOSS_ARENA.r * 0.45, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  /* 2. 地面持續傷害區（火地／毒雲／熔岩裂紋／虛空裂隙） */
  for (const gz of world.groundZones) {
    const alpha = clamp(1 - (gz.t / gz.dur) * 0.6, 0.2, 0.85);
    const col = (ELEM[gz.elem] || ELEM.fire).color;
    ctx.save();
    ctx.globalAlpha = alpha * 0.42;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(gz.x, gz.y, gz.r, gz.r * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  /* 3. 建立嚴格 Y 軸前後排序清單（Prop 物件＋死亡怪＋活怪＋Boss＋出戰寵物＋殘影＋英雄＋傳送門） */
  const drawables = [];

  for (const p of world.props) {
    if (p.x + p.w < camLeft || p.x - p.w > camLeft + viewW || p.y + p.h < camTop || p.y - p.h > camTop + viewH) continue;
    drawables.push({ y: p.y, type: 'prop', obj: p });
  }
  for (const d of world.dyingMonsters) {
    drawables.push({ y: d.y, type: 'dying', obj: d });
  }
  for (const m of world.monsters) {
    if (m.hp <= 0) continue;
    drawables.push({ y: m.y, type: 'mon', obj: m });
  }
  if (world.decoy) {
    drawables.push({ y: world.decoy.y, type: 'decoy', obj: world.decoy });
  }
  const activePet = PETS.find((p) => S.pets[p.id]?.active);
  if (activePet) {
    drawables.push({ y: heroEnt.petY, type: 'pet', obj: activePet });
  }
  drawables.push({ y: heroEnt.y, type: 'hero', obj: heroEnt });
  if (world.portal) {
    drawables.push({ y: world.portal.y, type: 'portal', obj: world.portal });
  }

  drawables.sort((a, b) => a.y - b.y);

  for (const item of drawables) {
    if (item.type === 'prop') drawProp(ctx, item.obj);
    else if (item.type === 'dying') drawDyingMonster(ctx, item.obj);
    else if (item.type === 'mon') drawMonster(ctx, item.obj);
    else if (item.type === 'pet') drawPet(ctx, item.obj);
    else if (item.type === 'decoy') drawDecoy(ctx, item.obj);
    else if (item.type === 'hero') drawHero(ctx);
    else if (item.type === 'portal') drawPortal(ctx, item.obj);
  }

  /* 4. 刀刃漩渦環繞飛刀與飛行中投射物 */
  for (const b of world.orbitBlades) {
    const bx = heroEnt.x + Math.cos(b.angle) * b.r * 0.85;
    const by = heroEnt.y - 16 + Math.sin(b.angle) * b.r * 0.5;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(b.angle + Math.PI / 2);
    ctx.fillStyle = '#e8f4ff';
    ctx.strokeStyle = '#2c2822';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(5, 8);
    ctx.lineTo(-5, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  for (const p of world.projectiles) {
    drawProjectile(ctx, p);
  }

  /* 5. 黑底加色混合（globalCompositeOperation = 'lighter'）技能特效、金色電弧與三級屬性命中爆效 */
  drawAdditiveVfx(ctx);

  /* 6. 第 6 階段：掉寶光柱（白／藍／黃／通貨／橙紅傳奇擎天光柱）與自動垂直防重疊名牌 */
  drawLootBeamsAndLabels(ctx, camLeft, camTop, viewW, viewH, camScale);

  /* 7. 傷害跳字（暴擊金色放大彈跳） */
  for (const f of world.floats) {
    const pr = f.t / f.dur;
    const pop = f.isCrit ? (pr < 0.18 ? 0.6 + (pr / 0.18) * 0.85 : 1.45 - pr * 0.35) : 1;
    ctx.save();
    ctx.globalAlpha = clamp(1 - Math.max(0, pr - 0.55) / 0.45, 0, 1);
    ctx.font = `900 ${Math.round(f.size * pop)}px "Noto Sans TC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(18, 14, 10, 0.9)';
    ctx.strokeText(f.txt, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.txt, f.x, f.y);
    ctx.restore();
  }

  ctx.restore();

  /* 8. 右上袖珍小地圖雷達（螢幕座標） */
  drawMiniRadar(ctx, W, H);
}

function drawProp(ctx, p) {
  const img = getImage(propUrl(p.kind));
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 4, p.colR * 1.25, p.colR * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
  if (img) {
    ctx.drawImage(img, p.x - p.w / 2, p.y - p.h + 12, p.w, p.h);
  }
  ctx.restore();
}

function drawHero(ctx) {
  const hDef = HEROES[S.hero] || HEROES[0];
  let act = 'idle';
  let idx = (Math.floor(heroEnt.animT * 6) % 4) + 1;
  let special = null;

  if (heroEnt.state === 'Dead') {
    act = 'death';
    idx = 2;
  } else if (heroEnt.hitT > 0.1) {
    act = 'hit';
    idx = 1;
  } else if (heroEnt.state === 'Channeling') {
    act = 'attack';
    idx = (Math.floor(heroEnt.animT * 16) % 8) + 1;
    if (hDef.spr === 'swordswoman') special = Math.floor(heroEnt.animT * 14) % 2 === 0 ? 'spinA' : 'spinB';
    else if (hDef.spr === 'knight') special = 'spin';
  } else if (heroEnt.casting) {
    act = 'attack';
    const total = heroEnt.casting.dur || 0.15;
    const p = clamp(heroEnt.casting.t / total, 0, 0.99);
    idx = heroEnt.casting.phase === 'wind' ? Math.floor(p * 4) + 1 : Math.floor(p * 4) + 5;
  } else if (heroEnt.state === 'Move') {
    act = 'run';
    idx = (Math.floor(heroEnt.animT * 13) % 8) + 1;
  }

  const img = getHeroFrame(hDef.spr, act, idx, special);
  const drawH = 84;
  const asp = img ? img.naturalWidth / Math.max(1, img.naturalHeight) : 1;
  const drawW = drawH * asp;

  ctx.save();
  /* 腳底光環＋陰影 */
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(heroEnt.x, heroEnt.y + 4, 24, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  /* 極光手套相位環／不屈護盾球 */
  if (world.compiled?.charStats.hasLeg('leg_auroragloves')) {
    const pCol = ['#ff6b4a', '#4fc3e8', '#f5c527'][world.auroraPhase % 3];
    ctx.strokeStyle = pCol;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(heroEnt.x, heroEnt.y + 2, 29, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (img) {
    ctx.save();
    ctx.translate(heroEnt.x, heroEnt.y + 8);
    ctx.scale(heroEnt.face, 1);
    ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
    ctx.restore();
  }

  if (heroEnt.shield > 0) {
    ctx.strokeStyle = 'rgba(110, 210, 255, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(heroEnt.x, heroEnt.y - 32, 38, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPet(ctx, petDef) {
  const act = heroEnt.petAtkT > 1.7 ? 'attack' : heroEnt.state === 'Move' ? 'run' : 'idle';
  const img = getPetFrame(petDef.spr, petDef.isPetFolder, act, world.t);
  const drawH = 54;
  const asp = img ? img.naturalWidth / Math.max(1, img.naturalHeight) : 1;
  const drawW = drawH * asp;

  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(heroEnt.petX, heroEnt.petY + 3, 15, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (img) {
    ctx.translate(heroEnt.petX, heroEnt.petY + 5);
    ctx.scale(heroEnt.petFace, 1);
    ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
  }
  ctx.restore();
}

function drawDecoy(ctx, dec) {
  const hDef = HEROES[S.hero] || HEROES[0];
  const img = getHeroFrame(hDef.spr, 'idle', 1);
  if (!img) return;
  ctx.save();
  ctx.globalAlpha = 0.55 * (1 - dec.t / dec.dur);
  ctx.filter = 'hue-rotate(240deg) brightness(0.8)';
  ctx.drawImage(img, dec.x - 36, dec.y - 74, 72, 82);
  ctx.restore();
}

function drawMonster(ctx, m) {
  let act = 'idle';
  let prog = 0;
  if (m.hitFlash > 0.04) act = 'hit';
  else if (m.atkAnim > 0) {
    act = 'attack';
    prog = 1 - m.atkAnim / 0.35;
  } else if (m.moving) act = 'run';

  const img = getMonsterFrame(m.spr, act, m.animT, prog);
  const baseH = m.isBoss ? 128 : 68 * m.scale;
  const asp = img ? img.naturalWidth / Math.max(1, img.naturalHeight) : 1;
  const drawW = baseH * asp;

  ctx.save();
  /* 精英金色底環／Boss 紫紅威壓環 */
  if (m.isElite) {
    ctx.strokeStyle = m.isBoss ? 'rgba(255, 75, 95, 0.7)' : 'rgba(255, 205, 55, 0.65)';
    ctx.lineWidth = m.isBoss ? 3.5 : 2.5;
    ctx.beginPath();
    ctx.ellipse(m.x, m.y + 3, m.r * 1.15, m.r * 0.48, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(m.x, m.y + 4, m.r * 0.9, m.r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();

  if (img) {
    ctx.save();
    ctx.translate(m.x, m.y + 8);
    ctx.scale(m.face, 1);
    if (m.hitFlash > 0) ctx.filter = 'brightness(2.3)';
    else if (m.slowT > 0) ctx.filter = 'hue-rotate(175deg) saturate(1.4)';
    ctx.drawImage(img, -drawW / 2, -baseH, drawW, baseH);
    ctx.restore();
  }

  /* 頭頂小血條（非滿血或精英時顯示） */
  if (!m.isBoss && (m.hp < m.maxHp || m.isElite)) {
    const bw = m.isElite ? 48 : 34;
    const bx = m.x - bw / 2;
    const by = m.y - baseH - 4;
    ctx.fillStyle = 'rgba(15,15,18,0.8)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
    ctx.fillStyle = m.isElite ? '#ff9f1c' : '#ec4366';
    ctx.fillRect(bx, by, bw * clamp(m.hp / m.maxHp, 0, 1), 4);
    if (m.shield > 0) {
      ctx.fillStyle = '#5ce1e6';
      ctx.fillRect(bx, by - 3, bw * clamp(m.shield / Math.max(1, m.maxShield), 0, 1), 2.5);
    }
  }
  ctx.restore();
}

function drawDyingMonster(ctx, d) {
  const p = d.t / d.dur;
  const img = getMonsterFrame(d.spr, 'death', d.t, p);
  if (!img) return;
  const baseH = 68 * (d.scale || 1);
  const drawW = baseH * (img.naturalWidth / Math.max(1, img.naturalHeight));
  ctx.save();
  ctx.globalAlpha = clamp(1 - p, 0, 1);
  ctx.translate(d.x, d.y + 8 + p * 10);
  ctx.scale(d.face, 1 - p * 0.25);
  ctx.drawImage(img, -drawW / 2, -baseH, drawW, baseH);
  ctx.restore();
}

function drawPortal(ctx, pt) {
  const img = getImage(vfxUrl('vortex'));
  ctx.save();
  ctx.translate(pt.x, pt.y - 26);
  ctx.globalCompositeOperation = 'lighter';
  if (img) {
    ctx.save();
    ctx.rotate(pt.t * 2.4);
    ctx.drawImage(img, -54, -54, 108, 108);
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.font = '900 12.5px "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#000';
  ctx.strokeText('🌀 下一輪裂隙', 0, -56);
  ctx.fillStyle = '#7bf1a8';
  ctx.fillText('🌀 下一輪裂隙', 0, -56);
  ctx.restore();
}

function drawProjectile(ctx, p) {
  const col = p.isStarNova ? '#6cb8ff' : p.inst.elemColor;
  const ang = Math.atan2(p.vy, p.vx);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ang);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.ellipse(3, 0, 8, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAdditiveVfx(ctx) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  /* 技能大特效（水平旋轉壓成 0.44 扁橢圓貼合等角地面，大小嚴格對應技能實際半徑！） */
  for (const fx of world.vfxList) {
    const img = getImage(vfxUrl(fx.vfxName));
    if (!img) continue;
    const pr = clamp(fx.t / fx.dur, 0, 1);
    const alpha = pr < 0.2 ? pr / 0.2 : 1 - (pr - 0.2) / 0.8;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1) * 0.95;
    ctx.translate(fx.x, fx.y);
    if (fx.plane === 'vert') {
      const w = fx.radius * 1.55;
      const h = fx.radius * 2.5;
      ctx.drawImage(img, -w / 2, -h + 14, w, h);
    } else {
      const D = fx.radius * 2 * (0.72 + 0.28 * Math.min(1, pr / 0.28));
      ctx.scale(1, 0.44);
      if (fx.spin) ctx.rotate(fx.rot + pr * Math.PI * 2);
      ctx.drawImage(img, -D / 2, -D / 2, D, D);
    }
    ctx.restore();
  }

  /* 連鎖電弧與《雷鳴護手》專屬 golden-arc.webp 真圖疊加！ */
  const goldArcImg = getImage(vfxUrl('golden-arc'));
  for (const b of world.beams) {
    const al = clamp(1 - b.t / b.dur, 0, 1);
    ctx.save();
    ctx.globalAlpha = al;
    if (b.golden && goldArcImg) {
      const dx = b.x2 - b.x1;
      const dy = b.y2 - b.y1;
      const dist = Math.max(24, Math.hypot(dx, dy));
      const ang = Math.atan2(dy, dx);
      ctx.translate((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2);
      ctx.rotate(ang);
      ctx.drawImage(goldArcImg, -dist / 2 - 12, -28, dist + 24, 56);
    } else {
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      const midX = (b.x1 + b.x2) / 2 + rnd(-10, 10);
      const midY = (b.y1 + b.y2) / 2 + rnd(-10, 10);
      ctx.lineTo(midX, midY);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    ctx.restore();
  }

  /* 三級屬性命中爆效 */
  for (const sp of world.hitSparks) {
    const img = getImage(vfxUrl(sp.vfxName));
    if (!img) continue;
    const pr = clamp(sp.t / sp.dur, 0, 1);
    const D = sp.size * (0.68 + 0.48 * pr);
    ctx.save();
    ctx.globalAlpha = (1 - pr) * (sp.tier === 2 ? 1 : 0.88);
    ctx.translate(sp.x, sp.y);
    ctx.rotate(sp.rot);
    ctx.drawImage(img, -D / 2, -D / 2, D, D);
    ctx.restore();
  }

  ctx.restore();
}

/* 第 6 階段：掉寶光柱＋名牌垂直防重疊演算法 */
function drawLootBeamsAndLabels(ctx, camLeft, camTop, viewW, viewH, camScale) {
  const visibleLoots = [];

  for (const l of world.loots) {
    l.screenLabelRect = null;
    if (l.kind === 'item') {
      if (S.lootFilter === 1 && l.rarity === 0) continue;
      if (S.lootFilter === 2 && l.rarity <= 1) continue;
    }
    if (l.x < camLeft - 60 || l.x > camLeft + viewW + 60 || l.y < camTop - 80 || l.y > camTop + viewH + 60) continue;

    /* 光柱繪製：白裝無光柱、藍裝矮藍光、黃裝金中光柱、通貨青紫中光柱、傳奇橙紅擎天高光柱 */
    let beamH = 0;
    let beamCol = null;
    if (l.kind !== 'item') {
      beamH = l.kind === 'shard' ? 115 : 82;
      beamCol = l.kind === 'shard' ? '#ff922b' : '#20c997';
    } else if (l.rarity === 1) {
      beamH = 44;
      beamCol = '#4dabf7';
    } else if (l.rarity === 2) {
      beamH = 86;
      beamCol = '#fcc419';
    } else if (l.rarity === 3) {
      beamH = 168;
      beamCol = '#ff5400';
    }

    ctx.save();
    /* 地面寶物光點 */
    ctx.fillStyle = beamCol || '#adb5bd';
    ctx.beginPath();
    ctx.ellipse(l.x, l.y, l.rarity === 3 ? 13 : 8, l.rarity === 3 ? 6 : 4, 0, 0, Math.PI * 2);
    ctx.fill();

    if (beamH > 0 && beamCol) {
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.82 + 0.18 * Math.sin(world.t * 6 + l.x);
      const bw = l.rarity === 3 ? 18 : 10;
      const grad = ctx.createLinearGradient(l.x, l.y, l.x, l.y - beamH);
      grad.addColorStop(0, beamCol);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = 0.78 * pulse;
      ctx.fillStyle = grad;
      ctx.fillRect(l.x - bw / 2, l.y - beamH, bw, beamH);

      if (l.rarity === 3) {
        ctx.fillStyle = '#fff3bf';
        ctx.fillRect(l.x - 3, l.y - beamH * 0.9, 6, beamH * 0.9);
      }
    }
    ctx.restore();
    visibleLoots.push(l);
  }

  /* 地面名牌自動垂直防重疊排列 */
  visibleLoots.sort((a, b) => b.y - a.y);
  const placedBoxes = [];
  ctx.save();
  ctx.font = '900 11.5px "Noto Sans TC", sans-serif';

  for (const l of visibleLoots) {
    const padX = 8;
    const boxH = 21;
    const boxW = Math.ceil(ctx.measureText(l.label).width) + padX * 2;
    let lx = l.x - boxW / 2;
    let ly = l.y - 28;

    /* 若與已放置標籤重疊，自動向上推開 */
    let guard = 0;
    while (guard < 12) {
      const hit = placedBoxes.find(
        (b) => !(lx + boxW + 3 < b.x || lx > b.x + b.w + 3 || ly + boxH + 2 < b.y || ly > b.y + b.h + 2)
      );
      if (!hit) break;
      ly = hit.y - boxH - 3;
      guard++;
    }
    placedBoxes.push({ x: lx, y: ly, w: boxW, h: boxH });

    /* 記錄螢幕點擊框方便玩家一撳即執 */
    l.screenLabelRect = {
      x: (lx - camLeft) * camScale,
      y: (ly - camTop) * camScale,
      w: boxW * camScale,
      h: boxH * camScale,
    };

    const bg = l.rarity === 3 ? 'rgba(90, 24, 4, 0.94)' : 'rgba(20, 22, 26, 0.88)';
    const border = l.kind !== 'item'
      ? (l.kind === 'shard' ? '#ff922b' : '#20c997')
      : (RARITY_INFO[l.rarity]?.beam || '#868e96');
    const txtCol = l.rarity === 3 ? '#ffd8a8' : border;

    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = l.rarity === 3 ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.roundRect(lx, ly, boxW, boxH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = txtCol;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(l.label, lx + boxW / 2, ly + boxH / 2 + 0.5);
  }
  ctx.restore();
}

function drawMiniRadar(ctx, W, H) {
  const rw = 82;
  const rh = 60;
  const rx = 10;
  const ry = H - rh - 52;
  if (ry < 75) return;

  ctx.save();
  ctx.fillStyle = 'rgba(16, 22, 30, 0.68)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(rx, ry, rw, rh, 8);
  ctx.fill();
  ctx.stroke();

  const sx = (x) => rx + (x / WORLD_W) * rw;
  const sy = (y) => ry + (y / WORLD_H) * rh;

  for (const m of world.monsters) {
    if (m.hp <= 0) continue;
    ctx.fillStyle = m.isBoss ? '#ff3b5c' : m.isElite ? '#ffd43b' : 'rgba(255,120,120,0.75)';
    const r = m.isBoss ? 3.5 : 1.8;
    ctx.beginPath();
    ctx.arc(sx(m.x), sy(m.y), r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const l of world.loots) {
    if (l.rarity === 3) {
      ctx.fillStyle = '#ff922b';
      ctx.fillRect(sx(l.x) - 2, sy(l.y) - 2, 4, 4);
    }
  }
  if (world.portal) {
    ctx.fillStyle = '#20c997';
    ctx.beginPath();
    ctx.arc(sx(world.portal.x), sy(world.portal.y), 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sx(heroEnt.x), sy(heroEnt.y), 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function getHeroStateSummary() {
  const st = HERO_STATE_ZH[heroEnt.state] || '待機';
  const extras = [];
  if (heroEnt.skullStacks > 0) extras.push(`裂顱×${heroEnt.skullStacks}`);
  if (heroEnt.staticStacks > 0) extras.push(`電荷×${heroEnt.staticStacks}`);
  if (heroEnt.oathStacks >= 1) extras.push(`守誓×${Math.floor(heroEnt.oathStacks)}`);
  if (heroEnt.silentReady) extras.push('靜默就緒');
  if (heroEnt.galeReady) extras.push('踏風就緒');
  if (heroEnt.arcaneSurgeT > 0) extras.push('奧術湧動');
  return `狀態：${st}${extras.length ? ' · ' + extras.join(' / ') : ''}`;
}

/* 統一數值管線（StatModifier Pipeline）：
   嚴格遵守公式：最終值 = (Base + ΣFlat) × (1 + ΣIncreased) × Π(1 + More) × Π(1 − Less)
   - 所有裝備詞綴、英雄特性、出戰寵物、三環星座天賦、輔助石統一轉成 StatModifier
   - 輔助石多標籤要求採「任一符合（any-match）」；不合資格仍可插入但標記 invalidReason（「需要［投射物］」）且不生效
   - 支援連環元素轉換（物→火→冰→雷＋灰燼之心 火→虛空＋極光手套 相位轉換） */

import { SKILLS, SUPPORT_MAP, ELEM, tagZh, WEAPON_BASE_DMG, ARCHETYPES } from './data/skills.js';
import { AFFIX_MAP, SLOTS } from './data/items.js';
import { HEROES, PETS, CONSTELLATIONS } from './data/world.js';
import { S, clamp } from './state.js';

/* 建立單條 StatModifier */
export function mod(stat, type, val, tags = null, reqAllTags = false) {
  return { stat, type, val, tags, reqAllTags };
}

function modifierApplies(m, skillTags) {
  if (!m.tags || m.tags.length === 0) return true;
  if (!skillTags) return false;
  if (m.reqAllTags) return m.tags.every((t) => skillTags.includes(t));
  return m.tags.some((t) => skillTags.includes(t));
}

export function evalPipeline(base, statName, mods, skillTags = null) {
  let flat = 0;
  let inc = 0;
  let moreMul = 1;
  let lessMul = 1;

  for (const m of mods) {
    if (m.stat !== statName) continue;
    if (!modifierApplies(m, skillTags)) continue;
    if (m.type === 'Flat') flat += m.val;
    else if (m.type === 'Increased') inc += m.val / 100;
    else if (m.type === 'More') moreMul *= 1 + m.val / 100;
    else if (m.type === 'Less') lessMul *= Math.max(0, 1 - m.val / 100);
  }

  return Math.max(0, (base + flat) * Math.max(0, 1 + inc) * moreMul * lessMul);
}

/* 收集全身裝備、英雄特性、星座天賦、出戰寵物嘅全域 StatModifier */
export function collectGlobalModifiers(itemOverrides = null) {
  const mods = [];
  const equippedMap = itemOverrides || S.equipped;
  const equippedLegs = [];

  for (const slot of SLOTS) {
    const it = equippedMap[slot];
    if (!it) continue;
    if (it.leg) equippedLegs.push({ slot, item: it, key: it.leg });

    for (const aff of it.affixes || []) {
      const def = AFFIX_MAP[aff.key];
      if (!def) continue;
      if (def.multiMods) {
        for (const mm of def.multiMods) {
          mods.push(mod(mm.stat, mm.type, aff.val, mm.tags));
        }
      } else if (def.stat) {
        const scaled = def.scale ? aff.val * def.scale : aff.val;
        mods.push(mod(def.stat, def.type, scaled, def.tags || null, !!def.reqAllTags));
      }
    }
  }

  /* 英雄特性入管線 */
  const hero = HEROES[S.hero] || HEROES[0];
  if (hero.spr === 'swordswoman') {
    mods.push(mod('speed', 'Increased', 8, ['Melee']));
  } else if (hero.spr === 'mage') {
    mods.push(mod('dmg', 'Increased', 22, ['Fire', 'Cold', 'Lightning']));
    mods.push(mod('mpregen', 'Flat', 2));
  } else if (hero.spr === 'archer') {
    mods.push(mod('projCount', 'Flat', 1, ['Projectile']));
    mods.push(mod('dmg', 'Increased', 15, ['Projectile']));
  } else if (hero.spr === 'healer') {
    mods.push(mod('leech', 'Flat', 0.025));
    mods.push(mod('radius', 'Increased', 12));
  } else if (hero.spr === 'knight') {
    mods.push(mod('hp', 'Increased', 35));
  } else if (hero.spr === 'voidmage') {
    mods.push(mod('crit', 'Flat', 2.5, ['Spell']));
    mods.push(mod('dmg', 'Increased', 25, ['Void', 'Arcane']));
  }

  /* 三環星座天賦入管線 */
  for (const tree of CONSTELLATIONS) {
    for (const node of tree.nodes) {
      const lv = S.talents[node.key] || 0;
      if (lv > 0 && node.mods) {
        for (const tm of node.mods(lv)) {
          mods.push(mod(tm.stat, tm.type, tm.val, tm.tags || null));
        }
      }
    }
  }

  /* 出戰寵物入管線（食埋翠綠星座 g5 靈獸羈絆加成） */
  const petBoost = 1 + 0.25 * (S.talents.g5 || 0);
  const activePet = PETS.find((p) => S.pets[p.id]?.active);
  if (activePet && activePet.mods) {
    for (const pm of activePet.mods) {
      mods.push(mod(pm.stat, pm.type, pm.val * petBoost, pm.tags || null));
    }
  }

  return { mods, equippedLegs };
}

/* 計算角色面板基礎生存與資源數值（零戰力總分！） */
export function compileCharacterStats(itemOverrides = null) {
  const { mods, equippedLegs } = collectGlobalModifiers(itemOverrides);
  const hasLeg = (k) => equippedLegs.some((x) => x.key === k);

  const baseHp = 150 + (S.lv - 1) * 18;
  const maxHp = Math.round(evalPipeline(baseHp, 'hp', mods));

  /* 第 1 階段魔力規格：基礎 60，每級 +4；每秒回復 3 + 最大值 10% */
  const baseMp = 60 + (S.lv - 1) * 4;
  const maxMp = Math.round(evalPipeline(baseMp, 'maxmp', mods));
  let mpRegen = 3 + maxMp * 0.1 + evalPipeline(0, 'mpregen', mods);
  if (S.talents.b_key) mpRegen *= 1.35;

  const baseSpeed = 148;
  const runSpeed = evalPipeline(baseSpeed, 'runSpeed', mods);
  const lifeRegen = evalPipeline(1.5, 'liferegen', mods) + (HEROES[S.hero]?.spr === 'healer' ? maxHp * 0.02 : 0);
  const dmgTakenMul = evalPipeline(1, 'dmgTaken', mods);
  const goldMul = evalPipeline(1, 'gold', mods);

  /* 雙星共鳴：所有傳奇觸發 ICD 縮減 20% */
  const icdScale = S.talents.r_key ? 0.8 : 1.0;

  return {
    maxHp,
    maxMp,
    mpRegen,
    runSpeed,
    lifeRegen,
    dmgTakenMul,
    goldMul,
    icdScale,
    mods,
    equippedLegs,
    hasLeg,
  };
}

/* 檢查輔助石對主動技能是否合資格（多標籤任一符合 any-match） */
export function checkSupportMatch(supportDef, activeTags) {
  if (!supportDef.requiresTags || supportDef.requiresTags.length === 0) {
    return { valid: true, reason: '' };
  }
  const matched = supportDef.requiresTags.some((reqTag) => activeTags.includes(reqTag));
  if (matched) return { valid: true, reason: '' };
  const zhList = supportDef.requiresTags.map((t) => tagZh(t)).join('／');
  return { valid: false, reason: `需要［${zhList}］` };
}

/* 編譯單組技能實例（SkillInstance） */
export function compileSkillInstance(skillKey, rawSupportKeys, charStats, sourceMeta = {}) {
  const sk = SKILLS[skillKey];
  if (!sk) return null;

  /* 複製標籤以便元素轉換動態加入新元素標籤（保留舊標籤食齊兩邊加成，PoE 標準） */
  const tags = [...sk.tags];
  let elem = sk.elem;

  /* 先判定合資格輔助石 */
  const validSupports = [];
  const supportDiagnostics = [];
  for (const sKey of rawSupportKeys) {
    const sDef = SUPPORT_MAP[sKey];
    if (!sDef) continue;
    const chk = checkSupportMatch(sDef, tags);
    supportDiagnostics.push({ key: sKey, name: sDef.name, valid: chk.valid, reason: chk.reason });
    if (chk.valid) validSupports.push(sDef);
  }

  const hasSup = (k) => validSupports.some((s) => s.key === k);

  /* 連環元素轉換：物→火→冰→雷 → 灰燼之心（火→虛空） */
  if (elem === 'phys' && hasSup('convPF')) {
    elem = 'fire';
    if (!tags.includes('Fire')) tags.push('Fire');
  }
  if (elem === 'fire' && hasSup('convFI')) {
    elem = 'ice';
    if (!tags.includes('Cold')) tags.push('Cold');
  }
  if (elem === 'ice' && hasSup('convIB')) {
    elem = 'bolt';
    if (!tags.includes('Lightning')) tags.push('Lightning');
  }
  if ((elem === 'fire' || tags.includes('Fire')) && charStats.hasLeg('leg_ashheart')) {
    elem = 'void';
    if (!tags.includes('Void')) tags.push('Void');
  }

  /* 組裝該技能專屬 StatModifier 陣列（全域＋有效輔助石＋傳奇常駐修正） */
  const localMods = [...charStats.mods];
  let manaMul = S.talents.b_key && tags.includes('Spell') ? 1.2 : 1.0;

  for (const sup of validSupports) {
    if (sup.manaMul) manaMul *= sup.manaMul;
    switch (sup.key) {
      case 'critcharge':
        localMods.push(mod('crit', 'Flat', 2.5));
        localMods.push(mod('critDmg', 'Flat', 0.45));
        break;
      case 'hastecast':
        localMods.push(mod('speed', 'Increased', 25));
        break;
      case 'multisplit':
        localMods.push(mod('projCount', 'Flat', 2));
        localMods.push(mod('dmg', 'Less', 20));
        break;
      case 'wideimpact':
        localMods.push(mod('radius', 'Increased', 35));
        break;
      case 'chainbounce':
        localMods.push(mod('chains', 'Flat', 2));
        localMods.push(mod('dmg', 'Less', 15));
        break;
      case 'frostpierce':
        localMods.push(mod('dmg', 'More', 25, ['Cold']));
        break;
      case 'elemfocus':
        localMods.push(mod('dmg', 'More', 35, ['Fire', 'Cold', 'Lightning']));
        break;
      case 'split':
        localMods.push(mod('projCount', 'Flat', 2));
        localMods.push(mod('dmg', 'Less', 22));
        break;
      case 'pierce':
        localMods.push(mod('pierce', 'Flat', 2));
        localMods.push(mod('dmg', 'Increased', 12));
        break;
      case 'chainm':
        localMods.push(mod('chains', 'Flat', 3));
        localMods.push(mod('dmg', 'Less', 10));
        break;
      case 'gmp':
        localMods.push(mod('projCount', 'Flat', 3));
        localMods.push(mod('dmg', 'Less', 18));
        break;
      case 'area':
        localMods.push(mod('radius', 'Increased', 50));
        break;
      case 'focus':
        localMods.push(mod('radius', 'Less', 28));
        localMods.push(mod('dmg', 'More', 45));
        break;
      case 'movecast':
        localMods.push(mod('dmg', 'Increased', 15));
        break;
      case 'leech':
        localMods.push(mod('leech', 'Flat', 0.035));
        break;
      case 'manasaver':
        localMods.push(mod('cd', 'Less', 10));
        break;
      default:
        break;
    }
  }

  /* 光環與防禦輔助增幅倍率 */
  const auraEffectMul = hasSup('auraboost') ? 1.35 : 1.0;
  const durMul = hasSup('endureplus') ? 1.4 : 1.0;

  /* 碎星法杖／千羽長弓投射物修正 */
  const isNova = tags.includes('Projectile') && charStats.hasLeg('leg_starstaff');
  if (isNova) localMods.push(mod('projCount', 'Flat', 4));
  if (tags.includes('Projectile') && charStats.hasLeg('leg_thousandbow')) {
    localMods.push(mod('projCount', 'Flat', 2));
  }

  /* 基礎傷害區間經同一管線縮放 */
  let baseMin = sk.dmgMin ?? (sk.wpnMul ? WEAPON_BASE_DMG * sk.wpnMul : sk.dmg || 20);
  let baseMax = sk.dmgMax ?? (sk.wpnMul ? WEAPON_BASE_DMG * sk.wpnMul : sk.dmg || 20);
  baseMin += (S.lv - 1) * 1.8;
  baseMax += (S.lv - 1) * 2.2;

  const dmgMin = Math.max(1, evalPipeline(baseMin, 'dmg', localMods, tags));
  const dmgMax = Math.max(dmgMin, evalPipeline(baseMax, 'dmg', localMods, tags));
  const avgDmg = (dmgMin + dmgMax) * 0.5;

  /* 暴擊率（武器若有暴君之劍等基礎暴擊詞綴，提升攻擊技能基底暴擊） */
  const wpnBaseCrit = evalPipeline(0, 'weaponBaseCrit', localMods, tags);
  const baseCrit = tags.includes('Attack') && wpnBaseCrit > 0 ? Math.max(sk.baseCrit || 5, wpnBaseCrit) : (sk.baseCrit || 5);
  const critChance = clamp(evalPipeline(baseCrit, 'crit', localMods, tags), 0, 95);
  const critMult = clamp(evalPipeline(1.5, 'critDmg', localMods, tags), 1.5, 6.0);

  /* 攻速／施法速度與冷卻、前後搖 */
  const speedFactor = clamp(evalPipeline(1, 'speed', localMods, tags), 0.5, 3.5);
  const rawCd = evalPipeline(sk.cd, 'cd', localMods, tags);
  const cd = sk.isGuard || sk.isAura ? clamp(rawCd, 0.35, 16.0) : clamp(rawCd / speedFactor, 0.16, 4.0);

  const archDef = ARCHETYPES[sk.arch] || ARCHETYPES.Cast_Forward;
  const windup = clamp(archDef.wind / speedFactor, 0.04, 0.35);
  const recovery = clamp(archDef.rec / speedFactor, 0.04, 0.28);

  /* 範圍、投射物數量、連鎖次數、吸血、魔力消耗與保留 */
  const radius = Math.round(evalPipeline(sk.range || 100, 'radius', localMods, tags));
  const aoeR = sk.aoeR ? Math.round(evalPipeline(sk.aoeR, 'radius', localMods, tags)) : radius;
  const projCount = Math.max(1, Math.round(evalPipeline(sk.count || 1, 'projCount', localMods, tags)));
  const chains = Math.max(0, Math.round(evalPipeline((sk.chains || 0) + (sk.bounces || 0), 'chains', localMods, tags)));
  const pierce = sk.pierceAll ? 99 : Math.round(evalPipeline(0, 'pierce', localMods, tags));
  const leech = clamp(evalPipeline(0, 'leech', localMods, tags), 0, 0.3);
  const manaCost = sk.isAura ? 0 : Math.max(1, Math.round((sk.mana || 8) * manaMul));
  const chanCost = Math.max(1, Math.round((sk.chanCost || 5) * manaMul));
  const reservePct = sk.isAura ? Math.max(8, Math.round((sk.reservePct || 20) * manaMul)) : 0;

  return {
    id: `${sourceMeta.slot || 'free'}_${sourceMeta.groupIdx || 0}_${skillKey}`,
    skill: sk,
    tags,
    elem,
    elemColor: (ELEM[elem] || ELEM.phys).color,
    dmgMin,
    dmgMax,
    avgDmg,
    critChance,
    critMult,
    speedFactor,
    cd,
    windup,
    recovery,
    radius,
    aoeR,
    projCount,
    chains,
    pierce,
    leech,
    manaCost,
    chanCost,
    reservePct,
    auraEffectMul,
    durMul,
    isAura: !!sk.isAura,
    isGuard: !!sk.isGuard,
    isChannel: tags.includes('Channeling'),
    isNova,
    hasEndureRegen: hasSup('endureplus'),
    hasFork: hasSup('fork'),
    hasEcho: hasSup('echo'),
    hasMultistrike: hasSup('multistrike'),
    hasNovaProc: hasSup('nova'),
    hasCritBoom: hasSup('critboom'),
    hasGroundProc: hasSup('ground'),
    hasSwordProc: hasSup('trigger'),
    hasCharge4: hasSup('charge'),
    hasPetRes: hasSup('petres'),
    noAilment: hasSup('elemfocus'),
    moveCastBoost: hasSup('movecast'),
    validSupports,
    supportDiagnostics,
    sourceSlot: sourceMeta.slot || null,
    sourceItemId: sourceMeta.itemId || null,
    castCounter: 0,
  };
}

/* 編譯全身所有插槽連線組 → 主動技能實例清單（兼記錄每件傳奇武器內含嘅可觸發法術） */
export function compileAllEquippedSkills(itemOverrides = null) {
  const charStats = compileCharacterStats(itemOverrides);
  const eq = itemOverrides || S.equipped;
  const instances = [];
  const itemTriggerSkills = new Map();

  for (const slot of SLOTS) {
    const it = eq[slot];
    if (!it || !it.sockets || !it.links) continue;

    for (let gIdx = 0; gIdx < it.links.length; gIdx++) {
      const grp = it.links[gIdx];
      const gems = grp.map((idx) => it.socketedGems?.[idx]).filter(Boolean);
      const actives = gems.filter((g) => SKILLS[g]);
      const supports = gems.filter((g) => SUPPORT_MAP[g]);

      for (const actKey of actives) {
        const inst = compileSkillInstance(actKey, supports, charStats, {
          slot,
          groupIdx: gIdx,
          itemId: it.id,
        });
        if (!inst) continue;
        instances.push(inst);

        /* 暴君之劍逐把記錄劍內嘅［冰冷、法術］主動技（雙持兩把各自獨立觸發！） */
        if (it.leg === 'leg_tyrant' && inst.tags.includes('Cold') && inst.tags.includes('Spell')) {
          if (!itemTriggerSkills.has(it.id)) itemTriggerSkills.set(it.id, []);
          itemTriggerSkills.get(it.id).push(inst);
        }
      }
    }
  }

  /* 保底：若玩家拔空晒全身攻擊主動石（或只插咗光環防禦技），俾一招英雄天生技頂住唔啞火 */
  if (!instances.some((i) => !i.isAura && !i.isGuard)) {
    const defaultKey = HEROES[S.hero]?.defaultSkill || 'endlessspin';
    instances.unshift(compileSkillInstance(defaultKey, [], charStats, { slot: '天生', groupIdx: 0 }));
  }

  return { charStats, instances, itemTriggerSkills };
}

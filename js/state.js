/* 遊戲狀態管理、真 localStorage 自動存檔、裝備生成、離線放置時間戳結算與流派碼分享 */

import {
  SLOTS, SOCKETABLE_ITEM_TYPES, BASE_ITEMS, AFFIXES, AFFIX_MAP, LEGENDARIES, LEG_MAP,
} from './data/items.js';
import { FRIENDS } from './data/world.js';

const SAVE_KEY = 'gua_zhu_reborn_save_v1';

export const rnd = (a, b) => a + Math.random() * (b - a);
export const irnd = (a, b) => Math.floor(rnd(a, b + 1));
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const fmt = (n) => Math.floor(n).toLocaleString('zh-Hant');

let itemSeq = 100;

export const S = {
  hero: 0,
  lv: 1,
  xp: 0,
  gold: 200,
  friendCoin: 30,
  honor: 0,
  essence: 10,
  transmute: 99,
  chaos: 99,
  legShard: 99,

  mapTier: 1,
  mapLoop: 1,
  kills: 0,
  highestTierCleared: 1,

  /* 操作模式：'auto' | 'semi' | 'manual' */
  controlMode: 'auto',
  autoCast: false,
  /* 第 6 階段掉寶光柱過濾：0=全部顯示, 1=隱藏白裝, 2=只顯黃裝／傳奇／通貨 */
  lootFilter: 0,
  autoSmeltWhiteBlue: false,

  equipped: {},
  bag: [],
  newLootCount: 0,

  talents: {},
  bonusTalentPts: 5,

  pets: {
    firefox: { owned: true, active: true, expEnd: 0 },
  },
  friends: {},
  bondId: 'cha',
  bondCharge: 65,

  dgCleared: false,
  ruinsCleared: 0,
  spireCleared: 0,
  sandboxStarter: true,
  lastSaveTs: Date.now(),
};

/* 初始化好友好感度 */
function ensureFriends() {
  for (const f of FRIENDS) {
    if (!S.friends[f.id]) S.friends[f.id] = { aff: 1, pattedDay: '', giftedDay: '' };
  }
}

export function xpNeeded(lv = S.lv) {
  return Math.floor(45 * Math.pow(lv, 1.34));
}

export function totalTalentPoints() {
  return S.lv - 1 + (S.bonusTalentPts || 5);
}

export function usedTalentPoints() {
  return Object.values(S.talents).reduce((a, b) => a + (b || 0), 0);
}

export function freeTalentPoints() {
  return Math.max(0, totalTalentPoints() - usedTalentPoints());
}

/* 插槽連線生成 */
export function rollSocketLinks(n) {
  const links = [];
  let grp = [0];
  for (let i = 1; i < n; i++) {
    if (Math.random() < 0.58) grp.push(i);
    else {
      links.push(grp);
      grp = [i];
    }
  }
  links.push(grp);
  return links;
}

export function attachSockets(item, forceCount = null, forceLinks = null) {
  if (!SOCKETABLE_ITEM_TYPES.includes(item.slot)) {
    item.sockets = 0;
    item.links = [];
    item.socketedGems = [];
    return item;
  }
  const count = forceCount || irnd(2, 4);
  item.sockets = count;
  item.links = forceLinks ? JSON.parse(JSON.stringify(forceLinks)) : rollSocketLinks(count);
  if (!Array.isArray(item.socketedGems) || item.socketedGems.length !== count) {
    item.socketedGems = new Array(count).fill(null);
  }
  return item;
}

function makeFixedAffix(key, val) {
  const def = AFFIX_MAP[key];
  if (!def) return { key, name: key, kind: 'prefix', val };
  return { key, name: def.name, kind: def.kind, val };
}

export function rollAffixes(rarity, tierBonus = 0) {
  if (rarity <= 0) return [];
  const nPre = rarity === 1 ? 1 : irnd(2, 3);
  const nSuf = rarity === 1 ? 1 : irnd(2, 3);
  const used = new Set();
  const out = [];

  const pickFrom = (kind) => {
    const pool = AFFIXES.filter((a) => a.pool !== false && a.kind === kind && !used.has(a.key));
    if (!pool.length) return;
    const def = pick(pool);
    used.add(def.key);
    const val = irnd(def.min, def.max) + Math.floor(tierBonus * (def.key === 'hp' ? 6 : 1));
    out.push({ key: def.key, name: def.name, kind: def.kind, val });
  };

  for (let i = 0; i < nPre; i++) pickFrom('prefix');
  for (let i = 0; i < nSuf; i++) pickFrom('suffix');
  return out;
}

export function formatAffixText(aff) {
  const def = AFFIX_MAP[aff.key];
  if (def && def.fmt) return `${aff.name} ${def.fmt(aff.val)}`;
  return `${aff.name} +${aff.val}`;
}

export function makeLegendary(legKey) {
  const leg = LEG_MAP[legKey] || LEGENDARIES[0];
  const item = {
    id: ++itemSeq,
    leg: leg.key,
    name: leg.name,
    slot: leg.slot,
    wpnKind: leg.wpnKind || null,
    rarity: 3,
    icon: leg.icon || null,
    affixes: (leg.affixes || []).map(([k, v]) => makeFixedAffix(k, v)),
  };
  if (leg.sockets) attachSockets(item, leg.sockets[0], leg.sockets[1]);
  else attachSockets(item);
  return item;
}

export function generateRandomItem(tier = 1, forceRarity = null, forceEquipSlot = null) {
  const eqSlot = forceEquipSlot || pick(SLOTS);
  let itemSlot = eqSlot;
  if (eqSlot === '主手') itemSlot = '武器';
  else if (eqSlot === '副手') itemSlot = Math.random() < 0.55 ? '武器' : '副手';

  let rarity = forceRarity;
  if (rarity === null || rarity === undefined) {
    const r = Math.random() + (tier - 1) * 0.035;
    rarity = r < 0.44 ? 0 : r < 0.78 ? 1 : r < 0.96 ? 2 : 3;
  }

  if (rarity === 3) {
    /* 按地圖定向池提高權重＋全域隨機並存 */
    const normalLegs = LEGENDARIES.filter((l) => l.p5);
    const mapLegs = normalLegs.filter((l) => l.mapPool === tier);
    const chosen = mapLegs.length && Math.random() < 0.55 ? pick(mapLegs) : pick(normalLegs);
    return makeLegendary(chosen.key);
  }

  const base = pick(BASE_ITEMS[itemSlot] || BASE_ITEMS['武器']);
  const item = {
    id: ++itemSeq,
    name: base.name,
    slot: itemSlot,
    wpnKind: base.wpnKind || null,
    rarity,
    affixes: rollAffixes(rarity, tier - 1),
  };
  return attachSockets(item);
}

export function itemFitsEquipSlot(item, equipSlot) {
  if (!item) return false;
  if (item.slot === '武器') {
    const leg = item.leg ? LEG_MAP[item.leg] : null;
    if (leg && leg.mainOnly) return equipSlot === '主手';
    return equipSlot === '主手' || equipSlot === '副手';
  }
  if (item.slot === '副手') return equipSlot === '副手';
  return item.slot === equipSlot;
}

/* 裝備動作對照：主手有雙手杖(mainOnly)時唔俾副手卡死，自動退回背包 */
export function equipItemToSlot(item, targetSlot) {
  if (!itemFitsEquipSlot(item, targetSlot)) return false;

  if (targetSlot === '副手' && S.equipped['主手']?.leg && LEG_MAP[S.equipped['主手'].leg]?.mainOnly) {
    /* 若主手係雙手武器如碎星／千羽，按交接規格決定 7B：只佔主手，副手照常可裝！ */
  }

  const bagIdx = S.bag.findIndex((x) => x.id === item.id);
  if (bagIdx >= 0) S.bag.splice(bagIdx, 1);

  const prev = S.equipped[targetSlot];
  if (prev) S.bag.unshift(prev);
  S.equipped[targetSlot] = item;
  saveGame();
  return true;
}

export function unequipSlot(slot) {
  const cur = S.equipped[slot];
  if (!cur) return false;
  delete S.equipped[slot];
  S.bag.unshift(cur);
  saveGame();
  return true;
}

/* 洗裝通貨：變異結晶（白→藍）、混亂寶珠（重骰黃裝詞綴，唔郁插槽同寶石） */
export function applyTransmute(item) {
  if (!item || item.rarity !== 0 || S.transmute < 1) return false;
  S.transmute--;
  item.rarity = 1;
  item.affixes = rollAffixes(1, S.mapTier - 1);
  saveGame();
  return true;
}

export function applyChaos(item) {
  if (!item || item.rarity !== 2 || S.chaos < 1) return false;
  S.chaos--;
  item.affixes = rollAffixes(2, S.mapTier - 1);
  saveGame();
  return true;
}

export function smeltItem(item) {
  const idx = S.bag.findIndex((x) => x.id === item.id);
  if (idx < 0) return null;
  S.bag.splice(idx, 1);
  let msg = '';
  if (item.rarity === 3) {
    S.legShard += 4;
    msg = '熔煉傳奇：傳奇碎片 +4';
  } else if (item.rarity === 2) {
    S.essence += 3;
    if (Math.random() < 0.35) S.chaos += 1;
    msg = '熔煉黃裝：精華 +3';
  } else {
    S.essence += 1;
    if (Math.random() < 0.25) S.transmute += 1;
    msg = '熔煉裝備：精華 +1';
  }
  saveGame();
  return msg;
}

/* 開局配置（支援「流派試玩全傳奇開局」與「正式開荒開局」一鍵重置） */
export function resetStarterState(sandboxMode = true) {
  S.lv = 1;
  S.xp = 0;
  S.gold = sandboxMode ? 1500 : 120;
  S.transmute = sandboxMode ? 99 : 6;
  S.chaos = sandboxMode ? 99 : 3;
  S.legShard = sandboxMode ? 99 : 2;
  S.essence = sandboxMode ? 50 : 0;
  S.kills = 0;
  S.mapTier = 1;
  S.mapLoop = 1;
  S.talents = {};
  S.bonusTalentPts = sandboxMode ? 8 : 2;
  S.equipped = {};
  S.bag = [];
  S.sandboxStarter = sandboxMode;

  const starterSword = {
    id: ++itemSeq, name: '裂隙長劍', slot: '武器', wpnKind: 'sword', rarity: 1,
    affixes: rollAffixes(1, 0),
  };
  attachSockets(starterSword, 3, [[0, 1, 2]]);
  starterSword.socketedGems = ['endlessspin', 'wideimpact', 'hastecast'];
  S.equipped['主手'] = starterSword;

  const starterChest = {
    id: ++itemSeq, name: '旅人布衣', slot: '胸甲', rarity: 1,
    affixes: rollAffixes(1, 0),
  };
  attachSockets(starterChest, 3, [[0, 1], [2]]);
  starterChest.socketedGems = ['thunderchain', 'chainbounce', 'holyaegis'];
  S.equipped['胸甲'] = starterChest;

  if (sandboxMode) {
    /* 試玩版開局：28 件傳奇齊備＋暴君之劍兩把試雙持＋白／黃裝試通貨 */
    for (const leg of LEGENDARIES.filter((l) => l.p5)) {
      S.bag.push(makeLegendary(leg.key));
    }
    S.bag.push(makeLegendary('leg_tyrant'));
    S.bag.push(generateRandomItem(1, 0, '頭盔'));
    S.bag.push(generateRandomItem(1, 2, '手套'));
    S.bag.push(generateRandomItem(1, 2, '副手'));
  } else {
    S.bag.push(generateRandomItem(1, 0, '副手'));
    S.bag.push(generateRandomItem(1, 1, '鞋'));
    S.bag.push(generateRandomItem(1, 2, '戒指'));
  }

  ensureFriends();
  saveGame();
}

/* 真 localStorage 存檔與讀取 */
export function saveGame() {
  S.lastSaveTs = Date.now();
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ state: S, itemSeq }));
  } catch (_) {
    /* 瀏覽器無痕滿額時靜默略過 */
  }
}

export function loadGame() {
  ensureFriends();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) {
      resetStarterState(true);
      return { loaded: false, offlineSec: 0 };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.state) {
      resetStarterState(true);
      return { loaded: false, offlineSec: 0 };
    }
    const prevTs = parsed.state.lastSaveTs || Date.now();
    Object.assign(S, parsed.state);
    itemSeq = Math.max(itemSeq, (parsed.itemSeq || 100) + 1);
    ensureFriends();
    const offlineSec = Math.max(0, Math.min(8 * 3600, Math.floor((Date.now() - prevTs) / 1000)));
    return { loaded: true, offlineSec };
  } catch (_) {
    resetStarterState(true);
    return { loaded: false, offlineSec: 0 };
  }
}

/* 流派碼匯出／匯入（方便貼去聊天室一鍵套用！） */
export function exportBuildCode() {
  const payload = {
    h: S.hero,
    t: S.talents,
    e: Object.fromEntries(
      Object.entries(S.equipped).map(([slot, it]) => [
        slot,
        { l: it.leg || null, n: it.name, s: it.slot, r: it.rarity, g: it.socketedGems || [] },
      ])
    ),
  };
  const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
  return `[BUILD:${b64}]`;
}

export function importBuildCode(codeStr) {
  try {
    const m = codeStr.match(/\[BUILD:([A-Za-z0-9+/=]+)\]/);
    if (!m) return null;
    return JSON.parse(decodeURIComponent(escape(atob(m[1]))));
  } catch (_) {
    return null;
  }
}

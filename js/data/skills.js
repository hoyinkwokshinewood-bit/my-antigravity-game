/* 技能與輔助石資料庫：
   - 7 種傷害元素＋8 張命中爆效對照
   - 17 個標準全中文標籤（Ice 一律稱「冰冷」）
   - 19 招主動技能（第 3 階段新 7 核心技＋舊 12 擴充技並存）
   - 27 顆輔助石（新 7 核心＋舊 20 擴充，多標籤一律採「任一符合 any-match」）
   - 4 大動作原型（Spin_Channel / Melee_Swing / Cast_Forward / Cast_Ground）與前後搖基準 */

export const ELEM = {
  phys:   { key: 'phys',   name: '物理', color: '#e8a33d', hitVfx: 'hit-slash',     tag: 'Physical' },
  fire:   { key: 'fire',   name: '火焰', color: '#ff6b4a', hitVfx: 'hit-fire',      tag: 'Fire' },
  ice:    { key: 'ice',    name: '冰冷', color: '#4fc3e8', hitVfx: 'hit-ice',       tag: 'Cold' },
  bolt:   { key: 'bolt',   name: '閃電', color: '#f5c527', hitVfx: 'hit-lightning', tag: 'Lightning' },
  poison: { key: 'poison', name: '劇毒', color: '#7bc950', hitVfx: 'hit-poison',    tag: 'Poison' },
  arcane: { key: 'arcane', name: '秘法', color: '#ff8ac2', hitVfx: 'hit-holy',      tag: 'Arcane' },
  void:   { key: 'void',   name: '虛空', color: '#a46bff', hitVfx: 'hit-dark',      tag: 'Void' },
};

export const TAG_ZH = {
  Physical: '物理',
  Fire: '火焰',
  Cold: '冰冷',
  Lightning: '閃電',
  Poison: '劇毒',
  Holy: '神聖',
  Void: '虛空',
  Arcane: '秘法',
  Projectile: '投射物',
  AoE: '範圍',
  Melee: '近戰',
  Spell: '法術',
  Attack: '攻擊',
  Chaining: '連鎖',
  Channeling: '引導',
  Ground: '地面',
  Duration: '持續',
};

export function tagZh(tag) {
  return TAG_ZH[tag] || tag;
}

export const ARCHETYPES = {
  Spin_Channel: { name: '旋轉引導', wind: 0.11, rec: 0.09 },
  Melee_Swing:  { name: '近戰揮擊', wind: 0.15, rec: 0.13 },
  Cast_Forward: { name: '向前施放', wind: 0.18, rec: 0.15 },
  Cast_Ground:  { name: '地面施放', wind: 0.22, rec: 0.17 },
};

export const HERO_STATE_ZH = {
  Idle: '待機',
  Move: '移動',
  Attacking: '出招中',
  Channeling: '引導中',
  Dead: '復活中',
};

export const WEAPON_BASE_DMG = 32;

/* 19 招主動技能（核心 7 招排最前，方便玩家喺抽屜一開即見） */
export const SKILLS = {
  /* ---- 第 3 階段正規核心 7 招 ---- */
  endlessspin: {
    key: 'endlessspin', ch: '盡', name: '無盡迴旋', core: true,
    elem: 'phys', tags: ['Attack', 'Melee', 'Physical', 'AoE', 'Channeling'],
    arch: 'Spin_Channel', vfx: 'whirlwind-ring', plane: 'disc', spin: true,
    wpnMul: 0.8, baseCrit: 6, cd: 0.5, range: 104, mana: 5, chanCost: 5, chanSlow: 0.75,
    desc: '【開關引導】持續貼身旋轉斬擊，每 0.5 秒造成 80% 武器傷害（基礎暴擊 6%），引導時移速 75%。手動停定唔自動閂。',
  },
  stormslash: {
    key: 'stormslash', ch: '裂', name: '風暴裂地斬', core: true,
    elem: 'phys', tags: ['Attack', 'Melee', 'Physical', 'AoE'],
    arch: 'Melee_Swing', vfx: 'slashwave', plane: 'disc',
    wpnMul: 1.35, baseCrit: 7, cd: 1.1, range: 122, mana: 8,
    desc: '向前方扇形劈出狂暴震波，造成 135% 武器傷害（基礎暴擊 7%），打擊感厚重。',
  },
  frostnova: {
    key: 'frostnova', ch: '霜', name: '冰霜新星', core: true,
    elem: 'ice', tags: ['Spell', 'Cold', 'AoE'],
    arch: 'Cast_Ground', vfx: 'frostring', plane: 'disc',
    dmgMin: 22, dmgMax: 34, baseCrit: 6.5, cd: 1.25, range: 124, slow: 0.38, mana: 10,
    desc: '以自身為中心爆發寒霜冰環，造成 22–34 冰冷範圍傷害並減速敵人（基礎暴擊 6.5%）。',
  },
  icebolt: {
    key: 'icebolt', ch: '寒', name: '寒冰彈', core: true,
    elem: 'ice', tags: ['Spell', 'Cold', 'Projectile'],
    arch: 'Cast_Forward', vfx: 'iceburst', plane: 'proj',
    dmgMin: 18, dmgMax: 28, baseCrit: 6, cd: 0.92, range: 310, proj: true, pierceAll: true, projSpeed: 390, mana: 7,
    desc: '發射直線貫穿冰球，穿過路徑上所有敵人，造成 18–28 冰冷傷害（基礎暴擊 6%）。',
  },
  firebomb: {
    key: 'firebomb', ch: '焰', name: '烈焰爆彈', core: true,
    elem: 'fire', tags: ['Spell', 'Fire', 'Projectile', 'AoE'],
    arch: 'Cast_Forward', vfx: 'explosion', plane: 'proj',
    dmgMin: 20, dmgMax: 30, baseCrit: 5.5, cd: 1.08, range: 300, proj: true, aoeR: 74, projSpeed: 360, mana: 9,
    desc: '射出高熱火球，命中即劇烈爆炸，對周圍敵人造成 20–30 火焰範圍傷害。',
  },
  thunderchain: {
    key: 'thunderchain', ch: '霆', name: '雷霆連鎖', core: true,
    elem: 'bolt', tags: ['Spell', 'Lightning', 'Chaining'],
    arch: 'Cast_Forward', vfx: 'chainlightning', plane: 'beam',
    dmgMin: 12, dmgMax: 38, baseCrit: 6, cd: 1.02, range: 285, chains: 4, mana: 10,
    desc: '釋放高壓電弧喺敵群之間自動彈跳 4 次，每跳造成 12–38 閃電傷害。',
  },
  phantomblades: {
    key: 'phantomblades', ch: '影', name: '幻影飛刃', core: true,
    elem: 'phys', tags: ['Spell', 'Physical', 'Projectile'],
    arch: 'Cast_Forward', vfx: 'slashwave', plane: 'proj',
    dmgMin: 14, dmgMax: 20, baseCrit: 7, cd: 0.98, range: 270, proj: true, count: 5, fanSpread: 0.62, projSpeed: 430, mana: 8,
    desc: '向前方扇形齊射 5 把幻影飛刀，每把造成 14–20 物理傷害（基礎暴擊 7%）。',
  },

  /* ---- 擴充技能庫 12 招（全部保留並存） ---- */
  whirlwind: {
    key: 'whirlwind', ch: '旋', name: '旋風斬',
    elem: 'phys', tags: ['Physical', 'Melee', 'AoE', 'Attack'],
    arch: 'Spin_Channel', vfx: 'whirlwind-ring', plane: 'disc', spin: true,
    dmg: 30, baseCrit: 5.5, cd: 0.85, range: 100, mana: 6,
    desc: '經典單次迴旋斬擊身邊敵群，配《烈焰之心》可化作火焰龍捲。',
  },
  chain: {
    key: 'chain', ch: '雷', name: '電弧閃電鏈',
    elem: 'bolt', tags: ['Lightning', 'Spell', 'Chaining'],
    arch: 'Cast_Forward', vfx: 'lightning', plane: 'beam',
    dmg: 22, baseCrit: 5.5, cd: 1.0, range: 275, chains: 3, mana: 9,
    desc: '經典閃電鏈喺怪群間跳躍傳導 3 次，清群穩定。',
  },
  meteor: {
    key: 'meteor', ch: '隕', name: '隕石火雨',
    elem: 'fire', tags: ['Fire', 'AoE', 'Spell', 'Ground', 'Duration'],
    arch: 'Cast_Ground', vfx: 'meteor', plane: 'vert',
    dmg: 26, baseCrit: 5.5, cd: 1.32, range: 300, count: 3, aoeR: 68, groundDur: 2.8, mana: 14,
    desc: '召喚 3 顆天降隕石轟炸敵群，落地留下持續燃燒火地。',
  },
  frost: {
    key: 'frost', ch: '冰', name: '冰霜爆環',
    elem: 'ice', tags: ['Cold', 'AoE', 'Spell'],
    arch: 'Cast_Ground', vfx: 'iceburst', plane: 'disc',
    dmg: 20, baseCrit: 5.5, cd: 1.22, range: 118, slow: 0.45, mana: 10,
    desc: '擴充版重減速冰環，爆發寒氣重創並大幅緩速近身敵人。',
  },
  swords: {
    key: 'swords', ch: '劍', name: '召喚飛劍陣',
    elem: 'arcane', tags: ['Arcane', 'Projectile', 'Spell', 'Duration'],
    arch: 'Cast_Forward', vfx: 'arcane', plane: 'proj',
    dmg: 17, baseCrit: 6, cd: 1.08, range: 290, proj: true, count: 3, homing: true, projSpeed: 370, mana: 11,
    desc: '喚出秘法飛劍自動追蹤索敵穿刺，安逸清場。',
  },
  toxicrain: {
    key: 'toxicrain', ch: '毒', name: '毒雨',
    elem: 'poison', tags: ['Poison', 'Projectile', 'AoE', 'Spell', 'Ground', 'Duration'],
    arch: 'Cast_Ground', vfx: 'poison', plane: 'disc',
    dmg: 14, baseCrit: 5, cd: 1.28, range: 290, count: 4, aoeR: 62, groundDur: 3.0, poison: true, mana: 12,
    desc: '拋射毒孢子落入怪群爆開並留下劇毒地面，令敵人持續中毒。',
  },
  bladevortex: {
    key: 'bladevortex', ch: '渦', name: '刀刃漩渦',
    elem: 'phys', tags: ['Physical', 'AoE', 'Attack', 'Duration'],
    arch: 'Spin_Channel', vfx: 'vortex', plane: 'disc', spin: true,
    dmg: 15, baseCrit: 6, cd: 1.5, range: 102, blades: 10, orbitDur: 4.0, mana: 13,
    desc: '喚出飛刀環繞自身高速旋轉 4 秒，跑圖貼身即絞碎怪群。',
  },
  spark: {
    key: 'spark', ch: '花', name: '電火花',
    elem: 'bolt', tags: ['Lightning', 'Projectile', 'Spell', 'Chaining'],
    arch: 'Cast_Forward', vfx: 'starburst', plane: 'proj',
    dmg: 16, baseCrit: 5.5, cd: 0.94, range: 315, proj: true, count: 3, bounces: 3, projSpeed: 330, mana: 7,
    desc: '放出多顆電火花喺戰場亂彈連鎖，滿屏電光清圖。',
  },
  flicker: {
    key: 'flicker', ch: '閃', name: '閃爍打擊',
    elem: 'phys', tags: ['Physical', 'Melee', 'Attack'],
    arch: 'Melee_Swing', vfx: 'slashwave', plane: 'disc',
    dmg: 34, baseCrit: 6.5, cd: 1.15, range: 310, jumps: 4, mana: 11,
    desc: '瞬移閃現至敵人身邊連續斬擊，無視地形距離極速刷怪。',
  },
  detonate: {
    key: 'detonate', ch: '爆', name: '屍爆',
    elem: 'fire', tags: ['Fire', 'AoE', 'Spell'],
    arch: 'Cast_Ground', vfx: 'explosion', plane: 'disc',
    dmg: 25, baseCrit: 5.5, cd: 1.1, range: 255, corpsePct: 0.35, mana: 10,
    desc: '直接引爆目標並喺擊殺時觸發屍體連鎖爆破（附加死者最大生命傷害）。',
  },
  tornadoshot: {
    key: 'tornadoshot', ch: '箭', name: '龍捲箭雨',
    elem: 'phys', tags: ['Physical', 'Projectile', 'Attack', 'AoE'],
    arch: 'Cast_Forward', vfx: 'tornado', plane: 'proj',
    dmg: 18, baseCrit: 6, cd: 1.25, range: 305, proj: true, count: 4, fanSpread: 0.45, projSpeed: 400, mana: 12,
    desc: '射出分裂狂風箭雨，命中後捲起小型龍捲持續撕裂附近敵人。',
  },
  flameaura: {
    key: 'flameaura', ch: '環', name: '烈焰光環',
    elem: 'fire', tags: ['Fire', 'AoE', 'Spell', 'Duration', 'Channeling'],
    arch: 'Spin_Channel', vfx: 'flamering', plane: 'disc',
    dmg: 16, baseCrit: 5, cd: 0.5, range: 110, mana: 6, chanCost: 5, chanSlow: 0.85,
    desc: '【開關引導】開啟灼熱火環跟隨自身持續焚燒周圍敵人，純跑圖流首選。',
  },
};

/* 27 顆輔助石（核心 7 顆排頭；多標籤要求一律任一符合 any-match） */
export const SUPPORTS = [
  /* ---- 第 3 階段核心 7 顆 ---- */
  { key: 'critcharge',  core: true, requiresTags: ['Attack', 'Spell'], name: '暴擊充能', desc: '基礎暴擊率 +2.5%，暴擊傷害 +45%' },
  { key: 'hastecast',   core: true, requiresTags: ['Attack', 'Spell'], name: '急速施放', desc: '攻擊與施法速度 +25%（Increased）' },
  { key: 'multisplit',  core: true, requiresTags: ['Projectile'],      name: '多重分裂', desc: '額外投射物 +2，總傷害 −20%（Less）' },
  { key: 'wideimpact',  core: true, requiresTags: ['AoE'],             name: '廣域衝擊', desc: '範圍半徑 +35%，魔力消耗 ×1.2', manaMul: 1.2 },
  { key: 'chainbounce', core: true, requiresTags: ['Projectile', 'Chaining'], name: '連鎖彈跳', desc: '額外連鎖彈跳 +2，總傷害 −15%（Less）' },
  { key: 'frostpierce', core: true, requiresTags: ['Cold'],            name: '極寒穿透', desc: '［冰冷］傷害 +25% More，無視 20% 冰抗' },
  { key: 'elemfocus',   core: true, requiresTags: ['Fire', 'Cold', 'Lightning'], name: '元素聚能', desc: '元素總傷害 +35% More，無法造成異常減速／中毒' },

  /* ---- 擴充輔助庫 20 顆 ---- */
  { key: 'split',       requiresTags: ['Projectile'], name: '分裂',       desc: '投射物 +2，總傷害 −22%（Less）' },
  { key: 'fork',        requiresTags: ['Projectile'], name: '叉射',       desc: '投射物命中後分裂叉射附近目標（55% 傷害）' },
  { key: 'pierce',      requiresTags: ['Projectile'], name: '穿透',       desc: '穿透目標 +2，傷害 +12% Increased' },
  { key: 'chainm',      requiresTags: ['Chaining', 'Projectile'], name: '連鎖加段', desc: '連鎖跳躍次數 +3，總傷害 −10%（Less）' },
  { key: 'echo',        requiresTags: ['Spell'],      name: '法術回響',   desc: '施放時 24% 機率即刻免費重施一次' },
  { key: 'multistrike', requiresTags: ['Attack'],     name: '連擊重複',   desc: '每次出招額外追加一擊（60% 傷害）' },
  { key: 'gmp',         requiresTags: ['Projectile'], name: '高階多重投射', desc: '投射物 +3，總傷害 −18%（Less）' },
  { key: 'area',        requiresTags: ['AoE'],        name: '範圍擴大',   desc: '作用範圍 +50%，魔力消耗 ×1.2', manaMul: 1.2 },
  { key: 'focus',       requiresTags: ['AoE'],        name: '集中效應',   desc: '範圍 −28%，總傷害 +45% More，魔力消耗 ×1.15', manaMul: 1.15 },
  { key: 'convPF',      requiresTags: ['Physical'],   name: '物轉火',     desc: '物理傷害 100% 轉為火焰傷害（可連環轉換）' },
  { key: 'convFI',      requiresTags: ['Fire'],       name: '火轉冰',     desc: '火焰傷害 100% 轉為冰冷傷害（可連環轉換）' },
  { key: 'convIB',      requiresTags: ['Cold'],       name: '冰轉雷',     desc: '冰冷傷害 100% 轉為閃電傷害' },
  { key: 'nova',        requiresTags: [],             name: '擊中觸發新星', desc: '施放時 25% 機率喺自身爆發元素新星' },
  { key: 'critboom',    requiresTags: [],             name: '暴擊引爆',   desc: '暴擊命中引爆目標造成 35% 範圍傷害' },
  { key: 'movecast',    requiresTags: [],             name: '移動施放',   desc: '引導減速減半，傷害 +15% Increased' },
  { key: 'ground',      requiresTags: ['AoE'],        name: '持續地面',   desc: '命中位置留下 3 秒持續傷害區域' },
  { key: 'trigger',     requiresTags: ['Spell'],      name: '觸發飛劍',   desc: '施放時 30% 機率額外射出一柄秘法飛劍' },
  { key: 'leech',       requiresTags: [],             name: '生命偷取',   desc: '造成傷害嘅 3.5% 轉為生命回復' },
  { key: 'charge',      requiresTags: [],             name: '蓄力爆發',   desc: '每第 4 次施放總傷害 ×2.4 大爆發' },
  { key: 'petres',      requiresTags: [],             name: '寵物共鳴',   desc: '出戰寵物會同步追加一次協同攻擊（45% 傷害）' },
];

export const SUPPORT_MAP = Object.fromEntries(SUPPORTS.map((m) => [m.key, m]));

/* 世界資料表：
   - 6 位可玩 24 格英雄（包含母檔全新接入第 6 英雄「夜璃 · 虛空魔導師」）
   - T1–T6 全六層裂隙地圖（接入母檔 T4 荒漠、T5 暗影、T6 風暴地面圖＋專屬 24 格巨型 Boss）
   - 24 格動態寵物（接入母檔 firefox24 與 crystalfairy24）
   - 第 7 階段「三環星座天賦盤」（赤紅戰魂／蒼藍秘法／翠綠疾影＋三大核心節點《雙星共鳴》《超頻法陣》《彈幕風暴》）
   - AI 居民聊天室與好友拍檔（全部綁定真實 24 格英雄精靈，零火柴人） */

export const HEROES = [
  {
    id: 0, spr: 'swordswoman', name: '小嵐', title: '紅蓮大劍士', color: '#ff5a3c',
    trait: '疾風連擊',
    traitDesc: '每次出招 18% 機率追加一記疾風斬（70% 傷害），［近戰］攻速 +8%。',
    desc: '紅髮大劍少女，轉起旋風斬上嚟連自己都停唔到。',
    defaultSkill: 'endlessspin',
  },
  {
    id: 1, spr: 'mage', name: '蜜柑', title: '星紋元素師', color: '#4a7de0',
    trait: '元素共鳴',
    traitDesc: '火焰／冰冷／閃電技能傷害 +22% Increased，每秒魔力回復 +2。',
    desc: '藍袍小法師，最鍾意試唔同元素轉換將滿屏技能變色。',
    defaultSkill: 'frostnova',
  },
  {
    id: 2, spr: 'archer', name: '小箭', title: '翠風神射手', color: '#57b24a',
    trait: '鷹眼穿楊',
    traitDesc: '所有［投射物］技能額外 +1 發投射物，投射物傷害 +15% Increased。',
    desc: '綠衣弓手少年，配碎星法杖或者千羽長弓可以射滿成個畫面。',
    defaultSkill: 'phantomblades',
  },
  {
    id: 3, spr: 'healer', name: '小祈', title: '晨光聖司祭', color: '#f2b830',
    trait: '治癒恩典',
    traitDesc: '全技能自帶 2.5% 生命偷取，每秒額外回復 2% 最大生命，範圍 +12%。',
    desc: '溫柔補師少女，企喺怪堆中間都穩如泰山，副本最搶手。',
    defaultSkill: 'thunderchain',
  },
  {
    id: 4, spr: 'knight', name: '阿嶽', title: '磐石守護騎', color: '#7b8798',
    trait: '鋼鐵壁壘',
    traitDesc: '最大生命 +35% Increased，受擊時向周圍反彈 30% 物理範圍傷害。',
    desc: '重甲盾騎士，配荊棘壁壘同不屈重甲可以企定彈死成群怪。',
    defaultSkill: 'stormslash',
  },
  {
    id: 5, spr: 'voidmage', name: '夜璃', title: '虛空魔導師', color: '#9b5de5',
    trait: '暗星裂變',
    traitDesc: '［法術］基礎暴擊率 +2.5%，［虛空／秘法］傷害 +25% Increased，擊殺回復 2.5 MP。',
    desc: '【母檔新英雄】操縱紫黑裂隙嘅神秘少女，同《灰燼之心》《虛空之眼》天生絕配！',
    defaultSkill: 'firebomb',
  },
];

/* T1–T6 六大裂隙地圖（全部遵守 Method-A：地面純平鋪插畫，12 種立體 Prop 獨立碰撞＋Y 軸前後排序） */
export const MAPS = {
  1: {
    tier: 1, name: '裂隙 T1 · 微風草原', unlockLv: 1,
    tags: ['需要［範圍］清群', '怪群密集', '新手刷寶'],
    hpMul: 1.0, dmgMul: 1.0, xpMul: 1.0, goldMul: 1.0, tierBonus: 0,
    bgTint: '#5fa852',
    props: ['tree', 'sakura', 'bush', 'rocks', 'pillar', 'statue'],
    monsters: [
      { name: '火史萊姆', spr: 'slime',    hp: 65,  dmg: 7,  speed: 64, weight: 0.7 },
      { name: '草原哥布林', spr: 'goblin', hp: 78,  dmg: 9,  speed: 78, weight: 0.85 },
      { name: '雷光毒菇', spr: 'mushroom', hp: 85,  dmg: 8,  speed: 58, weight: 0.9 },
      { name: '夜翼小蝠', spr: 'bat',      hp: 60,  dmg: 8,  speed: 92, weight: 0.6 },
    ],
    boss: { name: '水晶巨像', spr: 'crystalgolem', hp: 1150, dmg: 22, speed: 52, scale: 1.55 },
  },
  2: {
    tier: 2, name: '裂隙 T2 · 熔火裂隙', unlockLv: 1,
    tags: ['需要火抗', '精英高頻出沒', '盛產火焰／地面傳奇'],
    hpMul: 2.6, dmgMul: 1.65, xpMul: 1.9, goldMul: 1.8, tierBonus: 1,
    bgTint: '#8a3f28',
    props: ['rocks', 'deadtree', 'torch', 'pillar', 'wall', 'tablet'],
    monsters: [
      { name: '熔岩獵犬', spr: 'lavahound', hp: 88,  dmg: 11, speed: 88, weight: 0.9 },
      { name: '熔火史萊姆', spr: 'slime',   hp: 76,  dmg: 9,  speed: 66, weight: 0.75 },
      { name: '灰燼獸人', spr: 'orc',       hp: 110, dmg: 13, speed: 65, weight: 1.25 },
      { name: '熔岩石像鬼', spr: 'gargoyle', hp: 96, dmg: 12, speed: 74, weight: 1.1 },
    ],
    boss: { name: '熔岩巨像', spr: 'sandgolem', hp: 1500, dmg: 26, speed: 56, scale: 1.6 },
  },
  3: {
    tier: 3, name: '裂隙 T3 · 寒霜深淵', unlockLv: 1,
    tags: ['精英帶寒冰護盾', '需要爆發輸出', '盛產暴君之劍／極光'],
    hpMul: 5.5, dmgMul: 2.4, xpMul: 3.2, goldMul: 2.9, tierBonus: 2,
    bgTint: '#3e6d9c',
    props: ['crystal', 'pillar', 'deadtree', 'statue', 'rocks', 'arch'],
    monsters: [
      { name: '極寒霜狼', spr: 'frostwolf', hp: 94,  dmg: 12, speed: 92, weight: 0.9 },
      { name: '冰晶毒蛛', spr: 'spider',    hp: 84,  dmg: 11, speed: 84, weight: 0.85 },
      { name: '霜骨骷髏', spr: 'skeleton',  hp: 98,  dmg: 13, speed: 72, weight: 0.95 },
      { name: '寒霜石像鬼', spr: 'gargoyle', hp: 115, dmg: 14, speed: 74, weight: 1.15 },
    ],
    boss: { name: '寒霜魔像', spr: 'gargoyle', hp: 1750, dmg: 28, speed: 60, scale: 1.65, shieldPct: 0.25 },
  },
  4: {
    tier: 4, name: '裂隙 T4 · 荒漠遺蹟', unlockLv: 1,
    tags: ['高物理衝擊', '重甲怪群', '盛產近戰暴擊／反傷傳奇'],
    hpMul: 10.5, dmgMul: 3.3, xpMul: 5.2, goldMul: 4.5, tierBonus: 3,
    bgTint: '#b5894a',
    props: ['pillar', 'arch', 'wall', 'tablet', 'rocks', 'deadtree'],
    monsters: [
      { name: '荒漠毒蠍', spr: 'scorpion',  hp: 105, dmg: 14, speed: 84, weight: 1.0 },
      { name: '流沙魔像', spr: 'sandgolem', hp: 135, dmg: 16, speed: 58, weight: 1.4 },
      { name: '遺蹟骷髏兵', spr: 'skeleton', hp: 96, dmg: 13, speed: 76, weight: 0.9 },
      { name: '狂沙獸人', spr: 'orc',       hp: 122, dmg: 15, speed: 68, weight: 1.3 },
    ],
    boss: { name: '沙漠巨像', spr: 'desertcolossus', hp: 2100, dmg: 32, speed: 54, scale: 1.72 },
  },
  5: {
    tier: 5, name: '裂隙 T5 · 暗影裂隙', unlockLv: 1,
    tags: ['高閃避鬼影', '持續暗影侵蝕', '盛產虛空／秘法傳奇'],
    hpMul: 19.0, dmgMul: 4.5, xpMul: 8.5, goldMul: 7.0, tierBonus: 4,
    bgTint: '#2b1e3d',
    props: ['crystal', 'arch', 'tablet', 'torch', 'deadtree', 'statue'],
    monsters: [
      { name: '暗影怨靈', spr: 'shadowwraith', hp: 98,  dmg: 16, speed: 94, weight: 0.7 },
      { name: '虛空小鬼', spr: 'voidimp',      hp: 88,  dmg: 15, speed: 96, weight: 0.75 },
      { name: '深淵夜蝠', spr: 'bat',          hp: 82,  dmg: 14, speed: 102, weight: 0.65 },
      { name: '暗影魔蛛', spr: 'spider',       hp: 112, dmg: 16, speed: 86, weight: 0.9 },
    ],
    boss: { name: '暗影君主', spr: 'shadowmonarch', hp: 2450, dmg: 36, speed: 66, scale: 1.72 },
  },
  6: {
    tier: 6, name: '裂隙 T6 · 風暴天穹', unlockLv: 1,
    tags: ['高壓雷暴環境', '極速精英群', '盛產碎星／雷鳴／風暴傳奇'],
    hpMul: 34.0, dmgMul: 6.0, xpMul: 14.0, goldMul: 11.5, tierBonus: 5,
    bgTint: '#1f3652',
    props: ['crystal', 'pillar', 'arch', 'statue', 'tablet', 'torch'],
    monsters: [
      { name: '風暴元素', spr: 'stormelemental', hp: 115, dmg: 18, speed: 88, weight: 0.95 },
      { name: '雷霆戰狼', spr: 'thunderwolf',    hp: 108, dmg: 18, speed: 104, weight: 0.95 },
      { name: '天穹石像鬼', spr: 'gargoyle',     hp: 128, dmg: 19, speed: 82, weight: 1.15 },
      { name: '雷鳴孢子獸', spr: 'mushroom',     hp: 102, dmg: 16, speed: 70, weight: 0.9 },
    ],
    boss: { name: '風暴古龍', spr: 'stormdragon', hp: 2900, dmg: 42, speed: 68, scale: 1.82, shieldPct: 0.3 },
  },
};

/* 24 格寵物庫（前兩隻直接用母檔全新 24 格寵物精靈！） */
export const PETS = [
  {
    id: 'firefox', name: '火絨小狐', spr: 'firefox', isPetFolder: true, cost: 0,
    passive: '全元素與火焰傷害 +14% Increased，每 2.2 秒噴出狐火協同攻擊',
    mods: [{ stat: 'dmg', type: 'Increased', val: 14 }],
    elem: 'fire',
    desc: '【24格真圖寵】毛茸茸嘅火焰小狐狸，開局即送陪你刷爆裂隙！',
  },
  {
    id: 'crystalfairy', name: '水晶小精靈', spr: 'crystalfairy', isPetFolder: true, cost: 6,
    passive: '最大魔力 +25、每秒魔力回復 +2.5，施法與攻速 +10% Increased',
    mods: [{ stat: 'maxmp', type: 'Flat', val: 25 }, { stat: 'speed', type: 'Increased', val: 10 }],
    elem: 'arcane',
    desc: '【24格真圖寵】閃閃發光嘅水晶妖精，高耗魔流派最佳拍檔。',
  },
  {
    id: 'bobo', name: '啵啵史萊姆', spr: 'slime', isPetFolder: false, cost: 4,
    passive: '每秒生命回復 +8，最大生命 +45',
    mods: [{ stat: 'liferegen', type: 'Flat', val: 8 }, { stat: 'hp', type: 'Flat', val: 45 }],
    elem: 'poison',
    desc: '軟淋淋好治癒，幫你穩住血線掛高階圖。',
  },
  {
    id: 'frostpup', name: '霜角雪狼', spr: 'frostwolf', isPetFolder: false, cost: 8,
    passive: '基礎暴擊率 +2%，［冰冷］傷害 +18% Increased',
    mods: [{ stat: 'crit', type: 'Flat', val: 2 }, { stat: 'dmg', type: 'Increased', val: 18, tags: ['Cold'] }],
    elem: 'ice',
    desc: '雙持暴君之劍流派最愛嘅暴擊冰狼拍檔。',
  },
  {
    id: 'thunderpup', name: '雷尾電狼', spr: 'thunderwolf', isPetFolder: false, cost: 10,
    passive: '移動速度 +10% Increased，［閃電／連鎖］傷害 +18% Increased',
    mods: [{ stat: 'runSpeed', type: 'Increased', val: 10 }, { stat: 'dmg', type: 'Increased', val: 18, tags: ['Lightning', 'Chaining'] }],
    elem: 'bolt',
    desc: '奔跑時帶起金色電花，極速刷圖首選。',
  },
];

/* 第 7 階段：三環星座天賦盤（赤紅戰魂／蒼藍秘法／翠綠疾影；內環 → 中環 → 外環核心節點） */
export const CONSTELLATIONS = [
  {
    key: 'red',
    name: '赤紅戰魂',
    sub: '近戰 · 暴擊 · 雙星觸發',
    color: '#ff5c77',
    icon: 'assets/talents/talent-warsoul-sword.png',
    links: [['r1', 'r2'], ['r1', 'r3'], ['r2', 'r4'], ['r3', 'r5'], ['r4', 'r_key'], ['r5', 'r_key']],
    nodes: [
      { key: 'r1', ring: 1, x: 50, y: 84, max: 3, name: '戰魂覺醒', icon: 'assets/talents/talent-warsoul-sword.png',
        desc: '每級：［攻擊／近戰］傷害 +10% Increased，最大生命 +20',
        mods: (lv) => [{ stat: 'dmg', type: 'Increased', val: 10 * lv, tags: ['Attack', 'Melee'] }, { stat: 'hp', type: 'Flat', val: 20 * lv }] },
      { key: 'r2', ring: 2, x: 25, y: 61, max: 3, req: 'r1', name: '致命鋒芒', icon: 'assets/talents/talent-crit-star.png',
        desc: '每級：基礎暴擊率 +1.5%，暴擊傷害 +18%',
        mods: (lv) => [{ stat: 'crit', type: 'Flat', val: 1.5 * lv }, { stat: 'critDmg', type: 'Flat', val: 0.18 * lv }] },
      { key: 'r3', ring: 2, x: 75, y: 61, max: 3, req: 'r1', name: '狂戰血脈', icon: 'assets/talents/talent-life-heart.png',
        desc: '每級：生命偷取 +1.2%，最大生命 +10% Increased',
        mods: (lv) => [{ stat: 'leech', type: 'Flat', val: 0.012 * lv }, { stat: 'hp', type: 'Increased', val: 10 * lv }] },
      { key: 'r4', ring: 2, x: 28, y: 38, max: 2, req: 'r2', name: '疾風劍舞', icon: 'assets/talents/talent-swift-leaf.png',
        desc: '每級：攻擊速度 +12% Increased，［範圍］半徑 +8%',
        mods: (lv) => [{ stat: 'speed', type: 'Increased', val: 12 * lv, tags: ['Attack'] }, { stat: 'radius', type: 'Increased', val: 8 * lv }] },
      { key: 'r5', ring: 2, x: 72, y: 38, max: 2, req: 'r3', name: '不滅戰意', icon: 'assets/talents/talent-life-heart.png',
        desc: '每級：承受傷害 -5% Less，每秒生命回復 +6',
        mods: (lv) => [{ stat: 'dmgTaken', type: 'Less', val: 5 * lv }, { stat: 'liferegen', type: 'Flat', val: 6 * lv }] },
      { key: 'r_key', ring: 3, x: 50, y: 17, max: 1, req: ['r4', 'r5'], keystone: true, name: '核心 · 雙星共鳴', icon: 'assets/talents/talent-crit-star.png',
        desc: '【星座核心】所有傳奇觸發技能 ICD 縮減 20%（例：雙持暴君之劍 0.25s → 0.20s）；裝備副手時攻速與施法速度 +15% Increased！',
        mods: (lv) => lv ? [{ stat: 'speed', type: 'Increased', val: 15 }] : [] },
    ],
  },
  {
    key: 'blue',
    name: '蒼藍秘法',
    sub: '法術 · 元素 · 超頻爆發',
    color: '#4ea8ff',
    icon: 'assets/talents/talent-arcane-orb.png',
    links: [['b1', 'b2'], ['b1', 'b3'], ['b2', 'b4'], ['b3', 'b5'], ['b4', 'b_key'], ['b5', 'b_key']],
    nodes: [
      { key: 'b1', ring: 1, x: 50, y: 84, max: 3, name: '秘法泉源', icon: 'assets/talents/talent-arcane-orb.png',
        desc: '每級：［法術］傷害 +10% Increased，最大魔力 +18',
        mods: (lv) => [{ stat: 'dmg', type: 'Increased', val: 10 * lv, tags: ['Spell'] }, { stat: 'maxmp', type: 'Flat', val: 18 * lv }] },
      { key: 'b2', ring: 2, x: 25, y: 61, max: 3, req: 'b1', name: '元素洪流', icon: 'assets/talents/talent-arcane-orb.png',
        desc: '每級：元素與虛空傷害 +12% Increased',
        mods: (lv) => [{ stat: 'dmg', type: 'Increased', val: 12 * lv, tags: ['Fire', 'Cold', 'Lightning', 'Void', 'Arcane'] }] },
      { key: 'b3', ring: 2, x: 75, y: 61, max: 3, req: 'b1', name: '時光沙漏', icon: 'assets/talents/talent-cooldown-hourglass.png',
        desc: '每級：技能冷卻縮減 5% Less，施法速度 +8% Increased',
        mods: (lv) => [{ stat: 'cd', type: 'Less', val: 5 * lv }, { stat: 'speed', type: 'Increased', val: 8 * lv, tags: ['Spell'] }] },
      { key: 'b4', ring: 2, x: 28, y: 38, max: 2, req: 'b2', name: '星域擴張', icon: 'assets/talents/talent-crit-star.png',
        desc: '每級：［範圍］半徑 +14% Increased，［連鎖］傷害 +12% Increased',
        mods: (lv) => [{ stat: 'radius', type: 'Increased', val: 14 * lv }, { stat: 'dmg', type: 'Increased', val: 12 * lv, tags: ['Chaining'] }] },
      { key: 'b5', ring: 2, x: 72, y: 38, max: 2, req: 'b3', name: '冥想迴路', icon: 'assets/talents/talent-cooldown-hourglass.png',
        desc: '每級：［引導／持續］傷害 +15% Increased，最大魔力 +20',
        mods: (lv) => [{ stat: 'dmg', type: 'Increased', val: 15 * lv, tags: ['Channeling', 'Duration'] }, { stat: 'maxmp', type: 'Flat', val: 20 * lv }] },
      { key: 'b_key', ring: 3, x: 50, y: 17, max: 1, req: ['b4', 'b5'], keystone: true, name: '核心 · 超頻法陣', icon: 'assets/talents/talent-arcane-orb.png',
        desc: '【星座核心】所有［法術］總傷害 +28% More！魔力消耗 ×1.2，但每秒魔力回復額外提升 +35%。',
        mods: (lv) => lv ? [{ stat: 'dmg', type: 'More', val: 28, tags: ['Spell'] }] : [] },
    ],
  },
  {
    key: 'green',
    name: '翠綠疾影',
    sub: '投射物 · 移速 · 彈幕刷寶',
    color: '#23d19c',
    icon: 'assets/talents/talent-swift-leaf.png',
    links: [['g1', 'g2'], ['g1', 'g3'], ['g2', 'g4'], ['g3', 'g5'], ['g4', 'g_key'], ['g5', 'g_key']],
    nodes: [
      { key: 'g1', ring: 1, x: 50, y: 84, max: 3, name: '疾風步伐', icon: 'assets/talents/talent-swift-leaf.png',
        desc: '每級：移動速度 +7% Increased，［投射物］傷害 +9% Increased',
        mods: (lv) => [{ stat: 'runSpeed', type: 'Increased', val: 7 * lv }, { stat: 'dmg', type: 'Increased', val: 9 * lv, tags: ['Projectile'] }] },
      { key: 'g2', ring: 2, x: 25, y: 61, max: 3, req: 'g1', name: '精準獵殺', icon: 'assets/talents/talent-crit-star.png',
        desc: '每級：基礎暴擊率 +1.2%，［投射物］暴擊傷害 +20%',
        mods: (lv) => [{ stat: 'crit', type: 'Flat', val: 1.2 * lv }, { stat: 'critDmg', type: 'Flat', val: 0.2 * lv, tags: ['Projectile'] }] },
      { key: 'g3', ring: 2, x: 75, y: 61, max: 3, req: 'g1', name: '尋寶獵人', icon: 'assets/talents/talent-cooldown-hourglass.png',
        desc: '每級：金幣掉落 +18% Increased，全抗性 +5%',
        mods: (lv) => [{ stat: 'gold', type: 'Increased', val: 18 * lv }, { stat: 'allres', type: 'Flat', val: 5 * lv }] },
      { key: 'g4', ring: 2, x: 28, y: 38, max: 2, req: 'g2', name: '連珠疾射', icon: 'assets/talents/talent-warsoul-sword.png',
        desc: '每級：攻速與施法速度 +10% Increased',
        mods: (lv) => [{ stat: 'speed', type: 'Increased', val: 10 * lv }] },
      { key: 'g5', ring: 2, x: 72, y: 38, max: 2, req: 'g3', name: '靈獸羈絆', icon: 'assets/talents/talent-life-heart.png',
        desc: '每級：出戰寵物被動與傷害效果 +25%，最大生命 +30',
        mods: (lv) => [{ stat: 'hp', type: 'Flat', val: 30 * lv }, { stat: 'dmg', type: 'Increased', val: 8 * lv }] },
      { key: 'g_key', ring: 3, x: 50, y: 17, max: 1, req: ['g4', 'g5'], keystone: true, name: '核心 · 彈幕風暴', icon: 'assets/talents/talent-swift-leaf.png',
        desc: '【星座核心】所有［投射物］技能額外投射物 +2！移動速度 +14% Increased，投射物飛行速度 +30%。',
        mods: (lv) => lv ? [{ stat: 'projCount', type: 'Flat', val: 2, tags: ['Projectile'] }, { stat: 'runSpeed', type: 'Increased', val: 14 }] : [] },
    ],
  },
];

/* AI 好友／隊友（全員對應真實 24 格英雄精靈，聊天頭像＋副本出戰皆為真圖精靈！） */
export const FRIENDS = [
  { id: 'tang',  name: '糖糖', spr: 'knight',      role: '坦克', job: '磐石重騎', color: '#7fb2f0', line: '企最前嗰個就係我，Boss 大招交俾我頂！' },
  { id: 'bao',   name: '阿包', spr: 'healer',      role: '補師', job: '晨光司祭', color: '#8fe3b0', line: '邊個紅血嗌一聲，驅散同奶量管夠～' },
  { id: 'kui',   name: '小葵', spr: 'mage',        role: '輸出', job: '雷鳴法師', color: '#ffd166', line: '啱啱試咗雷鳴護手配雷霆連鎖，金色電弧彈到停唔到！' },
  { id: 'cha',   name: '叉燒', spr: 'swordswoman', role: '輸出', job: '雙持劍士', color: '#ff9d7a', line: '雙持兩把暴君之劍轉無盡迴旋，成個畫面都係寒冰彈！' },
  { id: 'yeli',  name: '阿夜', spr: 'voidmage',    role: '輸出', job: '虛空術士', color: '#c49bff', line: '灰燼之心將烈焰爆彈轉晒做紫黑虛空爆破，清圖快到癲。' },
  { id: 'jian',  name: '阿箭', spr: 'archer',      role: '輸出', job: '疾風獵手', color: '#95e06c', line: '碎星法杖 360 度 Nova 加彈幕風暴天賦，企喺中間就清場！' },
];

export const FRIEND_MAP = Object.fromEntries(FRIENDS.map((f) => [f.id, f]));

export const AMBIENT_CHAT_LINES = [
  ['world', 'cha',  '雙持暴君之劍再點埋星座《雙星共鳴》，0.2秒觸發一次冰霜新星爽到震！'],
  ['world', 'kui',  'T6 風暴古龍真係好型，啱啱跌咗橙光柱《碎星法杖》！'],
  ['world', 'yeli', '新英雄夜璃用火轉虛空流好夾，殺怪回 MP 唔怕斷魔～'],
  ['world', 'tang', '鐵三角副本缺輸出！記得 Boss 讀深淵爆裂嗰陣幫手撳打斷呀！'],
  ['world', 'bao',  '今日摸晒好友頭未？榮譽同友情幣可以換 24 格水晶小精靈㗎！'],
  ['world', 'jian', '有冇人打共鳴遺跡解謎？我呢邊睇到第一個符文線索喇！'],
  ['guild', 'tang', '公會倉庫仲有幾塊傳奇碎片，刷夠 12 塊去工坊直接換自選傳奇唔使睇臉。'],
  ['guild', 'kui',  '貼個流派碼出嚟俾大家一鍵試下啦，撳聊天室右上「貼流派」就得！'],
];

export const PUZZLE_RUNES = [
  { id: 'sun',   sym: '☀️', name: '烈陽' },
  { id: 'moon',  sym: '🌙', name: '新月' },
  { id: 'star',  sym: '⭐', name: '星辰' },
  { id: 'bolt',  sym: '⚡', name: '雷霆' },
  { id: 'frost', sym: '❄️', name: '寒霜' },
  { id: 'flame', sym: '🔥', name: '聖火' },
];

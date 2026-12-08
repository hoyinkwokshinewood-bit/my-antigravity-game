/* 裝備、詞綴池與 28 件核心傳奇（連母檔專屬圖示接入）：
   - 9 個裝備位＋雙持支援（主手、副手、頭盔、胸甲、手套、腰帶、鞋、戒指、護符）
   - 四級稀有度：白裝 Normal（0 詞）、藍裝 Magic（1 前＋1 後）、黃裝 Rare（2–3 前＋2–3 後）、傳奇 Unique（固定詞條＋機制）
   - 嚴禁戰力分數：比較只睇詞綴逐行升跌與流派機制 */

export const SLOTS = ['主手', '副手', '頭盔', '胸甲', '手套', '腰帶', '鞋', '戒指', '護符'];
export const SLOT_GRID = ['主手', '頭盔', '副手', '手套', '胸甲', '腰帶', '戒指', '鞋', '護符'];
export const SOCKETABLE_ITEM_TYPES = ['武器', '副手', '頭盔', '胸甲', '手套', '腰帶', '鞋'];

export const RARITY_INFO = [
  { id: 0, name: '白裝 Normal', cls: 'rar0', beam: null },
  { id: 1, name: '藍裝 Magic',  cls: 'rar1', beam: '#3d9bff' },
  { id: 2, name: '黃裝 Rare',   cls: 'rar2', beam: '#f5b921' },
  { id: 3, name: '傳奇 Unique', cls: 'rar3', beam: '#ff5e1a' },
];

export const BASE_ITEMS = {
  '武器': [
    { name: '練習木劍', wpnKind: 'sword' },
    { name: '裂隙長劍', wpnKind: 'sword' },
    { name: '風紋大劍', wpnKind: 'sword' },
    { name: '秘銀法杖', wpnKind: 'staff' },
    { name: '星紋魔杖', wpnKind: 'staff' },
    { name: '翠風獵弓', wpnKind: 'bow' },
    { name: '裂隙長弓', wpnKind: 'bow' },
  ],
  '副手': [
    { name: '精鋼圓盾', wpnKind: 'shield' },
    { name: '獵風箭袋', wpnKind: 'quiver' },
    { name: '古語法典', wpnKind: 'tome' },
  ],
  '頭盔': [{ name: '旅人兜帽' }, { name: '精鐵戰盔' }, { name: '星紋頭冠' }],
  '胸甲': [{ name: '旅人布衣' }, { name: '裂隙皮甲' }, { name: '秘銀胸鎧' }],
  '手套': [{ name: '粗布護手' }, { name: '獵人皮套' }, { name: '裂隙鐵腕' }],
  '腰帶': [{ name: '麻布束帶' }, { name: '精革腰封' }, { name: '符文重帶' }],
  '鞋':   [{ name: '輕便布靴' }, { name: '疾風皮靴' }, { name: '裂隙戰靴' }],
  '戒指': [{ name: '銅紋指環' }, { name: '銀輝戒指' }, { name: '貓眼寶戒' }],
  '護符': [{ name: '風語吊墜' }, { name: '裂隙徽章' }, { name: '星塵護符' }],
};

/* 詞綴池（pool !== false 為隨機可骰詞綴；pool: false 為傳奇校準固定詞綴） */
export const AFFIXES = [
  /* 隨機前綴池 */
  { key: 'dmg',      name: '全傷害',   kind: 'prefix', stat: 'dmg',    type: 'Increased', min: 4,  max: 14, fmt: (v) => `+${v}%` },
  { key: 'hp',       name: '最大生命', kind: 'prefix', stat: 'hp',     type: 'Flat',      min: 18, max: 70, fmt: (v) => `+${v}` },
  { key: 'maxmp',    name: '最大魔力', kind: 'prefix', stat: 'maxmp',  type: 'Flat',      min: 8,  max: 30, fmt: (v) => `+${v}` },
  { key: 'area',     name: '技能範圍', kind: 'prefix', stat: 'radius', type: 'Increased', min: 5,  max: 16, fmt: (v) => `+${v}%` },
  { key: 'flatall',  name: '附加基礎傷', kind: 'prefix', stat: 'dmg',  type: 'Flat',      min: 3,  max: 9,  fmt: (v) => `+${v}` },

  /* 隨機後綴池 */
  { key: 'crit',     name: '基礎暴擊率', kind: 'suffix', stat: 'crit',     type: 'Flat',      min: 1, max: 4,  fmt: (v) => `+${v}%` },
  { key: 'critdmg',  name: '暴擊傷害',   kind: 'suffix', stat: 'critDmg',  type: 'Flat', scale: 0.01, min: 10, max: 26, fmt: (v) => `+${v}%` },
  { key: 'haste',    name: '冷卻縮減',   kind: 'suffix', stat: 'cd',       type: 'Less',      min: 2, max: 8,  fmt: (v) => `+${v}%` },
  { key: 'leech',    name: '生命偷取',   kind: 'suffix', stat: 'leech',    type: 'Flat', scale: 0.01, min: 1, max: 3, fmt: (v) => `+${v}%` },
  { key: 'speed',    name: '移動速度',   kind: 'suffix', stat: 'runSpeed', type: 'Increased', min: 3, max: 8,  fmt: (v) => `+${v}%` },
  { key: 'gold',     name: '金幣掉落',   kind: 'suffix', stat: 'gold',     type: 'Increased', min: 6, max: 20, fmt: (v) => `+${v}%` },

  /* 傳奇專用校準詞綴 */
  { key: 'spelldmg',     name: '［法術］傷害',   kind: 'prefix', stat: 'dmg', type: 'Increased', tags: ['Spell'],      pool: false, fmt: (v) => `+${v}%` },
  { key: 'projdmg',      name: '［投射物］傷害', kind: 'prefix', stat: 'dmg', type: 'Increased', tags: ['Projectile'], pool: false, fmt: (v) => `+${v}%` },
  { key: 'meleedmg',     name: '［近戰］傷害',   kind: 'prefix', stat: 'dmg', type: 'Increased', tags: ['Melee'],      pool: false, fmt: (v) => `+${v}%` },
  { key: 'firedmg',      name: '［火焰］傷害',   kind: 'prefix', stat: 'dmg', type: 'Increased', tags: ['Fire'],       pool: false, fmt: (v) => `+${v}%` },
  { key: 'colddmg',      name: '［冰冷］傷害',   kind: 'prefix', stat: 'dmg', type: 'Increased', tags: ['Cold'],       pool: false, fmt: (v) => `+${v}%` },
  { key: 'lightdmg',     name: '［閃電］傷害',   kind: 'prefix', stat: 'dmg', type: 'Increased', tags: ['Lightning'],  pool: false, fmt: (v) => `+${v}%` },
  { key: 'poisondmg',    name: '［劇毒］傷害',   kind: 'prefix', stat: 'dmg', type: 'Increased', tags: ['Poison'],     pool: false, fmt: (v) => `+${v}%` },
  { key: 'voiddmg',      name: '［虛空］傷害',   kind: 'prefix', stat: 'dmg', type: 'Increased', tags: ['Void'],       pool: false, fmt: (v) => `+${v}%` },
  { key: 'arcanedmg',    name: '［秘法］傷害',   kind: 'prefix', stat: 'dmg', type: 'Increased', tags: ['Arcane'],     pool: false, fmt: (v) => `+${v}%` },
  { key: 'physdmg',      name: '［物理］傷害',   kind: 'prefix', stat: 'dmg', type: 'Increased', tags: ['Physical'],   pool: false, fmt: (v) => `+${v}%` },
  { key: 'aoedmg',       name: '［範圍］傷害',   kind: 'prefix', stat: 'dmg', type: 'Increased', tags: ['AoE'],        pool: false, fmt: (v) => `+${v}%` },
  { key: 'chandmg',      name: '［引導］傷害',   kind: 'prefix', stat: 'dmg', type: 'Increased', tags: ['Channeling'], pool: false, fmt: (v) => `+${v}%` },
  { key: 'grounddmg',    name: '［地面］傷害',   kind: 'prefix', stat: 'dmg', type: 'Increased', tags: ['Ground'],     pool: false, fmt: (v) => `+${v}%` },
  { key: 'durdmg',       name: '［持續］傷害',   kind: 'prefix', stat: 'dmg', type: 'Increased', tags: ['Duration'],   pool: false, fmt: (v) => `+${v}%` },
  { key: 'elemdmg',      name: '元素傷害',       kind: 'prefix', pool: false, fmt: (v) => `+${v}%`,
    multiMods: [
      { stat: 'dmg', type: 'Increased', tags: ['Fire'] },
      { stat: 'dmg', type: 'Increased', tags: ['Cold'] },
      { stat: 'dmg', type: 'Increased', tags: ['Lightning'] },
    ] },
  { key: 'flatcold',     name: '法術冰冷點傷',   kind: 'prefix', stat: 'dmg', type: 'Flat', tags: ['Cold', 'Spell'], reqAllTags: true, pool: false, fmt: (v) => `+${v - 5}–${v + 5}` },
  { key: 'flatphys',     name: '物理攻擊點傷',   kind: 'prefix', stat: 'dmg', type: 'Flat', tags: ['Physical'], pool: false, fmt: (v) => `+${v - 3}–${v + 3}` },
  { key: 'atkspeed',     name: '攻擊速度',       kind: 'suffix', stat: 'speed', type: 'Increased', tags: ['Attack'], pool: false, fmt: (v) => `+${v}%` },
  { key: 'castspeed',    name: '施法速度',       kind: 'suffix', stat: 'speed', type: 'Increased', tags: ['Spell'],  pool: false, fmt: (v) => `+${v}%` },
  { key: 'basecrit',     name: '武器基礎暴擊',   kind: 'suffix', stat: 'weaponBaseCrit', type: 'Flat', pool: false, fmt: (v) => `${v}%` },
  { key: 'meleecritdmg', name: '［近戰］暴擊傷害', kind: 'suffix', stat: 'critDmg', type: 'Flat', scale: 0.01, tags: ['Melee'], pool: false, fmt: (v) => `+${v}%` },
  { key: 'chaincritdmg', name: '［連鎖］暴擊傷害', kind: 'suffix', stat: 'critDmg', type: 'Flat', scale: 0.01, tags: ['Chaining'], pool: false, fmt: (v) => `+${v}%` },
  { key: 'fireres',      name: '火焰抗性',       kind: 'suffix', stat: 'fireres',   type: 'Flat', pool: false, fmt: (v) => `+${v}%` },
  { key: 'lightres',     name: '閃電抗性',       kind: 'suffix', stat: 'lightres',  type: 'Flat', pool: false, fmt: (v) => `+${v}%` },
  { key: 'poisonres',    name: '劇毒抗性',       kind: 'suffix', stat: 'poisonres', type: 'Flat', pool: false, fmt: (v) => `+${v}%` },
  { key: 'allres',       name: '全元素抗性',     kind: 'suffix', stat: 'allres',    type: 'Flat', pool: false, fmt: (v) => `+${v}%` },
  { key: 'liferegen',    name: '每秒生命回復',   kind: 'suffix', stat: 'liferegen', type: 'Flat', pool: false, fmt: (v) => `+${v}/秒` },
  { key: 'dmgred',       name: '承受傷害減免',   kind: 'suffix', stat: 'dmgTaken',  type: 'Less', pool: false, fmt: (v) => `-${v}%` },
];

export const AFFIX_MAP = Object.fromEntries(AFFIXES.map((a) => [a.key, a]));

/* 28 件第 5 階段傳奇＋2 件組隊橫向傳奇（核心 5 件直接綁定母檔傳奇真圖！） */
export const LEGENDARIES = [
  /* ==== 核心 5 件 ==== */
  {
    key: 'leg_starstaff', name: '碎星法杖', slot: '武器', wpnKind: 'staff', mainOnly: true, p5: true, mapPool: 6,
    icon: 'assets/items/unique-star-staff.png',
    group: '核心 · 投射物 Nova',
    mech: '所有［投射物］技能改為以自身為中心 360° 環狀 Nova 發射，額外投射物 +4，換星光藍軌跡（只佔主手）。',
    affixes: [['spelldmg', 35], ['projdmg', 18], ['castspeed', 11], ['maxmp', 35], ['critdmg', 22]],
    sockets: [4, [[0, 1, 2, 3]]],
  },
  {
    key: 'leg_ashheart', name: '灰燼之心', slot: '胸甲', p5: true, mapPool: 2,
    icon: 'assets/items/unique-ember-heart.png',
    group: '核心 · 火轉虛空爆破',
    mech: '所有［火焰］傷害 100% 轉為［虛空］傷害；擊殺敵人觸發暗影爆破，對周圍造成死者最大生命 15% 虛空範圍傷害。',
    affixes: [['hp', 80], ['fireres', 30], ['voiddmg', 20], ['allres', 10], ['maxmp', 28]],
    sockets: [4, [[0, 1, 2, 3]]],
  },
  {
    key: 'leg_tyrant', name: '暴君之劍', slot: '武器', wpnKind: 'sword', p5: true, mapPool: 3,
    icon: 'assets/items/unique-tyrant-sword.png',
    group: '核心 · 近戰暴擊觸發冰法',
    mech: '［近戰］暴擊時自動施放插喺該把劍內所有［冰冷、法術］主動技（食齊同組輔助）：零耗魔、零冷卻、每把劍獨立 0.25 秒 ICD，可雙持兩把雙觸發！',
    affixes: [['basecrit', 8.5], ['atkspeed', 16], ['flatcold', 20], ['meleecritdmg', 30], ['colddmg', 18]],
    sockets: [3, [[0, 1, 2]]],
  },
  {
    key: 'leg_thundergloves', name: '雷鳴護手', slot: '手套', p5: true, mapPool: 6,
    icon: 'assets/items/unique-thunder-gauntlets.png',
    group: '核心 · 連鎖遞增金弧',
    mech: '任何具彈跳次數嘅技能（含［連鎖彈跳］輔助）每次彈跳額外 +12% More 傷害，唔封頂，彈跳釋放專屬金色高壓電弧。',
    affixes: [['lightdmg', 18], ['castspeed', 10], ['maxmp', 28], ['chaincritdmg', 24]],
    sockets: [4, [[0, 1, 2, 3]]],
  },
  {
    key: 'leg_shadowboots', name: '無形之靴', slot: '鞋', p5: true, mapPool: 1,
    icon: 'assets/items/unique-shadow-boots.png',
    group: '核心 · 引導不減速飛刃',
    mech: '［引導］期間完全不減速；引導每滿 0.8 秒自動免費向四周發射自帶《幻影飛刃》（唔打斷旋轉）。',
    affixes: [['speed', 25], ['chandmg', 18], ['projdmg', 14], ['hp', 42]],
    sockets: [3, [[0, 1, 2]]],
  },

  /* ==== 近戰暴擊組 ==== */
  {
    key: 'leg_skullhelm', name: '裂顱者之盔', slot: '頭盔', p5: true, mapPool: 4,
    group: '近戰暴擊 · 疊層增幅',
    mech: '［近戰］暴擊獲得「裂顱」（最多 5 層，持續 4 秒）：每層令［近戰］傷害 +4% More。',
    affixes: [['meleedmg', 18], ['critdmg', 30], ['atkspeed', 8], ['hp', 48]],
    sockets: [3],
  },
  {
    key: 'leg_bloodbelt', name: '血誓腰帶', slot: '腰帶', p5: true, mapPool: 2,
    group: '近戰暴擊 · 燃血爆發',
    mech: '［近戰］暴擊消耗 1% 最大生命，該擊 +30% More（0.5 秒 ICD；生命低於 15% 自動停扣保命）。',
    affixes: [['hp', 65], ['flatphys', 11], ['leech', 2], ['meleedmg', 14]],
    sockets: [2],
  },
  {
    key: 'leg_duelistring', name: '決鬥者之戒', slot: '戒指', p5: true, mapPool: 4,
    group: '近戰暴擊 · 孤高單挑',
    mech: '身邊只有 1 名敵人時［近戰］傷害 +25% More；敵人越多遞減，5 名以上歸零（斬 Boss 神戒）。',
    affixes: [['crit', 3], ['atkspeed', 8], ['critdmg', 22], ['hp', 36]],
  },

  /* ==== 投射物組 ==== */
  {
    key: 'leg_thousandbow', name: '千羽長弓', slot: '武器', wpnKind: 'bow', mainOnly: true, p5: true, mapPool: 1,
    group: '投射物 · 週期滿弓齊射',
    mech: '［投射物］技能投射物 +2 但總傷害 -15% Less；每第 5 次施放改為大扇形齊射並取消 Less 懲罰。',
    affixes: [['projdmg', 18], ['atkspeed', 12], ['critdmg', 22], ['flatphys', 13]],
    sockets: [3, [[0, 1, 2]]],
  },
  {
    key: 'leg_returnquiver', name: '回風箭袋', slot: '副手', p5: true, mapPool: 1,
    group: '投射物 · 迴旋雙段',
    mech: '［投射物］飛行至終點後自動回飛穿刺一次，造成 60% 傷害（副手專用）。',
    affixes: [['projdmg', 18], ['atkspeed', 9], ['castspeed', 9], ['speed', 7]],
    sockets: [3],
  },
  {
    key: 'leg_starpendant', name: '星墜護符', slot: '護符', p5: true, mapPool: 6,
    group: '投射物 · 命中落星',
    mech: '［投射物］命中時 18% 機率喺敵人頭頂降下星隕造成範圍爆發（1 秒 ICD，免耗魔）。',
    affixes: [['spelldmg', 18], ['projdmg', 18], ['maxmp', 35], ['haste', 8]],
  },

  /* ==== 連鎖與元素轉換組 ==== */
  {
    key: 'leg_stormheart', name: '風暴心臟', slot: '護符', p5: true, mapPool: 6,
    group: '連鎖 · Boss 重訪彈跳',
    mech: '［連鎖］技能喺少怪時可重複彈返已命中目標（最多重訪 2 次，每次重訪遞減 30%），單挑 Boss 照食滿彈跳！',
    affixes: [['lightdmg', 22], ['castspeed', 10], ['maxmp', 36], ['critdmg', 22]],
  },
  {
    key: 'leg_conductbelt', name: '導電鎖鏈', slot: '腰帶', p5: true, mapPool: 6,
    group: '連鎖 · 走位蓄電',
    mech: '移動每滿一段距離累積 1 層「電荷」（上限 3 層）；下次連鎖技能每層額外彈跳 +1。',
    affixes: [['lightdmg', 18], ['hp', 48], ['lightres', 25], ['speed', 7]],
    sockets: [2],
  },
  {
    key: 'leg_auroragloves', name: '極光手套', slot: '手套', p5: true, mapPool: 3,
    group: '元素轉換 · 三相極光',
    mech: '每 4 秒輪換火焰／冰冷／閃電「極光相位」：當下相位元素 +20% More，其餘元素 50% 轉為相位元素。',
    affixes: [['elemdmg', 18], ['castspeed', 9], ['allres', 11], ['maxmp', 28]],
    sockets: [3],
  },
  {
    key: 'leg_twinring', name: '雙生元素戒', slot: '戒指', p5: true, mapPool: 3,
    group: '元素交替 · 冰火共鳴',
    mech: '施放［火焰］後下一招［冰冷］+35% More；施放［冰冷］後下一招［火焰］+35% More。',
    affixes: [['firedmg', 15], ['colddmg', 15], ['critdmg', 22], ['hp', 40]],
  },

  /* ==== 地面持續組 ==== */
  {
    key: 'leg_moltentome', name: '熔心法典', slot: '副手', p5: true, mapPool: 2,
    group: '地面持續 · 熔岩餘燼',
    mech: '［地面］技能結束後原地留下熔岩裂紋 3 秒，持續灼燒並減速敵人（副手專用）。',
    affixes: [['firedmg', 22], ['grounddmg', 18], ['durdmg', 14], ['maxmp', 36]],
    sockets: [3],
  },
  {
    key: 'leg_plaguemask', name: '瘟疫面具', slot: '頭盔', p5: true, mapPool: 5,
    group: '地面持續 · 瘟疫傳播',
    mech: '中毒敵人死亡時爆出劇毒雲霧 2 秒並傳染附近敵人（毒雲擊殺唔自我無限循環）。',
    affixes: [['poisondmg', 22], ['durdmg', 18], ['hp', 48], ['poisonres', 25]],
    sockets: [3],
  },
  {
    key: 'leg_ashwalker', name: '灰燼行者', slot: '鞋', p5: true, mapPool: 2,
    group: '地面持續 · 烈焰足跡',
    mech: '移動時喺身後鋪出持續 2 秒嘅燃燒火徑，企定唔重複疊加。',
    affixes: [['speed', 12], ['firedmg', 18], ['grounddmg', 15], ['hp', 40]],
    sockets: [3],
  },

  /* ==== 引導組 ==== */
  {
    key: 'leg_silentcore', name: '靜默核心', slot: '護符', p5: true, mapPool: 5,
    group: '引導 · 蓄勢一擊',
    mech: '連續引導滿 2 秒獲得「靜默」：停手後下一招非引導技 +40% More 且免魔力消耗。',
    affixes: [['chandmg', 18], ['maxmp', 45], ['castspeed', 10], ['haste', 8]],
  },
  {
    key: 'leg_vortexbelt', name: '旋渦腰封', slot: '腰帶', p5: true, mapPool: 1,
    group: '引導 · 真空聚怪',
    mech: '［引導］期間每秒產生氣旋將周圍敵人拉向自身（Boss 拉力減半）。',
    affixes: [['aoedmg', 18], ['chandmg', 15], ['hp', 58], ['allres', 10]],
    sockets: [2],
  },

  /* ==== 虛空組 ==== */
  {
    key: 'leg_voideye', name: '虛空之眼', slot: '戒指', p5: true, mapPool: 5,
    group: '虛空 · 暴擊黑洞',
    mech: '暴擊時喺目標腳下撕開虛空裂隙 2 秒，持續造成虛空範圍傷害並牽引敵群（2 秒 ICD）。',
    affixes: [['voiddmg', 22], ['critdmg', 26], ['maxmp', 28], ['crit', 2]],
  },
  {
    key: 'leg_shadowcloak', name: '影縫斗篷', slot: '胸甲', p5: true, mapPool: 5,
    group: '虛空 · 殘影替身',
    mech: '生命跌穿 35% 時自動向後瞬步脫險，原地留低虛空殘影嘲諷敵人 2 秒（12 秒 ICD）。',
    affixes: [['hp', 66], ['voiddmg', 18], ['allres', 11], ['speed', 7]],
    sockets: [3],
  },

  /* ==== 坦克反傷組 ==== */
  {
    key: 'leg_thornshield', name: '荊棘壁壘', slot: '副手', p5: true, mapPool: 4,
    group: '坦克反傷 · 鋼刺爆震',
    mech: '受擊時將 35% 傷害以物理範圍傷反彈周圍敵人（單次封頂自身最大生命 8%，0.25 秒 ICD）。',
    affixes: [['hp', 78], ['allres', 14], ['physdmg', 15], ['liferegen', 8]],
    sockets: [3],
  },
  {
    key: 'leg_unyielding', name: '不屈重甲', slot: '胸甲', p5: true, mapPool: 4,
    group: '坦克反傷 · 絕境護盾',
    mech: '生命跌穿 30% 時即刻展開等同最大生命 22% 嘅護盾，持續 5 秒（20 秒 ICD）。',
    affixes: [['hp', 96], ['allres', 14], ['dmgred', 8], ['liferegen', 10]],
    sockets: [3],
  },
  {
    key: 'leg_oathring', name: '守誓者之戒', slot: '戒指', p5: true, mapPool: 4,
    group: '坦克反傷 · 不動明王',
    mech: '企定不動每秒疊 1 層「守誓」（上限 5 層），每層減傷 3% Less；移動後逐層消退。',
    affixes: [['hp', 58], ['allres', 10], ['liferegen', 6], ['aoedmg', 14]],
  },

  /* ==== 移速刷圖與秘法組 ==== */
  {
    key: 'leg_galewings', name: '疾風之翼', slot: '鞋', p5: true, mapPool: 1,
    group: '移速刷圖 · 踏風爆發',
    mech: '移動累積滿步距後，下一招主動技能 +25% More 總傷害。',
    affixes: [['speed', 16], ['atkspeed', 8], ['castspeed', 8], ['hp', 36]],
    sockets: [3],
  },
  {
    key: 'leg_arcaneprism', name: '奧術稜鏡', slot: '副手', p5: true, mapPool: 5,
    group: '秘法施法 · 三連折射',
    mech: '每施放第 3 招［法術］技能，自動向最近敵人免費折射重施一次（50% 傷害，唔計入下輪計數）。',
    affixes: [['arcanedmg', 22], ['spelldmg', 18], ['maxmp', 42], ['haste', 9]],
    sockets: [3],
  },
  {
    key: 'leg_arcanerobe', name: '秘法長袍', slot: '胸甲', p5: true, mapPool: 5,
    group: '秘法施法 · 奧術湧動',
    mech: '累計消耗 50 MP 即觸發 4 秒「奧術湧動」：期間［法術］總傷害 +20% More。',
    affixes: [['spelldmg', 18], ['maxmp', 50], ['castspeed', 11], ['allres', 10]],
    sockets: [3],
  },

  /* ==== 組隊／結契橫向流派裝 ==== */
  {
    key: 'leg_bondring', name: '同心戒指', slot: '戒指', p5: false, teamOnly: true,
    group: '組隊橫向 · 結契共鳴',
    mech: '【共鳴遺跡專屬】結契拍檔在線時施放技能有 35% 機率觸發拍檔協同追擊；單人時 20% 機率觸發。',
    affixes: [['dmg', 12], ['critdmg', 18], ['maxmp', 25], ['haste', 5]],
  },
  {
    key: 'leg_shareplate', name: '分擔胸甲', slot: '胸甲', p5: false, teamOnly: true,
    group: '組隊橫向 · 守護羈絆',
    mech: '【鐵三角副本專屬】隊友受致命傷時替其分擔一半並回復；單人刷圖時由出戰寵物替你擋下致命一擊（30 秒冷卻）。',
    affixes: [['hp', 85], ['allres', 12], ['liferegen', 8], ['dmgred', 6]],
    sockets: [3, [[0, 1, 2]]],
  },
];

export const LEG_MAP = Object.fromEntries(LEGENDARIES.map((l) => [l.key, l]));

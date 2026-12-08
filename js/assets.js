/* 精靈與圖片資產載入引擎：
   - 嚴格遵守「嚴禁程式繪圖火柴人代替角色」底線
   - 支援 6 位 24 格英雄（含母檔新接入嘅 voidmage 虛空法師）、12 隻 24 格怪／巨型 Boss、8 隻 6 格生態怪、2 隻 24 格寵物
   - 開局優先載入關鍵格，其餘背景佇列限流補載（上限 6 併發），未載完以 idle1 頂替，載入失敗自動退回 6 格保底 */

const IMG_CACHE = new Map();
const FAILED = new Set();
const BG_QUEUE = [];
let activeLoads = 0;
const MAX_CONCURRENT = 6;

const ACTIONS_24 = [
  ['idle', 4],
  ['run', 8],
  ['attack', 8],
  ['hit', 2],
  ['death', 2],
];

/* 各角色 24 格副檔名對照（原交接包為 .webp，母檔新轉入為 .png） */
export const HERO_24_META = {
  swordswoman: { ext: 'webp', special: ['spinA', 'spinB', 'smash', 'lunge', 'charge', 'rapid', 'jump'] },
  mage:        { ext: 'webp', special: ['twirl', 'castbig', 'castblast', 'castquick', 'castslam', 'charge', 'jump'] },
  archer:      { ext: 'webp', special: ['multi', 'rapid', 'skyshot', 'snipe', 'dashshot', 'charge', 'jump'] },
  healer:      { ext: 'webp', special: ['twirl', 'nova', 'bless', 'pray', 'castquick', 'charge', 'jump'] },
  knight:      { ext: 'webp', special: ['spin', 'bash', 'chop', 'dash', 'guard', 'charge', 'jump'] },
  voidmage:    { ext: 'png',  special: [] },
};

export const MON_24_EXT = {
  slime: 'webp',
  spider: 'webp',
  mushroom: 'webp',
  gargoyle: 'webp',
  orc: 'webp',
  skeleton: 'webp',
  bat: 'webp',
  goblin: 'webp',
  sandgolem: 'png',
  desertcolossus: 'png',
  shadowmonarch: 'png',
  stormdragon: 'png',
};

/* 6 格生態怪／Boss 精靈定義 */
export const MON_6_META = {
  crystalgolem:   { ext: 'png', move: ['moveA', 'moveB'], dead: 'dead' },
  frostwolf:      { ext: 'png', move: ['runA', 'runB'],   dead: 'hit' },
  lavahound:      { ext: 'png', move: ['runA', 'runB'],   dead: 'hit' },
  scorpion:       { ext: 'png', move: ['runA', 'runB'],   dead: 'hit' },
  shadowwraith:   { ext: 'png', move: ['runA', 'runB'],   dead: 'hit' },
  voidimp:        { ext: 'png', move: ['runA', 'runB'],   dead: 'hit' },
  thunderwolf:    { ext: 'png', move: ['runA', 'runB'],   dead: 'hit' },
  stormelemental: { ext: 'png', move: ['runA', 'runB'],   dead: 'hit' },
};

export const PET_24_EXT = {
  firefox: 'png',
  crystalfairy: 'png',
};

function loadRaw(url) {
  if (IMG_CACHE.has(url)) {
    const rec = IMG_CACHE.get(url);
    return rec.promise;
  }
  const img = new Image();
  let resolveFn;
  const promise = new Promise((res) => { resolveFn = res; });
  const rec = { img, ready: false, ok: false, promise };
  IMG_CACHE.set(url, rec);

  img.onload = () => {
    rec.ready = true;
    rec.ok = true;
    resolveFn(img);
  };
  img.onerror = () => {
    rec.ready = true;
    rec.ok = false;
    FAILED.add(url);
    resolveFn(null);
  };
  img.src = url;
  return promise;
}

function pumpQueue() {
  while (activeLoads < MAX_CONCURRENT && BG_QUEUE.length > 0) {
    const url = BG_QUEUE.shift();
    if (IMG_CACHE.has(url)) continue;
    activeLoads++;
    loadRaw(url).finally(() => {
      activeLoads--;
      pumpQueue();
    });
  }
}

export function enqueueImage(url, urgent = false) {
  if (IMG_CACHE.has(url)) return;
  if (urgent) BG_QUEUE.unshift(url);
  else BG_QUEUE.push(url);
  pumpQueue();
}

export function getImage(url) {
  const rec = IMG_CACHE.get(url);
  if (!rec) {
    enqueueImage(url, false);
    return null;
  }
  return rec.ok ? rec.img : null;
}

export function hero24Url(heroId, action, idx) {
  const meta = HERO_24_META[heroId] || HERO_24_META.swordswoman;
  return `assets/heroes/${heroId}24-${action}${idx}.${meta.ext}`;
}

export function heroSpecialUrl(heroId, frameName) {
  return `assets/heroes/${heroId}-${frameName}.webp`;
}

export function mon24Url(sprId, action, idx) {
  const ext = MON_24_EXT[sprId] || 'webp';
  return `assets/monsters/${sprId}24-${action}${idx}.${ext}`;
}

export function mon6Url(sprId, frameName) {
  const meta = MON_6_META[sprId];
  const ext = meta ? meta.ext : 'webp';
  return `assets/monsters/${sprId}-${frameName}.${ext}`;
}

export function pet24Url(petSprId, action, idx) {
  const ext = PET_24_EXT[petSprId] || 'png';
  return `assets/pets/${petSprId}24-${action}${idx}.${ext}`;
}

export function vfxUrl(name) {
  return `assets/vfx/${name}.webp`;
}

export function mapGroundUrl(tier) {
  return `assets/maps/t${tier}-ground.webp`;
}

export function propUrl(propName) {
  return `assets/maps/prop-${propName}.webp`;
}

/* 取得英雄當前幀圖片（未載完自動回退 idle1，絕不閃爍空白） */
export function getHeroFrame(heroId, action = 'idle', frameIdx = 1, specialFrame = null) {
  if (specialFrame && HERO_24_META[heroId]?.special.includes(specialFrame)) {
    const sp = getImage(heroSpecialUrl(heroId, specialFrame));
    if (sp) return sp;
  }
  const url = hero24Url(heroId, action, frameIdx);
  const img = getImage(url);
  if (img) return img;
  return getImage(hero24Url(heroId, 'idle', 1));
}

/* 切換英雄時優先載入全套 24 格 */
export function ensureHeroLoaded(heroId) {
  const meta = HERO_24_META[heroId];
  if (!meta) return;
  for (const [act, count] of ACTIONS_24) {
    for (let i = 1; i <= count; i++) {
      enqueueImage(hero24Url(heroId, act, i), true);
    }
  }
  for (const sp of meta.special) {
    enqueueImage(heroSpecialUrl(heroId, sp), false);
  }
}

/* 取得怪物／Boss 當前幀（自動兼容 24 格與 6 格生態怪） */
export function getMonsterFrame(sprId, action = 'idle', t = 0, progress = 0) {
  if (MON_24_EXT[sprId]) {
    let idx = 1;
    if (action === 'idle') idx = (Math.floor(t * 6) % 4) + 1;
    else if (action === 'run') idx = (Math.floor(t * 11) % 8) + 1;
    else if (action === 'attack') idx = Math.min(8, Math.max(1, Math.floor(progress * 8) + 1));
    else if (action === 'hit') idx = (Math.floor(t * 12) % 2) + 1;
    else if (action === 'death') idx = progress > 0.5 ? 2 : 1;

    const img = getImage(mon24Url(sprId, action, idx));
    if (img) return img;
    return getImage(mon24Url(sprId, 'idle', 1));
  }

  const m6 = MON_6_META[sprId];
  if (m6) {
    let fn = 'idle';
    if (action === 'run') fn = m6.move[Math.floor(t * 7) % m6.move.length];
    else if (action === 'attack') fn = 'attack';
    else if (action === 'hit') fn = 'hit';
    else if (action === 'death') fn = m6.dead;
    const img = getImage(mon6Url(sprId, fn));
    if (img) return img;
    return getImage(mon6Url(sprId, 'idle'));
  }

  return getImage(mon24Url('slime', 'idle', 1));
}

/* 取得寵物當前幀（支援 24 格寵物或借用 24 格精靈） */
export function getPetFrame(sprId, isPetFolder, action = 'idle', t = 0) {
  let idx = 1;
  if (action === 'idle') idx = (Math.floor(t * 6) % 4) + 1;
  else if (action === 'run') idx = (Math.floor(t * 12) % 8) + 1;
  else if (action === 'attack') idx = (Math.floor(t * 14) % 8) + 1;

  if (isPetFolder) {
    const img = getImage(pet24Url(sprId, action, idx));
    if (img) return img;
    return getImage(pet24Url(sprId, 'idle', 1));
  }
  return getMonsterFrame(sprId, action, t, 0.5);
}

/* 開局關鍵資產預載（進度回報＋保底超時） */
export async function preloadCriticalAssets(initialHeroId, initialMapTier, onProgress) {
  const critical = [];

  /* 現任英雄全套 24 格＋所有英雄待機第一格 */
  for (const [act, count] of ACTIONS_24) {
    for (let i = 1; i <= count; i++) critical.push(hero24Url(initialHeroId, act, i));
  }
  for (const hid of Object.keys(HERO_24_META)) {
    critical.push(hero24Url(hid, 'idle', 1));
  }

  /* 當前地圖地面＋12 種 Method-A 場景道具 */
  critical.push(mapGroundUrl(initialMapTier));
  for (const p of ['pillar', 'tablet', 'tree', 'sakura', 'crystal', 'statue', 'arch', 'bush', 'deadtree', 'rocks', 'torch', 'wall']) {
    critical.push(propUrl(p));
  }

  /* 各怪待機第一格＋核心特效與命中圖 */
  for (const mid of Object.keys(MON_24_EXT)) critical.push(mon24Url(mid, 'idle', 1));
  for (const mid of Object.keys(MON_6_META)) critical.push(mon6Url(mid, 'idle'));
  for (const pid of Object.keys(PET_24_EXT)) critical.push(pet24Url(pid, 'idle', 1));

  for (const fx of [
    'whirlwind-ring', 'slashwave', 'frostring', 'iceburst', 'explosion',
    'chainlightning', 'golden-arc', 'starburst', 'voidorb', 'shadoworb',
    'flamering', 'meteor', 'poison', 'tornado', 'arcane', 'vortex', 'holyring',
    'hit-slash', 'hit-fire', 'hit-ice', 'hit-lightning', 'hit-poison', 'hit-holy', 'hit-dark', 'hit-blunt',
  ]) {
    critical.push(vfxUrl(fx));
  }
  critical.push(
    'assets/items/unique-star-staff.png',
    'assets/items/unique-tyrant-sword.png',
    'assets/talents/talent-warsoul-sword.png',
    'assets/talents/talent-crit-star.png',
    'assets/talents/talent-life-heart.png',
    'assets/talents/talent-swift-leaf.png',
    'assets/talents/talent-arcane-orb.png',
    'assets/talents/talent-cooldown-hourglass.png',
  );

  const uniqueUrls = [...new Set(critical)];
  let done = 0;
  const total = uniqueUrls.length;

  const allPromise = Promise.all(
    uniqueUrls.map((u) =>
      loadRaw(u).then(() => {
        done++;
        if (onProgress) onProgress(done / total);
      })
    )
  );

  /* 12 秒保底唔卡畫面 */
  await Promise.race([
    allPromise,
    new Promise((res) => setTimeout(res, 12000)),
  ]);

  /* 背景補載其餘所有動作幀與地圖 */
  scheduleBackgroundWarmup();
}

function scheduleBackgroundWarmup() {
  for (const mid of Object.keys(MON_24_EXT)) {
    for (let i = 1; i <= 8; i++) enqueueImage(mon24Url(mid, 'run', i));
    for (let i = 2; i <= 4; i++) enqueueImage(mon24Url(mid, 'idle', i));
  }
  for (const pid of Object.keys(PET_24_EXT)) {
    for (const [act, count] of ACTIONS_24) {
      for (let i = 1; i <= count; i++) enqueueImage(pet24Url(pid, act, i));
    }
  }
  for (const hid of Object.keys(HERO_24_META)) {
    ensureHeroLoaded(hid);
  }
  for (const mid of Object.keys(MON_24_EXT)) {
    for (let i = 1; i <= 8; i++) enqueueImage(mon24Url(mid, 'attack', i));
    for (let i = 1; i <= 2; i++) {
      enqueueImage(mon24Url(mid, 'hit', i));
      enqueueImage(mon24Url(mid, 'death', i));
    }
  }
  for (const [mid, m6] of Object.entries(MON_6_META)) {
    for (const fn of [...m6.move, 'attack', 'hit', m6.dead]) enqueueImage(mon6Url(mid, fn));
  }
  for (let t = 1; t <= 6; t++) enqueueImage(mapGroundUrl(t));
}

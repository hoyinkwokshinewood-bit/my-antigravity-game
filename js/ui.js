/* 全遊戲 UI 控制器：
   - 嚴守用戶真機規則：全畫面覆蓋層、選中項目釘喺頂部、下一步操作一撳即達、重渲染保留 scrollTop
   - 嚴禁任何「戰力」分數：比較畫面逐條對照詞綴升綠跌紅＋流派機制標籤
   - 第 7 階段三環星座天賦盤（赤紅戰魂／蒼藍秘法／翠綠疾影 SVG 星圖＋底部固定詳情）
   - 下半屏常駐廣東話聊天室（三段高度切換＋AI 居民互動＋流派碼一鍵貼出與套用） */

import { hero24Url, getHeroFrame, ensureHeroLoaded } from './assets.js';
import { SKILLS, SUPPORTS, SUPPORT_MAP, ELEM, tagZh } from './data/skills.js';
import { SLOTS, SLOT_GRID, RARITY_INFO, LEGENDARIES, LEG_MAP } from './data/items.js';
import { HEROES, MAPS, PETS, CONSTELLATIONS, FRIENDS, FRIEND_MAP, AMBIENT_CHAT_LINES } from './data/world.js';
import {
  S, fmt, irnd, pick, xpNeeded, freeTalentPoints, usedTalentPoints,
  formatAffixText, itemFitsEquipSlot, equipItemToSlot, unequipSlot,
  applyTransmute, applyChaos, smeltItem, makeLegendary, resetStarterState,
  saveGame, exportBuildCode, importBuildCode,
} from './state.js';
import { checkSupportMatch } from './pipeline.js';
import {
  world, heroEnt, recompileBuild, startRiftMap, tryActivateSkill, triggerBondUltimate,
  getHeroStateSummary, notifyWeaponSwapped,
} from './combat.js';
import { drawEquippedWeapons, getWeaponBadgeLabel } from './weaponVisuals.js';
import { startTrinityDungeon, startResonanceRuins, startStormSpire, DG_DIFFICULTIES } from './dungeons.js';
import { playClick, toggleSfx, isSfxOn, playLegendaryDrop } from './audio.js';

let activePanel = null;
let selectedEquipSlot = '主手';
let workshopTab = 'craft'; // 'craft' | 'exchange'
let selectedCraftItemId = null;
let selectedConstellation = 'red';
let selectedStarNodeKey = 'r1';
let socialTab = 'pet'; // 'pet' | 'friend'
let gemFilter = 'all'; // 'all' | 'core' | 'aura_guard' | 'active' | 'support'
let selectedDgDiff = 'normal'; // 'normal' | 'heroic' | 'epic'

let chatChannel = 'world';
let chatMode = 1; // 0: 半屏('f'), 1: 四分之一('q' 預設), 2: 收起('h')
const chatLogs = { world: [], guild: [], team: [], friend: [] };

const $ = (id) => document.getElementById(id);

/* 保留捲動位置輔助：重繪列表唔會彈返上頂！ */
function renderScrollPreserved(container, htmlBuilder) {
  const prevTop = container.scrollTop;
  container.innerHTML = htmlBuilder();
  container.scrollTop = prevTop;
}

export function showDropToast(text, isLeg = false) {
  const wrap = $('dropToastList');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = `dropToast${isLeg ? ' leg' : ''}`;
  el.textContent = text;
  wrap.appendChild(el);
  while (wrap.children.length > 4) wrap.firstChild.remove();
  setTimeout(() => el.remove(), 3400);
}

/* ---------- 頂部 HUD 與舞台即時狀態同步 ---------- */
export function syncHud() {
  const hDef = HEROES[S.hero] || HEROES[0];
  $('hudHeroImg').src = hero24Url(hDef.spr, 'idle', 1);
  $('hudHeroName').textContent = hDef.name;
  $('hudLv').textContent = `Lv.${S.lv}`;
  $('hudXpFill').style.width = `${Math.min(100, (S.xp / Math.max(1, xpNeeded(S.lv))) * 100)}%`;

  $('hudHpFill').style.width = `${Math.min(100, (heroEnt.hp / Math.max(1, heroEnt.maxHp)) * 100)}%`;
  const shSuffix = heroEnt.shield > 0 ? `+${Math.round(heroEnt.shield)}` : '';
  $('hudHpTxt').textContent = `${Math.max(0, Math.round(heroEnt.hp))}${shSuffix}/${heroEnt.maxHp}`;

  const maxMp = Math.max(1, heroEnt.maxMp);
  const resPct = Math.min(75, (heroEnt.reservedMp / maxMp) * 100);
  $('hudMpFill').style.width = `${Math.min(100, (heroEnt.mp / maxMp) * 100)}%`;
  const resEl = $('hudMpReserve');
  if (resEl) resEl.style.width = `${resPct}%`;
  $('hudMpTxt').textContent = heroEnt.reservedMp > 0
    ? `${Math.max(0, Math.round(heroEnt.mp))}/${Math.max(1, heroEnt.maxMp - heroEnt.reservedMp)}`
    : `${Math.max(0, Math.round(heroEnt.mp))}/${heroEnt.maxMp}`;

  $('hudGold').textContent = fmt(S.gold);
  $('hudLegShard').textContent = fmt(S.legShard);

  const mDef = MAPS[S.mapTier];
  $('stageMapName').textContent = mDef.name;
  $('stageLoopTag').textContent = `第 ${S.mapLoop} 輪`;

  const aliveNormal = world.monsters.filter((m) => m.hp > 0 && !m.isBoss).length;
  const bossAlive = world.boss && world.boss.hp > 0;
  $('stageKillInfo').textContent = bossAlive
    ? `怪群 ${aliveNormal} · Boss 在場`
    : `🌀 傳送門已開 · 總擊殺 ${fmt(S.kills)}`;

  const bossBar = $('bossBarWrap');
  if (bossAlive && Math.hypot(world.boss.x - heroEnt.x, world.boss.y - heroEnt.y) < 420) {
    bossBar.classList.remove('hidden');
    const pct = Math.max(0, (world.boss.hp / world.boss.maxHp) * 100);
    $('bossBarFill').style.width = `${pct}%`;
    const shTxt = world.boss.shield > 0 ? ` [護盾 ${fmt(world.boss.shield)}]` : '';
    $('bossBarTxt').textContent = `👑 ${world.boss.name} ${fmt(world.boss.hp)} / ${fmt(world.boss.maxHp)}${shTxt}`;
  } else {
    bossBar.classList.add('hidden');
  }

  $('stateBanner').textContent = getHeroStateSummary();

  /* 徽章提示 */
  const bagBadge = $('bagBadge');
  if (S.newLootCount > 0) {
    bagBadge.textContent = S.newLootCount > 99 ? '99+' : String(S.newLootCount);
    bagBadge.classList.remove('hidden');
  } else {
    bagBadge.classList.add('hidden');
  }

  const tPts = freeTalentPoints();
  const tBadge = $('talentBadge');
  if (tPts > 0) {
    tBadge.textContent = String(tPts);
    tBadge.classList.remove('hidden');
  } else {
    tBadge.classList.add('hidden');
  }

  /* 結契合擊大招掣 */
  const bondBtn = $('bondUltBtn');
  const partner = S.bondId ? FRIEND_MAP[S.bondId] : null;
  if (!partner) {
    bondBtn.disabled = true;
    $('bondUltSub').textContent = '未結契';
  } else if (S.bondCharge >= 100) {
    bondBtn.disabled = false;
    $('bondUltSub').textContent = `${partner.name} 滿氣`;
  } else {
    bondBtn.disabled = true;
    $('bondUltSub').textContent = `${Math.floor(S.bondCharge)}%`;
  }

  /* 更新手動技能掣冷卻掃圈與 MP 灰化 */
  updateSkillBarLiveState();
}

export function renderMapHeaderAndTierBar() {
  const mDef = MAPS[S.mapTier];
  $('stageMapTags').innerHTML = mDef.tags.map((t) => `<span class="mtag">${t}</span>`).join('');

  const bar = $('mapTierBar');
  bar.innerHTML = [1, 2, 3, 4, 5, 6].map((t) => {
    const active = t === S.mapTier ? ' on' : '';
    return `<button class="mapBtn${active}" data-tier="${t}" type="button">T${t}</button>`;
  }).join('');
  bar.querySelectorAll('[data-tier]').forEach((btn) => {
    btn.onclick = () => {
      playClick();
      const tier = Number(btn.dataset.tier);
      startRiftMap(tier, false);
      renderMapHeaderAndTierBar();
      syncHud();
    };
  });
}

/* ---------- 手動／半自動／全自動與技能列 ---------- */
export function syncControlModeUI() {
  const btn = $('modeBtn');
  const layer = $('manualLayer');
  const joyZone = $('joyZone');
  $('app').dataset.ctrl = S.controlMode;
  if (S.controlMode === 'auto') {
    btn.className = '';
    btn.innerHTML = `<span>🤖 全自動</span>`;
    layer.classList.add('hidden');
  } else if (S.controlMode === 'semi') {
    btn.className = 'semi';
    btn.innerHTML = `<span>⚡ 半自動</span>`;
    layer.classList.remove('hidden');
    joyZone.classList.add('hidden');
  } else {
    btn.className = 'manual';
    btn.innerHTML = `<span>🕹️ 全手動</span>`;
    layer.classList.remove('hidden');
    joyZone.classList.remove('hidden');
  }

  const acBtn = $('autoCastBtn');
  acBtn.className = S.autoCast ? 'on' : '';
  acBtn.textContent = `自動施放：${S.autoCast ? '開' : '閂'}`;
  renderSkillDockButtons();
}

export function renderSkillDockButtons() {
  const bar = $('skillBar');
  if (!bar || !world.compiled) return;
  const instances = world.compiled.instances;
  bar.innerHTML = instances.map((inst, idx) => `
    <button class="skBtn${inst.isAura ? ' auraBtn' : inst.isGuard ? ' guardBtn' : ''}" data-skidx="${idx}" type="button" title="${inst.skill.name}">
      <span class="skDisc" style="background:${inst.elemColor}">${inst.skill.ch}</span>
      <span class="cdOverlay" id="cdOv_${idx}"></span>
      <span class="mpTag">${inst.isAura ? `${inst.reservePct}%` : inst.isChannel ? inst.chanCost : inst.manaCost}</span>
    </button>
  `).join('');

  bar.querySelectorAll('[data-skidx]').forEach((btn) => {
    btn.onclick = () => {
      const inst = world.compiled.instances[Number(btn.dataset.skidx)];
      if (inst) tryActivateSkill(inst);
    };
  });
}

function updateSkillBarLiveState() {
  if (S.controlMode === 'auto' || !world.compiled) return;
  const bar = $('skillBar');
  const btns = bar.querySelectorAll('.skBtn');
  btns.forEach((btn, idx) => {
    const inst = world.compiled.instances[idx];
    if (!inst) return;
    if (inst.isAura) {
      const isAuraOn = heroEnt.activeAuras.has(inst.id);
      btn.classList.toggle('chanOn', isAuraOn);
      btn.classList.toggle('nomp', false);
      return;
    }
    const need = inst.isChannel ? inst.chanCost : inst.manaCost;
    const isChanOn = heroEnt.channelInst && heroEnt.channelInst.id === inst.id;
    btn.classList.toggle('nomp', heroEnt.mp < need && !isChanOn);
    btn.classList.toggle('chanOn', !!isChanOn);

    const ov = $(`cdOv_${idx}`);
    const cdLeft = world.cooldowns.get(inst.id) || 0;
    if (ov) {
      if (cdLeft > 0.02) {
        const deg = Math.round(Math.min(360, (cdLeft / Math.max(0.1, inst.cd)) * 360));
        ov.style.background = `conic-gradient(rgba(10,14,20,0.72) ${deg}deg, transparent 0deg)`;
      } else {
        ov.style.background = 'none';
      }
    }
  });
}

/* ---------- 常駐廣東話聊天室（三段高度循環＋流派碼互動） ---------- */
export function pushChatMessage(channel, senderId, text) {
  const rec = { senderId, text, ts: Date.now() };
  if (!chatLogs[channel]) chatLogs[channel] = [];
  chatLogs[channel].push(rec);
  if (chatLogs[channel].length > 60) chatLogs[channel].shift();
  if (channel === chatChannel) renderChatMessages();
}

function renderChatMessages() {
  const list = $('chatList');
  if (!list) return;
  const msgs = chatLogs[chatChannel] || [];
  list.innerHTML = msgs.map((m) => {
    if (m.senderId === 'sys') {
      return `<div class="msg sys"><div class="mtext">${m.text}</div></div>`;
    }
    const isMe = m.senderId === 'me';
    const f = isMe ? null : FRIEND_MAP[m.senderId];
    const hDef = HEROES[S.hero] || HEROES[0];
    const avImg = isMe ? hero24Url(hDef.spr, 'idle', 1) : hero24Url(f?.spr || 'mage', 'idle', 1);
    const nameHtml = isMe
      ? `<div class="mname">${hDef.name}（你）</div>`
      : `<div class="mname">${f?.name || '旅人'}<span class="role">${f?.job || ''}</span></div>`;

    /* 將流派碼轉做可一鍵套用膠囊掣 */
    const safeTxt = m.text.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(
      /\[BUILD:([A-Za-z0-9+/=]+)\]/g,
      (full) => `<span class="buildChip" data-bcode="${full}">📋 套用流派碼</span>`
    );

    return `
      <div class="msg${isMe ? ' me' : ''}">
        <div class="mav" style="background:${isMe ? '#ffd166' : (f?.color || '#9ec5fe')}"><img src="${avImg}" alt="" /></div>
        <div class="mbody">${nameHtml}<div class="mtext">${safeTxt}</div></div>
      </div>
    `;
  }).join('');

  list.querySelectorAll('[data-bcode]').forEach((chip) => {
    chip.onclick = () => applySharedBuild(chip.dataset.bcode);
  });
  list.scrollTop = list.scrollHeight;
}

function applySharedBuild(codeStr) {
  const data = importBuildCode(codeStr);
  if (!data) {
    showDropToast('流派碼格式無效', false);
    return;
  }
  if (typeof data.h === 'number' && HEROES[data.h]) {
    S.hero = data.h;
    ensureHeroLoaded(HEROES[S.hero].spr);
  }
  if (data.t) S.talents = data.t;
  saveGame();
  recompileBuild();
  syncHud();
  showDropToast(`✅ 已套用 ${HEROES[S.hero].name} 流派配置！`, true);
}

/* ---------- 全屏覆蓋面板開啟與渲染 ---------- */
export function openPanel(panelName) {
  playClick();
  activePanel = panelName;
  if (panelName === 'equip') S.newLootCount = 0;
  $('sheet').classList.remove('hidden');
  $('gemDrawerWrap').classList.add('hidden');
  renderActivePanel();
  syncHud();
}

export function closePanel() {
  playClick();
  activePanel = null;
  $('sheet').classList.add('hidden');
  $('gemDrawerWrap').classList.add('hidden');
}

function renderActivePanel() {
  if (!activePanel) return;
  const tabsEl = $('sheetTabs');
  const fixedEl = $('sheetFixed');
  const scrollEl = $('sheetScroll');
  const footEl = $('sheetFoot');

  tabsEl.classList.add('hidden');
  footEl.classList.add('hidden');
  fixedEl.classList.remove('hidden');

  if (activePanel === 'hero') renderHeroPanel(fixedEl, scrollEl);
  else if (activePanel === 'equip') renderEquipPanel(tabsEl, fixedEl, scrollEl);
  else if (activePanel === 'talent') renderConstellationPanel(tabsEl, fixedEl, scrollEl, footEl);
  else if (activePanel === 'workshop') renderWorkshopPanel(tabsEl, fixedEl, scrollEl);
  else if (activePanel === 'social') renderSocialPanel(tabsEl, fixedEl, scrollEl);
  else if (activePanel === 'dungeon') renderDungeonMenuPanel(fixedEl, scrollEl);
}

/* 1. 英雄選擇面板（全 6 位 24 格真圖英雄，包括母檔新接入第 6 英雄「夜璃 · 虛空魔導師」） */
function renderHeroPanel(fixedEl, scrollEl) {
  $('sheetTitle').textContent = '🧙 選擇冒險英雄（6 大職業自由換武）';
  const cur = HEROES[S.hero] || HEROES[0];
  fixedEl.innerHTML = `
    <div style="display:flex;gap:12px;align-items:center;">
      <div class="heroSpriteBox"><img src="${hero24Url(cur.spr, 'idle', 1)}" alt="${cur.name}" /></div>
      <div>
        <div style="font-size:17px;font-weight:900;">${cur.name} <span class="legBadge">${cur.title}</span></div>
        <div style="font-size:13px;font-weight:800;color:var(--accent);margin-top:2px;">專屬特性【${cur.trait}】</div>
        <div style="font-size:12.5px;line-height:1.45;margin-top:2px;">${cur.traitDesc}</div>
      </div>
    </div>
  `;

  renderScrollPreserved(scrollEl, () => `
    <div style="font-size:12px;color:var(--ink-soft);margin-bottom:8px;">
      💡 自由裝備制：切換英雄後身上全部裝備、插槽技能石同星座天賦完整保留！任何英雄都可雙持劍、拎碎星法杖或千羽長弓。
    </div>
    <div class="heroGrid">
      ${HEROES.map((h) => `
        <div class="heroSelectCard${h.id === S.hero ? ' sel' : ''}">
          <div class="heroSpriteBox"><img src="${hero24Url(h.spr, 'idle', 1)}" alt="${h.name}" /></div>
          <div style="flex:1;min-width:0;">
            <div style="font-weight:900;font-size:15px;">${h.name} <small style="color:var(--ink-soft)">${h.title}</small></div>
            <div style="font-size:12px;font-weight:800;color:var(--accent);">${h.trait}</div>
            <div style="font-size:11.5px;color:var(--ink-soft);margin:2px 0 6px;">${h.desc}</div>
            <button class="btn small ${h.id === S.hero ? '' : 'primary'}" data-pickhero="${h.id}" type="button" ${h.id === S.hero ? 'disabled' : ''}>
              ${h.id === S.hero ? '出戰中' : '切換出戰'}
            </button>
          </div>
        </div>
      `).join('')}
    </div>
  `);

  scrollEl.querySelectorAll('[data-pickhero]').forEach((btn) => {
    btn.onclick = () => {
      playClick();
      S.hero = Number(btn.dataset.pickhero);
      ensureHeroLoaded(HEROES[S.hero].spr);
      saveGame();
      recompileBuild();
      renderActivePanel();
      syncHud();
    };
  });
}

/* 2. 裝備與插槽流派面板（上半固定 9 槽人形網格＋放大插槽連線器＋即時編譯摘要；下半只列該欄位裝備＋逐行綠升紅跌對比） */
function renderEquipPanel(tabsEl, fixedEl, scrollEl) {
  $('sheetTitle').textContent = '⚔️ 裝備與技能插槽連線';
  if (!world.compiled) recompileBuild();

  const curItem = S.equipped[selectedEquipSlot] || null;
  const instances = world.compiled.instances;

  /* 計算插槽點圖示 */
  const renderDots = (it) => {
    if (!it || !it.sockets) return '';
    const parts = [];
    for (const grp of it.links || []) {
      grp.forEach((sIdx, i) => {
        const g = it.socketedGems?.[sIdx];
        const cls = !g ? '' : SKILLS[g] ? 'act' : 'sup';
        parts.push(`<i class="${cls}"></i>`);
        if (i < grp.length - 1) parts.push('<b class="lk"></b>');
      });
    }
    return `<div class="sockDots">${parts.join('')}</div>`;
  };

  /* 選中裝備嘅插槽連線器（唔合標籤嘅輔助石變灰並寫明「需要［投射物］」） */
  let socketBoardHtml = '<div style="font-size:12px;color:var(--ink-soft);margin-top:6px;">此欄位未穿戴有插槽裝備</div>';
  if (curItem && curItem.sockets > 0) {
    const groupHtmls = [];
    const invalidReasons = [];
    (curItem.links || []).forEach((grp) => {
      const activeTagsInGroup = [];
      grp.forEach((idx) => {
        const gKey = curItem.socketedGems?.[idx];
        if (gKey && SKILLS[gKey]) activeTagsInGroup.push(...SKILLS[gKey].tags);
      });

      const nodes = grp.map((sIdx) => {
        const gKey = curItem.socketedGems?.[sIdx];
        if (!gKey) {
          return `<button class="sockNode empty" data-sock="${sIdx}" type="button">＋ 插石</button>`;
        }
        if (SKILLS[gKey]) {
          const sk = SKILLS[gKey];
          return `<button class="sockNode" data-sock="${sIdx}" type="button"><span class="disc" style="width:22px;height:22px;font-size:11px;background:${ELEM[sk.elem].color}">${sk.ch}</span>${sk.name}</button>`;
        }
        const sup = SUPPORT_MAP[gKey];
        if (sup) {
          let isInvalid = false;
          if (activeTagsInGroup.length === 0) {
            isInvalid = true;
            invalidReasons.push(`【${sup.name}】未連主動技`);
          } else {
            const chk = checkSupportMatch(sup, activeTagsInGroup);
            if (!chk.valid) {
              isInvalid = true;
              invalidReasons.push(`【${sup.name}】${chk.reason}`);
            }
          }
          return `<button class="sockNode${isInvalid ? ' invalid' : ''}" data-sock="${sIdx}" type="button">💎 ${sup.name}</button>`;
        }
        return '';
      });
      groupHtmls.push(nodes.join('<span class="linkBar"></span>'));
    });

    socketBoardHtml = `
      <div class="socketBoard">${groupHtmls.join('<span class="linkBreak"></span>')}</div>
      ${invalidReasons.length ? `<div style="font-size:11.5px;color:var(--red);font-weight:800;">⚠️ 未生效輔助：${invalidReasons.join('；')}</div>` : '<div style="font-size:11px;color:var(--ink-soft);">點擊任何洞口即可更換／拔除主動技或輔助石（試玩版無限任插）</div>'}
    `;
  } else if (curItem) {
    socketBoardHtml = '<div style="font-size:12px;color:var(--ink-soft);margin-top:4px;">飾品欄位無技能插槽，專注提供強力詞綴與傳奇機制。</div>';
  }

  const curLeg = curItem?.leg ? LEG_MAP[curItem.leg] : null;
  const mainWpn = S.equipped['主手'] || null;
  const offWpn = S.equipped['副手'] || null;
  const hDef = HEROES[S.hero] || HEROES[0];

  const fmtSkillSummary = (i) => {
    const supTag = i.validSupports.length ? ` (+${i.validSupports.length}輔)` : '';
    if (i.isAura) return `✦ ${i.skill.name} · 保留${i.reservePct}% MP${supTag}`;
    if (i.isGuard) return `🛡️ ${i.skill.name} · CD ${i.cd.toFixed(1)}s · MP ${i.manaCost}${supTag}`;
    return `${i.skill.name} ${Math.round(i.dmgMin)}–${Math.round(i.dmgMax)}傷 · 暴${i.critChance.toFixed(1)}% · CD ${i.cd.toFixed(2)}s · MP ${i.isChannel ? i.chanCost + '/跳' : i.manaCost}${supTag}`;
  };

  fixedEl.innerHTML = `
    <div class="equipTopGrid">
      <div>
        <div class="equipPreviewStrip">
          <canvas id="equipWeaponPreview" width="116" height="84"></canvas>
          <div class="equipPreviewMeta">
            <div style="font-weight:800;font-size:12px;color:#fff8eb;">${hDef.name} · 外觀預覽</div>
            <div class="wpnLookRow"><span>主手</span><b>${getWeaponBadgeLabel(mainWpn)}</b></div>
            <div class="wpnLookRow"><span>副手</span><b>${getWeaponBadgeLabel(offWpn)}</b></div>
          </div>
        </div>
        <div class="slotGrid">
          ${SLOT_GRID.map((slot) => {
            const it = S.equipped[slot];
            const rCls = it ? RARITY_INFO[it.rarity].cls : '';
            return `
              <button class="slotCell${slot === selectedEquipSlot ? ' sel' : ''}" data-eqslot="${slot}" type="button">
                <div class="sl">${slot}</div>
                <div class="sn ${rCls}">${it ? it.name : '— 空 —'}</div>
                ${renderDots(it)}
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <div style="font-weight:900;font-size:14px;">
            [${selectedEquipSlot}] ${curItem ? `<span class="${RARITY_INFO[curItem.rarity].cls}">${curItem.name}</span>` : '未裝備'}
          </div>
          ${curItem ? `<button id="btnUnequipCur" class="btn small" type="button">卸下</button>` : ''}
        </div>
        ${curItem ? `<div style="margin-top:3px;">${(curItem.affixes || []).map((a) => `<div class="affixLine"><span class="kindTag">${a.kind === 'prefix' ? '前' : '後'}</span>${formatAffixText(a)}</div>`).join('')}</div>` : ''}
        ${curLeg ? `<div style="font-size:11.5px;color:var(--rar3);font-weight:800;margin-top:3px;">★ ${curLeg.mech}</div>` : ''}
        ${socketBoardHtml}
      </div>
    </div>

    <div style="margin-top:8px;padding-top:7px;border-top:1px solid var(--line);font-size:11px;">
      <div style="font-weight:700;color:var(--ink-soft);margin-bottom:4px;">⚡ 即時編譯流派技能</div>
      <div style="display:flex;flex-wrap:wrap;gap:4px;">
        ${instances.map((i) => `<span class="mtag" style="display:inline-flex;align-items:center;padding:1.5px 7px;${i.isAura ? 'border-color:rgba(255,217,102,0.45);color:#ffd97d;' : i.isGuard ? 'border-color:rgba(76,224,155,0.45);color:#69db7c;' : ''}">${fmtSkillSummary(i)}</span>`).join('')}
      </div>
    </div>
  `;

  /* 立即繪製英雄＋實時武器外觀預覽畫布 */
  const pvCanvas = $('equipWeaponPreview');
  if (pvCanvas) {
    const pctx = pvCanvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    pvCanvas.width = Math.round(116 * dpr);
    pvCanvas.height = Math.round(84 * dpr);
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pctx.clearRect(0, 0, 116, 84);
    const rg = pctx.createRadialGradient(58, 52, 6, 58, 52, 46);
    rg.addColorStop(0, 'rgba(240, 185, 56, 0.22)');
    rg.addColorStop(1, 'rgba(10, 14, 22, 0)');
    pctx.fillStyle = rg;
    pctx.fillRect(0, 0, 116, 84);
    pctx.fillStyle = 'rgba(0,0,0,0.34)';
    pctx.beginPath();
    pctx.ellipse(58, 74, 24, 7, 0, 0, Math.PI * 2);
    pctx.fill();
    const hImg = getHeroFrame(hDef.spr, 'idle', 1);
    if (hImg) {
      const dh = 66;
      const dw = dh * (hImg.naturalWidth / Math.max(1, hImg.naturalHeight));
      pctx.drawImage(hImg, 58 - dw / 2, 76 - dh, dw, dh);
    }
    drawEquippedWeapons(pctx, {
      x: 58,
      y: 71,
      face: 1,
      state: 'Idle',
      animT: world.t,
      casting: null,
      isChanneling: false,
      mainItem: mainWpn,
      offItem: offWpn,
      scale: 0.85,
    });
  }

  fixedEl.querySelectorAll('[data-eqslot]').forEach((b) => {
    b.onclick = () => {
      playClick();
      selectedEquipSlot = b.dataset.eqslot;
      renderActivePanel();
    };
  });

  const unBtn = $('btnUnequipCur');
  if (unBtn) {
    unBtn.onclick = () => {
      playClick();
      unequipSlot(selectedEquipSlot);
      if (selectedEquipSlot === '主手' || selectedEquipSlot === '副手') notifyWeaponSwapped(null);
      recompileBuild();
      renderActivePanel();
      syncHud();
    };
  }

  fixedEl.querySelectorAll('[data-sock]').forEach((b) => {
    b.onclick = () => openGemDrawer(selectedEquipSlot, Number(b.dataset.sock));
  });

  /* 下半捲動區：只過濾出可裝入當前選中欄位嘅背包候補裝，並顯示逐條詞綴綠升紅跌對比！ */
  const candidates = S.bag.filter((it) => itemFitsEquipSlot(it, selectedEquipSlot));
  renderScrollPreserved(scrollEl, () => {
    if (candidates.length === 0) {
      return `<div class="card" style="text-align:center;color:var(--ink-soft);">背包暫時冇適合【${selectedEquipSlot}】嘅候補裝備，去裂隙刷怪或者去工坊用傳奇碎片兌換啦！</div>`;
    }
    return `
      <div style="font-size:12.5px;font-weight:900;margin-bottom:6px;">🎒 可裝備於【${selectedEquipSlot}】嘅候補裝備（共 ${candidates.length} 件）</div>
      ${candidates.map((it) => renderCandidateItemCard(it, curItem)).join('')}
    `;
  });

  scrollEl.querySelectorAll('[data-equipid]').forEach((btn) => {
    btn.onclick = () => {
      playClick();
      const it = S.bag.find((x) => x.id === Number(btn.dataset.equipid));
      if (it && equipItemToSlot(it, selectedEquipSlot)) {
        if (selectedEquipSlot === '主手' || selectedEquipSlot === '副手') notifyWeaponSwapped(it);
        recompileBuild();
        renderActivePanel();
        syncHud();
      }
    };
  });

  scrollEl.querySelectorAll('[data-smeltid]').forEach((btn) => {
    btn.onclick = () => {
      playClick();
      const it = S.bag.find((x) => x.id === Number(btn.dataset.smeltid));
      if (it) {
        const msg = smeltItem(it);
        if (msg) showDropToast(msg, false);
        renderActivePanel();
        syncHud();
      }
    };
  });
}

function renderCandidateItemCard(item, equippedItem) {
  const leg = item.leg ? LEG_MAP[item.leg] : null;
  const rInfo = RARITY_INFO[item.rarity];
  const iconUrl = item.icon || leg?.icon || null;

  /* 逐條詞綴對比現穿裝備（升綠跌紅，絕唔計綜合戰力分！） */
  const oldMap = {};
  (equippedItem?.affixes || []).forEach((a) => { oldMap[a.key] = (oldMap[a.key] || 0) + a.val; });
  const newMap = {};
  (item.affixes || []).forEach((a) => { newMap[a.key] = (newMap[a.key] || 0) + a.val; });

  const diffParts = [];
  for (const a of item.affixes || []) {
    const prev = oldMap[a.key] || 0;
    const delta = a.val - prev;
    if (delta > 0) diffParts.push(`<span class="up">▲ ${a.name} +${Number(delta.toFixed(1))}</span>`);
    else if (delta < 0) diffParts.push(`<span class="dn">▼ ${a.name} ${Number(delta.toFixed(1))}</span>`);
  }
  for (const oa of equippedItem?.affixes || []) {
    if (!newMap[oa.key]) {
      diffParts.push(`<span class="dn">▼ 失去 ${oa.name} (${oa.val})</span>`);
    }
  }

  return `
    <div class="card">
      <div class="itemHead">
        <div style="display:flex;align-items:center;gap:8px;">
          ${iconUrl ? `<img class="itemIcon" src="${iconUrl}" alt="" />` : ''}
          <div>
            <div style="font-weight:900;font-size:15px;" class="${rInfo.cls}">
              ${item.name}
              ${leg ? `<span class="legBadge">${leg.group}</span>` : `<small style="font-size:11px;">(${rInfo.name})</small>`}
            </div>
            <div style="font-size:11.5px;color:var(--ink-soft);">
              ${item.slot}${item.sockets ? ` · ${item.sockets} 洞（最大 ${Math.max(...item.links.map((g) => g.length))} 連）` : ''}
            </div>
          </div>
        </div>
      </div>

      <div style="margin-top:5px;">
        ${(item.affixes || []).map((a) => `<div class="affixLine"><span class="kindTag">${a.kind === 'prefix' ? '前' : '後'}</span>${formatAffixText(a)}</div>`).join('') || '<div class="affixLine" style="color:var(--ink-soft)">白裝無詞綴（可去工坊用變異結晶點成藍裝）</div>'}
      </div>
      ${leg ? `<div style="margin-top:4px;font-size:12px;font-weight:800;color:var(--rar3);">★ 傳奇機制：${leg.mech}</div>` : ''}
      ${equippedItem && diffParts.length ? `<div class="diffBox">對比現裝：${diffParts.join(' · ')}</div>` : ''}

      <div class="rowBtns">
        <button class="btn primary" style="flex:1;" data-equipid="${item.id}" type="button">⚡ 一鍵裝備至${selectedEquipSlot}</button>
        <button class="btn" data-smeltid="${item.id}" type="button">🔥 熔煉</button>
      </div>
    </div>
  `;
}

/* 技能石選擇抽屜（支援分類過濾＋即時標示輔助石是否符合同連線組主動技標籤） */
function openGemDrawer(equipSlot, sockIdx) {
  playClick();
  const item = S.equipped[equipSlot];
  if (!item) return;

  const wrap = $('gemDrawerWrap');
  wrap.classList.remove('hidden');

  /* 找出此洞所屬連線組內已有嘅主動技能標籤 */
  const grp = (item.links || []).find((g) => g.includes(sockIdx)) || [sockIdx];
  const groupActiveTags = [];
  grp.forEach((idx) => {
    if (idx === sockIdx) return;
    const gk = item.socketedGems?.[idx];
    if (gk && SKILLS[gk]) groupActiveTags.push(...SKILLS[gk].tags);
  });

  const paintDrawer = () => {
    const curGem = item.socketedGems?.[sockIdx];
    $('gemDrawerHead').innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <b>鑲嵌技能石 — ${item.name}（第 ${sockIdx + 1} 洞）</b>
        <div style="display:flex;gap:6px;">
          ${curGem ? `<button id="btnRemoveGem" class="btn small" type="button">拔除寶石</button>` : ''}
          <button id="btnCloseGemDrawer" class="btn small" type="button">✕</button>
        </div>
      </div>
      <div style="display:flex;gap:4px;margin-top:7px;flex-wrap:wrap;">
        ${[
          ['all', '全部'],
          ['core', '核心精選'],
          ['aura_guard', '🛡️ 光環／防禦'],
          ['active', '⚔️ 攻擊主動'],
          ['support', '💎 輔助石'],
        ].map(([k, lbl]) => `<button class="btn small ${gemFilter === k ? 'primary' : ''}" data-gf="${k}" type="button">${lbl}</button>`).join('')}
      </div>
    `;

    $('btnCloseGemDrawer').onclick = () => wrap.classList.add('hidden');
    const rmBtn = $('btnRemoveGem');
    if (rmBtn) {
      rmBtn.onclick = () => {
        item.socketedGems[sockIdx] = null;
        saveGame();
        recompileBuild();
        wrap.classList.add('hidden');
        renderActivePanel();
        syncHud();
      };
    }
    $('gemDrawerHead').querySelectorAll('[data-gf]').forEach((b) => {
      b.onclick = () => {
        gemFilter = b.dataset.gf;
        paintDrawer();
      };
    });

    const cards = [];
    if (gemFilter !== 'support') {
      Object.values(SKILLS).forEach((sk) => {
        const isDef = !!(sk.isAura || sk.isGuard);
        if (gemFilter === 'core' && !sk.core) return;
        if (gemFilter === 'aura_guard' && !isDef) return;
        if (gemFilter === 'active' && isDef) return;

        const zhTags = sk.tags.map((t) => `［${tagZh(t)}］`).join('');
        const roleBadge = sk.isAura
          ? '<span class="legBadge" style="background:rgba(255,217,102,0.22);color:#ffd97d;border-color:rgba(255,217,102,0.5);">✦ 常駐光環</span>'
          : sk.isGuard
            ? '<span class="legBadge" style="background:rgba(76,224,155,0.2);color:#69db7c;border-color:rgba(76,224,155,0.45);">🛡️ 防禦守護</span>'
            : sk.core
              ? '<span class="legBadge">核心主動</span>'
              : '<small style="color:var(--ink-soft)">主動技</small>';
        const costTxt = sk.isAura
          ? `保留 ${sk.reservePct}% 魔力`
          : `MP ${sk.chanCost ? sk.chanCost + '/跳' : sk.mana}${sk.isGuard ? ` · CD ${sk.cd}s` : ''}`;

        cards.push(`
          <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div>
              <div style="font-weight:900;font-size:13.5px;display:flex;align-items:center;flex-wrap:wrap;gap:4px;">
                <span class="disc" style="width:22px;height:22px;font-size:11px;background:${ELEM[sk.elem].color};">${sk.ch}</span>
                <span>${sk.name}</span> ${roleBadge}
              </div>
              <div style="font-size:10.5px;color:${sk.isAura ? '#ffd97d' : sk.isGuard ? '#69db7c' : 'var(--accent)'};font-weight:700;margin-top:2px;">${zhTags} · ${costTxt}</div>
              <div style="font-size:11.5px;color:var(--ink-soft);margin-top:2px;">${sk.desc}</div>
            </div>
            <button class="btn ${sk.isAura ? 'gold' : sk.isGuard ? 'teal' : 'primary'} small" data-putgem="${sk.key}" type="button">鑲嵌</button>
          </div>
        `);
      });
    }

    if (gemFilter !== 'active' && gemFilter !== 'aura_guard') {
      SUPPORTS.forEach((sup) => {
        if (gemFilter === 'core' && !sup.core) return;
        const reqTxt = sup.requiresTags.length
          ? `要求任一：${sup.requiresTags.map((t) => `［${tagZh(t)}］`).join('')}`
          : '通用（任何技能皆可）';
        const matchInfo = groupActiveTags.length > 0 ? checkSupportMatch(sup, groupActiveTags) : { valid: true, reason: '' };

        cards.push(`
          <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;${!matchInfo.valid ? 'opacity:0.65;' : ''}">
            <div>
              <div style="font-weight:900;font-size:13.5px;">
                💎 ${sup.name} ${sup.core ? '<span class="legBadge">核心輔助</span>' : '<small style="color:var(--teal)">輔助石</small>'}
              </div>
              <div style="font-size:10.5px;font-weight:700;color:${matchInfo.valid ? 'var(--teal)' : 'var(--red)'};margin-top:2px;">
                ${reqTxt} ${!matchInfo.valid ? `（同組主動技不符：${matchInfo.reason}，插入後會變灰）` : ''}
              </div>
              <div style="font-size:11.5px;color:var(--ink-soft);margin-top:2px;">${sup.desc}</div>
            </div>
            <button class="btn teal small" data-putgem="${sup.key}" type="button">鑲嵌</button>
          </div>
        `);
      });
    }

    $('gemDrawerList').innerHTML = cards.join('');
    $('gemDrawerList').querySelectorAll('[data-putgem]').forEach((b) => {
      b.onclick = () => {
        playClick();
        item.socketedGems[sockIdx] = b.dataset.putgem;
        saveGame();
        recompileBuild();
        wrap.classList.add('hidden');
        renderActivePanel();
        syncHud();
      };
    });
  };

  paintDrawer();
}

/* 3. 三環星座天賦盤（超大易撳星點＋再點即升級＋雙支解鎖核心＋下方快點列表＋單點退回！） */
function renderConstellationPanel(tabsEl, fixedEl, scrollEl, footEl) {
  const freePts = freeTalentPoints();
  $('sheetTitle').textContent = `✨ 三環星座天賦盤（可用星點：${freePts}）`;
  tabsEl.classList.remove('hidden');
  fixedEl.classList.add('hidden');
  footEl.classList.remove('hidden');

  tabsEl.innerHTML = CONSTELLATIONS.map((c) => {
    const spent = c.nodes.reduce((sum, n) => sum + (S.talents[n.key] || 0), 0);
    return `
      <button class="sTab${c.key === selectedConstellation ? ' on' : ''}" data-ctree="${c.key}" type="button">
        ${c.name}${spent > 0 ? ` (${spent})` : ''}
      </button>
    `;
  }).join('');
  tabsEl.querySelectorAll('[data-ctree]').forEach((b) => {
    b.onclick = () => {
      playClick();
      selectedConstellation = b.dataset.ctree;
      const tree = CONSTELLATIONS.find((x) => x.key === selectedConstellation);
      selectedStarNodeKey = tree.nodes[0].key;
      renderActivePanel();
    };
  });

  const tree = CONSTELLATIONS.find((x) => x.key === selectedConstellation) || CONSTELLATIONS[0];
  const nodeByKey = Object.fromEntries(tree.nodes.map((n) => [n.key, n]));
  if (!nodeByKey[selectedStarNodeKey]) selectedStarNodeKey = tree.nodes[0].key;

  const isReqMet = (node) => {
    if (!node.req) return true;
    const reqs = Array.isArray(node.req) ? node.req : [node.req];
    return reqs.some((rk) => (S.talents[rk] || 0) > 0);
  };
  const reqNamesText = (node) => {
    if (!node.req) return '';
    const reqs = Array.isArray(node.req) ? node.req : [node.req];
    return reqs.map((rk) => nodeByKey[rk]?.name || rk).join(' 或 ');
  };
  const canRefundNode = (node) => {
    const cur = S.talents[node.key] || 0;
    if (cur <= 0) return false;
    if (cur > 1) return true;
    // 若降到 0 級，確認冇任何已點亮嘅下級星點係唯獨依賴佢
    for (const child of tree.nodes) {
      if ((S.talents[child.key] || 0) <= 0 || !child.req) continue;
      const reqs = Array.isArray(child.req) ? child.req : [child.req];
      if (!reqs.includes(node.key)) continue;
      const stillSupported = reqs.some((rk) => rk !== node.key && (S.talents[rk] || 0) > 0);
      if (!stillSupported) return false;
    }
    return true;
  };

  const allocateStar = (nodeKey, fillMax = false) => {
    const node = nodeByKey[nodeKey];
    if (!node || !isReqMet(node)) return false;
    const cur = S.talents[nodeKey] || 0;
    const pts = freeTalentPoints();
    if (cur >= node.max || pts <= 0) return false;
    const add = fillMax ? Math.min(node.max - cur, pts) : 1;
    S.talents[nodeKey] = cur + add;
    playClick();
    saveGame();
    recompileBuild();
    renderActivePanel();
    syncHud();
    return true;
  };

  const refundStar = (nodeKey) => {
    const node = nodeByKey[nodeKey];
    if (!node || !canRefundNode(node)) return false;
    S.talents[nodeKey] = Math.max(0, (S.talents[nodeKey] || 0) - 1);
    playClick();
    saveGame();
    recompileBuild();
    renderActivePanel();
    syncHud();
    return true;
  };

  const selNode = nodeByKey[selectedStarNodeKey];

  const svgLines = tree.links.map(([aKey, bKey]) => {
    const a = nodeByKey[aKey];
    const b = nodeByKey[bKey];
    const aLit = (S.talents[aKey] || 0) > 0;
    const bLit = (S.talents[bKey] || 0) > 0;
    const bothLit = aLit && bLit;
    const canReach = aLit && !bLit && freePts > 0;
    const stroke = bothLit ? '#ffd166' : canReach ? 'rgba(94, 224, 138, 0.55)' : 'rgba(160,185,235,0.22)';
    return `<line x1="${a.x}%" y1="${a.y}%" x2="${b.x}%" y2="${b.y}%" stroke="${stroke}" stroke-width="${bothLit ? 3.2 : 2}" stroke-dasharray="${bothLit ? '' : '5,4'}" />`;
  }).join('');

  renderScrollPreserved(scrollEl, () => `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;gap:6px;">
      <div>
        <b style="color:${tree.color};font-size:14px;">${tree.name}</b>
        <span style="font-size:11px;color:var(--ink-soft);margin-left:5px;">點選星點查看 · 再點直接升級</span>
      </div>
      <button id="btnResetTalents" class="btn small" type="button" ${usedTalentPoints() === 0 ? 'disabled' : ''}>🔄 重置</button>
    </div>

    <div class="constellationWrap">
      <svg class="starSvg" aria-hidden="true">
        <circle cx="50%" cy="50%" r="142" fill="none" stroke="rgba(255,255,255,0.05)" stroke-width="1.2" />
        <circle cx="50%" cy="50%" r="88" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="1.2" />
        ${svgLines}
      </svg>
      ${tree.nodes.map((n) => {
        const lv = S.talents[n.key] || 0;
        const reqOk = isReqMet(n);
        const upgradable = reqOk && lv < n.max && freePts > 0;
        const maxed = lv >= n.max;
        const cls = [
          'starNodeBtn',
          n.keystone ? 'keystone' : '',
          lv > 0 ? 'active' : '',
          maxed ? 'maxed' : '',
          upgradable ? 'canAlloc' : '',
          !reqOk ? 'locked' : '',
          n.key === selectedStarNodeKey ? 'sel' : '',
        ].filter(Boolean).join(' ');
        return `
          <button class="${cls}" style="left:${n.x}%;top:${n.y}%;" data-starnode="${n.key}" type="button">
            <span class="starOrb" style="border-color:${maxed ? '#ffd166' : upgradable ? '#5ee08a' : lv > 0 ? '#ffd166' : tree.color};">
              <img src="${n.icon}" alt="" />
              ${upgradable ? '<i class="starPlus">+</i>' : ''}
            </span>
            <span class="starLabel">${n.name.replace('核心 · ', '★')}</span>
            <span class="starLv">${lv}/${n.max}</span>
          </button>
        `;
      }).join('')}
    </div>

    <!-- 超好撳快捷星辰清單（手機單手一撳即升／退點！） -->
    <div class="starQuickList">
      ${tree.nodes.map((n) => {
        const lv = S.talents[n.key] || 0;
        const reqOk = isReqMet(n);
        const upgradable = reqOk && lv < n.max && freePts > 0;
        const refundable = canRefundNode(n);
        return `
          <div class="starRow${n.key === selectedStarNodeKey ? ' sel' : ''}${!reqOk ? ' locked' : ''}" data-starselect="${n.key}">
            <img class="starRowIcon" src="${n.icon}" alt="" />
            <div class="starRowBody">
              <div class="starRowTop">
                <b>${n.name}</b>
                <span class="starRowLv ${lv >= n.max ? 'max' : ''}">${lv}/${n.max}</span>
              </div>
              <div class="starRowDesc">${n.desc}</div>
            </div>
            <div class="starRowActs">
              ${refundable ? `<button class="btn small starActBtn" data-starminus="${n.key}" type="button" title="退回 1 點">－</button>` : ''}
              <button class="btn small ${upgradable ? 'primary' : ''} starActBtn" data-starplus="${n.key}" type="button" ${upgradable ? '' : 'disabled'}>
                ${lv >= n.max ? '已滿' : '＋升'}
              </button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `);

  $('btnResetTalents').onclick = () => {
    playClick();
    S.talents = {};
    saveGame();
    recompileBuild();
    renderActivePanel();
    syncHud();
  };

  /* 點星點：未選中→選中；已選中且可升級→直接升級 +1！ */
  scrollEl.querySelectorAll('[data-starnode]').forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.starnode;
      if (selectedStarNodeKey === k) {
        if (!allocateStar(k, false)) {
          playClick();
          renderActivePanel();
        }
      } else {
        playClick();
        selectedStarNodeKey = k;
        renderActivePanel();
      }
    };
  });

  scrollEl.querySelectorAll('[data-starselect]').forEach((row) => {
    row.onclick = (e) => {
      if (e.target.closest('button')) return;
      playClick();
      selectedStarNodeKey = row.dataset.starselect;
      renderActivePanel();
    };
  });
  scrollEl.querySelectorAll('[data-starplus]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      selectedStarNodeKey = btn.dataset.starplus;
      allocateStar(btn.dataset.starplus, false);
    };
  });
  scrollEl.querySelectorAll('[data-starminus]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      selectedStarNodeKey = btn.dataset.starminus;
      refundStar(btn.dataset.starminus);
    };
  });

  /* 底部固定選中星點詳情＋一鍵升級／點滿／退回 */
  const curLv = S.talents[selNode.key] || 0;
  const reqMet = isReqMet(selNode);
  const canAlloc = curLv < selNode.max && freePts > 0 && reqMet;
  const canMax = canAlloc && selNode.max - curLv > 1 && freePts > 1;
  const canRef = canRefundNode(selNode);

  footEl.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:7px;">
      <div>
        <div style="font-weight:800;font-size:13.5px;display:flex;align-items:center;justify-content:space-between;">
          <span>${selNode.name} <span class="legBadge">等級 ${curLv}/${selNode.max}</span></span>
          <span style="font-size:11px;color:var(--gold);font-weight:700;">剩餘 ${freePts} 星點</span>
        </div>
        <div style="font-size:11.5px;color:var(--ink-soft);margin-top:2px;">${selNode.desc}</div>
        ${!reqMet ? `<div style="font-size:11px;color:var(--red);font-weight:700;margin-top:2px;">🔒 需先點亮前置：${reqNamesText(selNode)}</div>` : ''}
      </div>
      <div style="display:flex;gap:6px;">
        <button id="btnAllocStar" class="btn primary" style="flex:1;" type="button" ${canAlloc ? '' : 'disabled'}>
          ${curLv >= selNode.max ? '★ 已達滿級' : '✨ 升級 (+1)'}
        </button>
        ${canMax ? `<button id="btnAllocMax" class="btn gold" type="button">⚡ 點滿</button>` : ''}
        ${canRef ? `<button id="btnRefundStar" class="btn" type="button">↩️ 退1點</button>` : ''}
      </div>
    </div>
  `;

  $('btnAllocStar').onclick = () => allocateStar(selNode.key, false);
  const maxBtn = $('btnAllocMax');
  if (maxBtn) maxBtn.onclick = () => allocateStar(selNode.key, true);
  const refBtn = $('btnRefundStar');
  if (refBtn) refBtn.onclick = () => refundStar(selNode.key);
}

/* 4. 洗裝工坊與 12 塊傳奇碎片保底自選兌換面板 */
function renderWorkshopPanel(tabsEl, fixedEl, scrollEl) {
  $('sheetTitle').textContent = '🔨 洗裝工坊與傳奇碎片保底';
  tabsEl.classList.remove('hidden');
  tabsEl.innerHTML = `
    <button class="sTab${workshopTab === 'craft' ? ' on' : ''}" data-wtab="craft" type="button">通貨洗詞綴</button>
    <button class="sTab${workshopTab === 'exchange' ? ' on' : ''}" data-wtab="exchange" type="button">🔶 碎片換自選傳奇 (12塊)</button>
  `;
  tabsEl.querySelectorAll('[data-wtab]').forEach((b) => {
    b.onclick = () => {
      playClick();
      workshopTab = b.dataset.wtab;
      renderActivePanel();
    };
  });

  /* 找所有可打造裝備（身上＋背包白／黃裝） */
  const allCraftables = [
    ...Object.entries(S.equipped).map(([slot, it]) => ({ it, loc: `已裝備·${slot}` })),
    ...S.bag.filter((i) => i.rarity === 0 || i.rarity === 2).map((it) => ({ it, loc: '背包' })),
  ];
  const selEntry = allCraftables.find((x) => x.it.id === selectedCraftItemId) || allCraftables[0] || null;
  if (selEntry) selectedCraftItemId = selEntry.it.id;

  fixedEl.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:5px;text-align:center;margin-bottom:8px;">
      <div class="card" style="margin:0;padding:6px;">
        <div style="font-size:11px;color:var(--ink-soft)">變異結晶</div>
        <b style="font-size:16px;color:var(--rar1)">${fmt(S.transmute)}</b>
      </div>
      <div class="card" style="margin:0;padding:6px;display:flex;align-items:center;justify-content:center;gap:4px;">
        <img src="assets/items/unique-chaos-orb.png" alt="" style="width:26px;height:26px;object-fit:contain;" />
        <div>
          <div style="font-size:10.5px;color:var(--ink-soft)">混亂寶珠</div>
          <b style="font-size:16px;color:var(--rar2)">${fmt(S.chaos)}</b>
        </div>
      </div>
      <div class="card" style="margin:0;padding:6px;">
        <div style="font-size:11px;color:var(--ink-soft)">傳奇碎片</div>
        <b style="font-size:16px;color:var(--rar3)">${fmt(S.legShard)}</b>
      </div>
      <div class="card" style="margin:0;padding:6px;">
        <div style="font-size:11px;color:var(--ink-soft)">熔煉精華</div>
        <b style="font-size:16px;">${fmt(S.essence)}</b>
      </div>
    </div>

    ${workshopTab === 'craft' && selEntry ? `
      <div class="card" style="margin:0;">
        <div style="font-weight:900;" class="${RARITY_INFO[selEntry.it.rarity].cls}">
          釘選打造：${selEntry.it.name} <small style="color:var(--ink-soft)">(${selEntry.loc})</small>
        </div>
        <div style="margin:4px 0;">
          ${(selEntry.it.affixes || []).map((a) => `<div class="affixLine"><span class="kindTag">${a.kind === 'prefix' ? '前' : '後'}</span>${formatAffixText(a)}</div>`).join('') || '<div class="affixLine">白裝無詞綴（點擊下方變異結晶升級藍裝）</div>'}
        </div>
        <div class="rowBtns">
          <button id="btnDoTransmute" class="btn blue" type="button" ${selEntry.it.rarity === 0 && S.transmute > 0 ? '' : 'disabled'}>
            🔹 變異結晶（白→藍）
          </button>
          <button id="btnDoChaos" class="btn gold" type="button" ${selEntry.it.rarity === 2 && S.chaos > 0 ? '' : 'disabled'}>
            🔮 混亂寶珠（重骰黃裝詞綴）
          </button>
          <button id="btnEssToChaos" class="btn small" type="button" ${S.essence >= 5 ? '' : 'disabled'}>
            5精華換1寶珠
          </button>
        </div>
      </div>
    ` : `
      <div style="font-size:12.5px;">
        🔶 <b>保底自選機制</b>：每擊殺裂隙 Boss 必跌 3 塊傳奇碎片、熔煉重複傳奇 +4 塊；集滿 <b>12 塊</b> 即可喺下面自選兌換任何一件核心傳奇（支援重複兌換兩把《暴君之劍》玩雙持！）。
      </div>
    `}
  `;

  if (workshopTab === 'craft' && selEntry) {
    $('btnDoTransmute').onclick = () => {
      if (applyTransmute(selEntry.it)) {
        playClick();
        recompileBuild();
        renderActivePanel();
        syncHud();
      }
    };
    $('btnDoChaos').onclick = () => {
      if (applyChaos(selEntry.it)) {
        playClick();
        recompileBuild();
        renderActivePanel();
        syncHud();
      }
    };
    $('btnEssToChaos').onclick = () => {
      if (S.essence >= 5) {
        S.essence -= 5;
        S.chaos += 1;
        saveGame();
        renderActivePanel();
      }
    };

    renderScrollPreserved(scrollEl, () => `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
        <button id="btnToggleAutoSmelt" class="btn small ${S.autoSmeltWhiteBlue ? 'teal' : ''}" type="button">
          自動熔煉拾取白／藍裝：${S.autoSmeltWhiteBlue ? '開' : '閂'}
        </button>
        <button id="btnSwitchStarter" class="btn small" type="button">
          ⚙️ 重置為${S.sandboxStarter ? '【正式開荒開局】' : '【流派試玩全傳奇開局】'}
        </button>
      </div>
      <div style="font-size:12.5px;font-weight:900;margin-bottom:6px;">點選要洗詞綴嘅裝備（唔會改動插槽連線同已插技能石）：</div>
      ${allCraftables.map(({ it, loc }) => `
        <div class="card${it.id === selectedCraftItemId ? ' sel' : ''}" data-pickcraft="${it.id}" style="cursor:pointer;">
          <div style="font-weight:900;" class="${RARITY_INFO[it.rarity].cls}">${it.name} <small style="color:var(--ink-soft)">(${loc} · ${RARITY_INFO[it.rarity].name})</small></div>
          <div style="font-size:12px;color:var(--ink-soft);">${(it.affixes || []).map((a) => formatAffixText(a)).join(' · ') || '白裝底材'}</div>
        </div>
      `).join('')}
    `);

    $('btnToggleAutoSmelt').onclick = () => {
      S.autoSmeltWhiteBlue = !S.autoSmeltWhiteBlue;
      saveGame();
      renderActivePanel();
    };
    $('btnSwitchStarter').onclick = () => {
      resetStarterState(!S.sandboxStarter);
      recompileBuild();
      startRiftMap(1, false);
      renderMapHeaderAndTierBar();
      renderActivePanel();
      syncHud();
      showDropToast(S.sandboxStarter ? '已切換至：全 28 傳奇試玩開局！' : '已切換至：正式打寶開荒開局！', true);
    };
    scrollEl.querySelectorAll('[data-pickcraft]').forEach((c) => {
      c.onclick = () => {
        selectedCraftItemId = Number(c.dataset.pickcraft);
        renderActivePanel();
      };
    });
  } else {
    /* 12 塊傳奇碎片保底自選全部 28 件傳奇！ */
    renderScrollPreserved(scrollEl, () => LEGENDARIES.filter((l) => l.p5).map((leg) => `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div style="display:flex;gap:8px;align-items:center;">
            ${leg.icon ? `<img class="itemIcon" src="${leg.icon}" alt="" />` : ''}
            <div>
              <div style="font-weight:900;font-size:15px;" class="rar3">${leg.name} <span class="legBadge">${leg.slot}</span></div>
              <div style="font-size:11.5px;color:var(--ink-soft);">${leg.group} · 主產地 T${leg.mapPool}</div>
            </div>
          </div>
          <button class="btn primary small" data-redeemleg="${leg.key}" type="button" ${S.legShard >= 12 ? '' : 'disabled'}>
            12 碎片兌換
          </button>
        </div>
        <div style="font-size:12px;color:var(--rar3);font-weight:800;margin-top:5px;">★ ${leg.mech}</div>
      </div>
    `).join(''));

    scrollEl.querySelectorAll('[data-redeemleg]').forEach((btn) => {
      btn.onclick = () => {
        if (S.legShard < 12) return;
        S.legShard -= 12;
        const newItem = makeLegendary(btn.dataset.redeemleg);
        S.bag.unshift(newItem);
        S.newLootCount++;
        playLegendaryDrop();
        saveGame();
        showDropToast(`🔶 成功兌換傳奇《${newItem.name}》（已入背包）！`, true);
        renderActivePanel();
        syncHud();
      };
    });
  }
}

/* 5. 24 格寵物出戰遠征＋好友摸頭與結契拍檔面板 */
function renderSocialPanel(tabsEl, fixedEl, scrollEl) {
  $('sheetTitle').textContent = '🐾 24格靈寵與好友結契';
  tabsEl.classList.remove('hidden');
  tabsEl.innerHTML = `
    <button class="sTab${socialTab === 'pet' ? ' on' : ''}" data-stab="pet" type="button">🦊 24格靈寵與遠征</button>
    <button class="sTab${socialTab === 'friend' ? ' on' : ''}" data-stab="friend" type="button">💞 好友摸頭與結契</button>
  `;
  tabsEl.querySelectorAll('[data-stab]').forEach((b) => {
    b.onclick = () => { playClick(); socialTab = b.dataset.stab; renderActivePanel(); };
  });

  fixedEl.innerHTML = `
    <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:13px;font-weight:900;">
      <span>💌 友情幣：<b style="color:var(--pink)">${fmt(S.friendCoin)}</b></span>
      <span>🏅 榮譽值：<b style="color:var(--gold)">${fmt(S.honor)}</b></span>
      <span>💞 結契拍檔：<b>${S.bondId ? FRIEND_MAP[S.bondId]?.name : '未結契'}</b>（合擊充能 ${Math.floor(S.bondCharge)}%）</span>
    </div>
  `;

  if (socialTab === 'pet') {
    renderScrollPreserved(scrollEl, () => PETS.map((p) => {
      const st = S.pets[p.id] || { owned: false, active: false, expEnd: 0 };
      const previewUrl = p.isPetFolder ? `assets/pets/${p.spr}24-idle1.png` : `assets/monsters/${p.spr}${p.spr.includes('wolf') ? '-idle.png' : '24-idle1.webp'}`;
      const onExp = st.expEnd && st.expEnd > Date.now();
      const expReady = st.expEnd && st.expEnd <= Date.now();

      return `
        <div class="card${st.active ? ' sel' : ''}" style="display:flex;gap:10px;align-items:center;">
          <div class="heroSpriteBox" style="width:60px;height:66px;"><img src="${previewUrl}" alt="${p.name}" style="width:54px;height:54px;" /></div>
          <div style="flex:1;">
            <div style="font-weight:900;font-size:15px;">${p.name} ${st.active ? '<span class="legBadge">出戰跟隨中</span>' : ''}</div>
            <div style="font-size:12px;color:var(--teal);font-weight:800;">${p.passive}</div>
            <div style="font-size:11.5px;color:var(--ink-soft);margin-top:2px;">${p.desc}</div>
            <div class="rowBtns">
              ${!st.owned
                ? `<button class="btn pink small" data-buypet="${p.id}" type="button" ${S.friendCoin >= p.cost ? '' : 'disabled'}>💌 ${p.cost} 友情幣領養</button>`
                : `
                  <button class="btn primary small" data-actpet="${p.id}" type="button" ${st.active ? 'disabled' : ''}>${st.active ? '跟隨中' : '設為出戰'}</button>
                  ${expReady
                    ? `<button class="btn gold small" data-claimpet="${p.id}" type="button">🎁 領取遠征戰利品</button>`
                    : `<button class="btn small" data-exppet="${p.id}" type="button" ${onExp ? 'disabled' : ''}>${onExp ? '遠征尋寶中…' : '🗺️ 派遣遠征 (30秒試玩)'}</button>`}
                `}
            </div>
          </div>
        </div>
      `;
    }).join(''));

    scrollEl.querySelectorAll('[data-buypet]').forEach((b) => {
      b.onclick = () => {
        const p = PETS.find((x) => x.id === b.dataset.buypet);
        if (!p || S.friendCoin < p.cost) return;
        S.friendCoin -= p.cost;
        S.pets[p.id] = { owned: true, active: false, expEnd: 0 };
        saveGame();
        renderActivePanel();
      };
    });
    scrollEl.querySelectorAll('[data-actpet]').forEach((b) => {
      b.onclick = () => {
        Object.values(S.pets).forEach((v) => { v.active = false; });
        S.pets[b.dataset.actpet].active = true;
        saveGame();
        recompileBuild();
        renderActivePanel();
      };
    });
    scrollEl.querySelectorAll('[data-exppet]').forEach((b) => {
      b.onclick = () => {
        S.pets[b.dataset.exppet].expEnd = Date.now() + 30000;
        saveGame();
        renderActivePanel();
        setTimeout(() => { if (activePanel === 'social') renderActivePanel(); }, 30500);
      };
    });
    scrollEl.querySelectorAll('[data-claimpet]').forEach((b) => {
      b.onclick = () => {
        S.pets[b.dataset.claimpet].expEnd = 0;
        S.legShard += 2;
        S.chaos += 2;
        S.gold += 350;
        saveGame();
        showDropToast('🎁 靈寵遠征歸來：傳奇碎片+2、混亂寶珠+2、金幣+350！', true);
        renderActivePanel();
        syncHud();
      };
    });
  } else {
    const today = new Date().toISOString().slice(0, 10);
    renderScrollPreserved(scrollEl, () => FRIENDS.map((f) => {
      const fst = S.friends[f.id] || { aff: 1, pattedDay: '', giftedDay: '' };
      const isBond = S.bondId === f.id;
      return `
        <div class="card${isBond ? ' sel' : ''}" style="display:flex;gap:10px;align-items:center;">
          <div class="heroSpriteBox" style="width:58px;height:66px;"><img src="${hero24Url(f.spr, 'idle', 1)}" alt="${f.name}" style="width:54px;height:62px;" /></div>
          <div style="flex:1;">
            <div style="font-weight:900;font-size:15px;">
              ${f.name} <small style="color:var(--ink-soft)">${f.job} · ${f.role}</small>
              <span class="legBadge">好感 Lv.${fst.aff}</span>
            </div>
            <div style="font-size:12px;color:var(--ink-soft);margin-top:2px;">「${f.line}」</div>
            <div class="rowBtns">
              <button class="btn teal small" data-pat="${f.id}" type="button" ${fst.pattedDay === today ? 'disabled' : ''}>
                ${fst.pattedDay === today ? '今日已摸頭' : '👋 摸頭 (+10榮譽/+4友情幣)'}
              </button>
              <button class="btn pink small" data-bond="${f.id}" type="button" ${isBond ? 'disabled' : ''}>
                ${isBond ? '💞 已結契拍檔' : '💞 結為專屬拍檔'}
              </button>
            </div>
          </div>
        </div>
      `;
    }).join(''));

    scrollEl.querySelectorAll('[data-pat]').forEach((b) => {
      b.onclick = () => {
        const fid = b.dataset.pat;
        S.friends[fid].pattedDay = today;
        S.friends[fid].aff++;
        S.honor += 10;
        S.friendCoin += 4;
        S.bondCharge = Math.min(100, S.bondCharge + 20);
        saveGame();
        pushChatMessage('friend', fid, '嘿嘿多謝摸頭～回贈友情幣俾你，得閒一齊打共鳴遺跡！');
        renderActivePanel();
        syncHud();
      };
    });
    scrollEl.querySelectorAll('[data-bond]').forEach((b) => {
      b.onclick = () => {
        S.bondId = b.dataset.bond;
        S.bondCharge = 100;
        saveGame();
        pushChatMessage('friend', S.bondId, '結契成功！💞 我已經幫你儲滿咗第一次合擊大招，返去戰鬥畫面右下角試下撳【結契合擊】啦！');
        renderActivePanel();
        syncHud();
      };
    });
  }
}

/* 6. 全新戰術組隊副本大廳（3 階難度 × 3 大多階段機制副本） */
function renderDungeonMenuPanel(fixedEl, scrollEl) {
  $('sheetTitle').textContent = '🏰 戰術組隊副本大廳';
  const curDiff = DG_DIFFICULTIES[selectedDgDiff] || DG_DIFFICULTIES.normal;

  fixedEl.innerHTML = `
    <div style="font-size:11.8px;line-height:1.45;color:#e6dfd2;margin-bottom:7px;">
      💡 <b>3 房連通迷宮探索</b>：前廳陷阱破閘 → 守門室開秘寶箱＋二選一聖壇 → 首領聖殿（含機制倒數預告＋一鍵指揮 <b>🎯集火／🛡️穩血／💨散開</b>）。
    </div>
    <div class="dgDiffBar">
      ${Object.values(DG_DIFFICULTIES).map((d) => `
        <button class="dgDiffBtn${d.key === selectedDgDiff ? ' on' : ''}" data-dgdiff="${d.key}" type="button">
          <b style="color:${d.key === selectedDgDiff ? '#181002' : d.color}">${d.name}</b>
          <small>獎勵 ×${d.rewardMul.toFixed(1)}</small>
        </button>
      `).join('')}
    </div>
  `;

  fixedEl.querySelectorAll('[data-dgdiff]').forEach((b) => {
    b.onclick = () => {
      playClick();
      selectedDgDiff = b.dataset.dgdiff;
      renderActivePanel();
    };
  });

  scrollEl.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <div style="font-weight:900;font-size:15px;">🏰 深淵王座 · 暗影君主（3 階段團本）</div>
        <span class="legBadge" style="color:${curDiff.color};">${curDiff.name}</span>
      </div>
      <div class="mapTags" style="margin:5px 0;">
        <span class="mtag">實體4石柱掩體</span>
        <span class="mtag">P2 雙水晶破無敵</span>
        <span class="mtag">金色分擔隕石</span>
        <span class="mtag">P3 躲柱後避全屏</span>
      </div>
      <p style="font-size:12px;color:var(--ink-soft);margin:4px 0 8px;">
        完整 3 階段首領機制！65% 血召喚兩側虛空水晶開無敵盾需轉火；30% 血發動全場「滅世深淵衝擊波」，必須親身走入石柱身後嘅綠色安全陰影區！打斷讀條賺 +35% 易傷。
      </p>
      <div class="rowBtns">
        <button id="btnStartTrinityManual" class="btn primary" style="flex:1;" type="button">🕹️ 手動挑戰（${curDiff.name}）</button>
        <button id="btnStartTrinityAuto" class="btn teal" type="button" ${S.dgCleared ? '' : 'disabled'}>
          ${S.dgCleared ? '🤖 自動輔助' : '🔒 首通解鎖自動'}
        </button>
      </div>
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <div style="font-weight:900;font-size:15px;">🏛️ 共鳴遺跡 · 實地踩符文＋沙漠巨像</div>
        <span class="legBadge">通關 ${S.ruinsCleared || 0} 次</span>
      </div>
      <div class="mapTags" style="margin:5px 0;">
        <span class="mtag">親身踩6座符文台</span>
        <span class="mtag">隊友氣泡報線索</span>
        <span class="mtag">旋轉太陽死光</span>
        <span class="mtag">必跌《同心戒指》</span>
      </div>
      <p style="font-size:12px;color:var(--ink-soft);margin:4px 0 8px;">
        睇清三位隊友喺石柱旁頭頂氣泡報出嘅次序，親自走位（或點擊地面）依序踩亮發光符文台解封巨像！開戰後要圍住巨像跑位躲 360° 旋轉太陽死光並翻滾掙脫流沙漩渦。
      </p>
      <div class="rowBtns">
        <button id="btnStartRuins" class="btn gold" style="flex:1;" type="button">🧩 進入遺跡探索（${curDiff.name}）</button>
      </div>
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <div style="font-weight:900;font-size:15px;">⚡ 風暴尖塔 · 三連波次浮空試煉</div>
        <span class="legBadge" style="background:rgba(116,192,252,0.2);color:#74c0fc;border-color:rgba(116,192,252,0.45);">全新 · 通關 ${S.spireCleared || 0} 次</span>
      </div>
      <div class="mapTags" style="margin:5px 0;">
        <span class="mtag">浮空懸崖圓盤</span>
        <span class="mtag">3連關波次試煉</span>
        <span class="mtag">終極·風暴古龍</span>
        <span class="mtag">高爆碎片＋傳奇</span>
      </div>
      <p style="font-size:12px;color:var(--ink-soft);margin:4px 0 8px;">
        喺 T6 天穹浮空圓盤連闖 3 關：「雷霆先鋒 → 寒霜雙子守衛 → 天穹風暴古龍」！面對直線雷霆吐息、落雷矩陣同風暴護盾，S 評價必奪額外高階寶箱。
      </p>
      <div class="rowBtns">
        <button id="btnStartSpireManual" class="btn blue" style="flex:1;" type="button">⚡ 手動闖塔（${curDiff.name}）</button>
        <button id="btnStartSpireAuto" class="btn teal" type="button">🤖 智能輔助</button>
      </div>
    </div>
  `;

  $('btnStartTrinityManual').onclick = () => { closePanel(); startTrinityDungeon(false, selectedDgDiff); };
  $('btnStartTrinityAuto').onclick = () => { if (S.dgCleared) { closePanel(); startTrinityDungeon(true, selectedDgDiff); } };
  $('btnStartRuins').onclick = () => { closePanel(); startResonanceRuins(selectedDgDiff); };
  $('btnStartSpireManual').onclick = () => { closePanel(); startStormSpire(false, selectedDgDiff); };
  $('btnStartSpireAuto').onclick = () => { closePanel(); startStormSpire(true, selectedDgDiff); };
}

/* ---------- 離線收益／手動過門結算彈窗 ---------- */
export function showManualBossClearModal(tier, loop) {
  const modal = $('stageModal');
  const card = $('stageModalCard');
  modal.classList.remove('hidden');
  card.innerHTML = `
    <h3 style="margin:0 0 8px;">🏆 擊破 ${MAPS[tier].boss.name}！</h3>
    <p style="font-size:13.5px;">你手動完成咗 <b>${MAPS[tier].name}</b>（第 ${loop} 輪），生命已回復 30%！</p>
    <div class="rowBtns">
      <button id="btnNextLoop" class="btn primary full" type="button">🌀 進入下一輪繼續刷寶</button>
      ${tier < 6 ? `<button id="btnNextTier" class="btn teal full" type="button">⬆️ 挑戰更高層 T${tier + 1}（${MAPS[tier + 1].name}）</button>` : ''}
    </div>
  `;
  $('btnNextLoop').onclick = () => {
    modal.classList.add('hidden');
    S.mapLoop++;
    heroEnt.hp = Math.min(heroEnt.maxHp, heroEnt.hp + Math.round(heroEnt.maxHp * 0.3));
    startRiftMap(S.mapTier, true);
  };
  const nt = $('btnNextTier');
  if (nt) {
    nt.onclick = () => {
      modal.classList.add('hidden');
      startRiftMap(tier + 1, false);
      renderMapHeaderAndTierBar();
    };
  }
}

export function showOfflineRewardModal(seconds) {
  if (seconds < 35) return;
  const mins = Math.max(1, Math.round(seconds / 60));
  const mDef = MAPS[S.mapTier];
  const goldGain = Math.round(seconds * 2.4 * mDef.goldMul);
  const xpGain = Math.round(seconds * 1.6 * mDef.xpMul);
  const shards = Math.floor(seconds / 180);

  S.gold += goldGain;
  S.xp += xpGain;
  while (S.xp >= xpNeeded(S.lv)) {
    S.xp -= xpNeeded(S.lv);
    S.lv++;
  }
  S.legShard += shards;
  S.bondCharge = Math.min(100, S.bondCharge + Math.floor(seconds / 12));
  saveGame();
  recompileBuild();

  const modal = $('stageModal');
  const card = $('stageModalCard');
  modal.classList.remove('hidden');
  card.innerHTML = `
    <h3 style="margin:0 0 8px;">🌙 離線掛機收益結算</h3>
    <p style="font-size:13px;color:var(--ink-soft);">你離開咗約 ${mins} 分鐘，角色同結契拍檔喺 <b>${mDef.name}</b> 繼續刷圖：</p>
    <div class="card">
      <div>🪙 金幣 <b>+${fmt(goldGain)}</b></div>
      <div>✨ 經驗 <b>+${fmt(xpGain)}</b>（目前 Lv.${S.lv}）</div>
      ${shards > 0 ? `<div class="rar3">🔶 傳奇碎片 <b>+${shards}</b></div>` : ''}
      <div>💞 結契大招充能至 <b>${Math.floor(S.bondCharge)}%</b></div>
    </div>
    <button id="btnCloseOffline" class="btn primary full" type="button">收下戰利品</button>
  `;
  $('btnCloseOffline').onclick = () => modal.classList.add('hidden');
}

/* ---------- 初始化所有互動事件 ---------- */
export function initUI(onResizeCanvas) {
  /* 頂部英雄頭像捷徑＋音效掣 */
  $('heroQuickBtn').onclick = () => openPanel('hero');
  $('sfxToggleBtn').onclick = () => {
    const on = toggleSfx();
    $('sfxToggleBtn').textContent = on ? '🔊' : '🔇';
  };

  /* 第 6 階段光柱過濾快速切換 */
  const filterLabels = ['光柱：全部', '光柱：隱白', '光柱：精選'];
  $('lootFilterBtn').textContent = filterLabels[S.lootFilter] || filterLabels[0];
  $('lootFilterBtn').onclick = () => {
    playClick();
    S.lootFilter = (S.lootFilter + 1) % 3;
    $('lootFilterBtn').textContent = filterLabels[S.lootFilter];
    saveGame();
  };

  /* 全自動 → 半自動 → 全手動 三態切換 */
  $('modeBtn').onclick = () => {
    playClick();
    const order = ['auto', 'semi', 'manual'];
    S.controlMode = order[(order.indexOf(S.controlMode) + 1) % 3];
    saveGame();
    syncControlModeUI();
  };

  $('autoCastBtn').onclick = () => {
    playClick();
    S.autoCast = !S.autoCast;
    saveGame();
    syncControlModeUI();
  };

  $('bondUltBtn').onclick = () => {
    playClick();
    triggerBondUltimate();
    syncHud();
  };

  /* 六鍵主選單＋關閉 Sheet */
  document.querySelectorAll('#menuBar [data-panel]').forEach((btn) => {
    btn.onclick = () => openPanel(btn.dataset.panel);
  });
  $('sheetClose').onclick = () => closePanel();

  /* 聊天室三段高度循環：緊湊預設(q) → 放大(f) → 全收起(h) → 浮動掣展開(q) */
  const nextChatMap = { q: 'f', f: 'h', h: 'q' };
  const chatBtnLabels = { q: '⤢ 放大', f: '✕ 收起', h: '⤢ 展開' };
  let chatStage = 'q';
  const applyChat = () => {
    $('app').dataset.chat = chatStage;
    $('chatSizeBtn').textContent = chatBtnLabels[chatStage];
    requestAnimationFrame(() => onResizeCanvas());
  };
  $('chatSizeBtn').onclick = () => {
    playClick();
    chatStage = nextChatMap[chatStage] || 'q';
    applyChat();
  };
  $('chatRestoreBtn').onclick = () => {
    playClick();
    chatStage = 'q';
    applyChat();
  };
  applyChat();

  /* 聊天頻道切換與發言 */
  document.querySelectorAll('#chatTabs [data-ch]').forEach((tab) => {
    tab.onclick = () => {
      playClick();
      chatChannel = tab.dataset.ch;
      document.querySelectorAll('#chatTabs .ctab').forEach((t) => t.classList.toggle('on', t === tab));
      renderChatMessages();
    };
  });

  $('shareBuildBtn').onclick = () => {
    playClick();
    const code = exportBuildCode();
    const hDef = HEROES[S.hero] || HEROES[0];
    pushChatMessage(chatChannel, 'me', `分享我嘅【${hDef.name}】流派配置俾大家試玩：${code}`);
    setTimeout(() => {
      pushChatMessage(chatChannel, 'kui', '正喎！我撳一下個流派碼就睇到你套技能連線喇～');
    }, 900);
  };

  $('chatForm').onsubmit = (e) => {
    e.preventDefault();
    const inp = $('chatInput');
    const txt = inp.value.trim();
    if (!txt) return;
    inp.value = '';
    pushChatMessage(chatChannel, 'me', txt);

    /* AI 居民智能廣東話回應 */
    setTimeout(() => {
      if (txt.includes('暴君') || txt.includes('雙持')) {
        pushChatMessage(chatChannel, 'cha', '雙持兩把暴君之劍記得每把都插《寒冰彈》＋《冰霜新星》，兩把獨立 0.25s ICD 一齊爆超爽！');
      } else if (txt.includes('遺跡') || txt.includes('解謎')) {
        pushChatMessage(chatChannel, 'tang', '去「組隊副本」開共鳴遺跡啦，我哋三個入到去會即刻報符文位置俾你！');
      } else {
        const responder = pick(FRIENDS);
        const replies = [
          '哈哈我都係邊掛機刷傳奇碎片邊傾偈～',
          '試下新英雄夜璃配《灰燼之心》，火轉虛空紫黑爆破好過癮！',
          '刷夠 12 塊傳奇碎片記得去工坊換自選核心傳奇呀！',
          '有空入鐵三角副本打暗影君主，手動首通送《分擔胸甲》！',
        ];
        pushChatMessage(chatChannel, responder.id, pick(replies));
      }
    }, 850);
  };

  /* 開場歡迎訊息與 AI 居民定期吹水 */
  pushChatMessage('world', 'sys', '🌅 歡迎嚟到《掛住去冒險 · 重生版》！T1–T6 精雕裂隙場景、6 大英雄與三環星盤已全面開放。');
  setTimeout(() => pushChatMessage('world', 'cha', '背包已經放齊 28 件傳奇（暴君之劍有兩把試雙持！），快啲開「流派」砌套神裝試刀啦！'), 700);
  setTimeout(() => pushChatMessage('friend', 'bao', '我哋喺「寵契」結咗契，右下角合擊大招儲滿 100% 隨時放得～'), 2100);

  setInterval(() => {
    const [ch, fid, line] = pick(AMBIENT_CHAT_LINES);
    pushChatMessage(ch, fid, line);
    $('onlineCount').textContent = `${132 + irnd(0, 19)} 在線`;
  }, 15000);

  renderMapHeaderAndTierBar();
  syncControlModeUI();
  $('sfxToggleBtn').textContent = isSfxOn() ? '🔊' : '🔇';
}

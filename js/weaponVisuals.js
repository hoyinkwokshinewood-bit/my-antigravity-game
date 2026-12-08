/* 統一「人武一體」動作骨架與神兵渲染引擎（v2）：
   - 徹底解決「人有人郁、劍有劍飛」問題：由 computeHeroRig() 每幀統一計算英雄身體與主副手武器嘅同步姿態！
   - 武器專屬合理動作：
     • 劍／大劍／雙持：蓄力後仰舉劍 → 突進前傾 160° 劈斬＋外緣薄劍氣光弧（雙持左右交錯連斬）
     • 長弓／千羽長弓：側身拉弓瞄準目標方向＋動態拉弦＋發光能量搭箭 → 鬆弦反震射出（絕不當棍揮！）
     • 法杖／碎星法杖：身體微浮舉杖指向目標＋杖頂展開施法光印 → 前推釋放法術波紋（絕不似揮劍！）
   - 技能動作聯動：
     • 旋風轉（無盡迴旋）：人物與手上武器共用同一個 spinAngle 與角速度！人物做 360° 橫向翻轉旋轉，
       武器鎖定於手腕外側同步旋轉，並隨前後角度自動切換「背後層（back）」與「胸前層（front）」！
     • 戰吼／重擊／聖盾：聯動起跳震地、舉盾護身與祈禱光勢！ */

import { getImage } from './assets.js';

export function inferWeaponKind(item) {
  if (!item) return null;
  if (item.leg === 'leg_tyrant') return 'leg_tyrant';
  if (item.leg === 'leg_starstaff') return 'leg_starstaff';
  if (item.leg === 'leg_thousandbow') return 'leg_thousandbow';
  if (item.leg === 'leg_thornshield') return 'leg_thornshield';
  if (item.leg === 'leg_returnquiver') return 'leg_returnquiver';
  if (item.leg === 'leg_moltentome') return 'leg_moltentome';
  if (item.leg === 'leg_arcaneprism') return 'leg_arcaneprism';
  if (item.wpnKind) return item.wpnKind;
  const n = item.name || '';
  if (n.includes('盾') || n.includes('壁壘')) return 'shield';
  if (n.includes('箭袋')) return 'quiver';
  if (n.includes('法典')) return 'tome';
  if (n.includes('稜鏡')) return 'prism';
  if (n.includes('杖')) return 'staff';
  if (n.includes('弓')) return 'bow';
  return 'sword';
}

export function getWeaponBadgeLabel(item) {
  if (!item) return '空手';
  const k = inferWeaponKind(item);
  const map = {
    leg_tyrant: '冰焰巨刃',
    leg_starstaff: '星辰神杖',
    leg_thousandbow: '千羽光弓',
    leg_thornshield: '鋼刺塔盾',
    leg_returnquiver: '疾風箭袋',
    leg_moltentome: '熔岩魔典',
    leg_arcaneprism: '奧術稜鏡',
    sword: item.name?.includes('木') ? '木劍' : item.name?.includes('大劍') ? '重劍' : '長劍',
    staff: '法杖',
    bow: '長弓',
    shield: '圓盾',
    quiver: '箭袋',
    tome: '法典',
    prism: '稜鏡',
  };
  return map[k] || '武器';
}

function rarityGlowColor(item) {
  if (!item) return null;
  if (item.leg === 'leg_tyrant') return 'rgba(110, 215, 255, 0.72)';
  if (item.leg === 'leg_starstaff') return 'rgba(110, 185, 255, 0.78)';
  if (item.leg === 'leg_thousandbow') return 'rgba(130, 240, 165, 0.72)';
  if (item.leg === 'leg_moltentome') return 'rgba(255, 118, 42, 0.75)';
  if (item.leg === 'leg_arcaneprism') return 'rgba(195, 130, 255, 0.78)';
  if (item.leg === 'leg_thornshield') return 'rgba(255, 198, 72, 0.65)';
  if (item.rarity === 3) return 'rgba(255, 148, 56, 0.72)';
  if (item.rarity === 2) return 'rgba(246, 201, 69, 0.56)';
  if (item.rarity === 1) return 'rgba(99, 179, 255, 0.45)';
  return null;
}

function isBowKind(k) {
  return k === 'bow' || k === 'leg_thousandbow';
}

function isStaffKind(k) {
  return k === 'staff' || k === 'leg_starstaff';
}

function isSwordKind(k) {
  return k === 'sword' || k === 'leg_tyrant';
}

function isShieldKind(k) {
  return k === 'shield' || k === 'leg_thornshield';
}

/* ============================================================================
   統一「人武一體」動作骨架計算器：
   回傳人物身體變換（偏移、前傾、浮空、旋風 360° 翻轉縮放）＋ 主／副手精準同步座標與層級！
   ============================================================================ */
export function computeHeroRig(opts) {
  const {
    face = 1,
    state = 'Idle',
    animT = 0,
    casting = null,
    isChanneling = false,
    channelKey = null,
    mainItem = null,
    offItem = null,
    aimAngle = null, // 世界空間指向目標角度（弧度）
    ironBarrierT = 0,
    warshoutT = 0,
  } = opts;

  const mk = inferWeaponKind(mainItem);
  const ok = inferWeaponKind(offItem);

  /* 計算目標局部仰角（喺人物面向 face 嘅坐標系內，限制喺舒適嘅 ±42° 內令動作自然） */
  let localAim = 0;
  if (typeof aimAngle === 'number' && Number.isFinite(aimAngle)) {
    const dx = Math.cos(aimAngle) * face;
    const dy = Math.sin(aimAngle);
    localAim = Math.max(-0.72, Math.min(0.72, Math.atan2(dy, Math.max(0.25, Math.abs(dx)))));
  }

  /* 判斷係咪「旋風轉」類同步旋轉技能 */
  const isSpinSkill = isChanneling && (channelKey === 'whirlwind' || !channelKey || isSwordKind(mk));
  const isSpellChannel = isChanneling && !isSpinSkill;

  let bodyOffsetX = 0;
  let bodyOffsetY = 0;
  let bodyTilt = 0;
  let bodyScaleX = face; // 正負代表朝向，旋風時隨 cos(spinAngle) 平滑翻轉！
  let bodyScaleY = 1;

  let mainPose = null;
  let offPose = null;
  let spinMode = false;
  let spinAngle = 0;
  let castSigil = null;
  let slashArc = null;

  const bob = state === 'Move' ? Math.sin(animT * 14) * 2.8 : Math.sin(animT * 3.6) * 1.8;
  const runLean = state === 'Move' ? 0.10 : 0;

  /* ---------------- 1. 旋風轉模式：人與武器 100% 同角同速同步旋轉！ ---------------- */
  if (isSpinSkill) {
    spinMode = true;
    const omega = 13.5; // 統一角速度（約每秒 2.15 圈，流暢又有力！）
    spinAngle = (animT * omega) % (Math.PI * 2);
    const cs = Math.cos(spinAngle);
    const sn = Math.sin(spinAngle);

    // 身體隨同一 spinAngle 做平滑 3D 感水平旋轉翻面＋微微騰空＋旋轉傾斜
    const flipSign = cs >= 0 ? 1 : -1;
    const squash = 0.28 + 0.72 * Math.abs(cs);
    bodyScaleX = flipSign * squash;
    bodyScaleY = 0.96 + 0.04 * Math.abs(sn);
    bodyOffsetY = -4 + Math.sin(spinAngle * 2) * 1.5;
    bodyTilt = sn * 0.14;

    // 主手武器鎖定於人物持握旋轉半徑，沿同一 spinAngle 切線水平掃斬，並按前後自動分層！
    if (mainItem) {
      const reach = isSwordKind(mk) ? 26 : 22;
      mainPose = {
        layer: sn >= 0 ? 'front' : 'back',
        worldLocal: true, // 直接相對於 (x, y) 唔受 bodyScaleX 壓扁！
        x: cs * reach,
        y: -26 + sn * 11 + bodyOffsetY,
        rot: Math.atan2(sn * 0.55, cs) + Math.PI * 0.5,
        scaleX: 1,
        scaleY: 0.92 + 0.12 * Math.max(0, sn),
        pull: 0,
        casting: true,
        prog: 0.75,
      };
    }
    // 副手（雙持劍或盾）喺正對面 spinAngle + π 同步對稱旋轉！
    if (offItem) {
      const cs2 = -cs;
      const sn2 = -sn;
      const reach2 = isShieldKind(ok) ? 20 : 25;
      offPose = {
        layer: sn2 >= 0 ? 'front' : 'back',
        worldLocal: true,
        x: cs2 * reach2,
        y: -26 + sn2 * 11 + bodyOffsetY,
        rot: isShieldKind(ok) ? sn2 * 0.25 : Math.atan2(sn2 * 0.55, cs2) + Math.PI * 0.5,
        scaleX: 1,
        scaleY: 0.92 + 0.12 * Math.max(0, sn2),
        pull: 0,
        casting: true,
        prog: 0.75,
      };
    }
    return {
      face, spinMode, spinAngle,
      bodyOffsetX, bodyOffsetY, bodyTilt, bodyScaleX, bodyScaleY,
      mainPose, offPose, castSigil, slashArc,
    };
  }

  /* ---------------- 2. 攻擊／施法／引導動作（按武器類型嚴格區分！） ---------------- */
  let phase = null;
  let prog = 0;
  const skillKey = casting?.inst?.skill?.key || channelKey || '';
  if (casting) {
    phase = casting.phase; // 'wind' | 'rec'
    prog = Math.min(1, Math.max(0, casting.t / Math.max(0.04, casting.dur || 0.15)));
  }

  /* 戰吼瞬間（首 0.45 秒）：微跳舉臂震懾 */
  if (warshoutT > 5.55) {
    bodyOffsetY -= 6;
    bodyTilt = -0.08;
  }

  /* A) 長弓動作：拉弓蓄力 → 瞄準目標 → 鬆弦反震射箭 */
  if (isBowKind(mk)) {
    let drawPull = 0;
    let recoilX = 0;
    if (phase === 'wind') {
      drawPull = prog; // 0 → 1 弦越拉越滿
      bodyTilt = -0.10 * prog;
      bodyOffsetX = -3.5 * prog;
    } else if (phase === 'rec') {
      const snap = Math.max(0, 1 - prog * 2.2);
      drawPull = snap * 0.15;
      recoilX = -4.5 * Math.sin(prog * Math.PI);
      bodyTilt = 0.06 * Math.sin(prog * Math.PI);
      bodyOffsetX = recoilX * 0.5;
    } else if (isSpellChannel) {
      drawPull = 0.5 + 0.45 * Math.sin(animT * 14);
      bodyTilt = -0.06;
    } else {
      bodyTilt = runLean;
    }

    mainPose = {
      layer: 'front',
      x: 20 + recoilX,
      y: -28 + bob * 0.7 + bodyOffsetY,
      rot: localAim + (phase === 'rec' ? -0.08 * (1 - prog) : 0),
      scaleX: 1,
      scaleY: 1,
      pull: drawPull,
      casting: !!phase || isSpellChannel,
      prog: phase === 'wind' ? prog * 0.5 : 0.5 + prog * 0.5,
      nockArrow: phase === 'wind' || (phase === 'rec' && prog < 0.25) || isSpellChannel,
    };
  }
  /* B) 法杖動作：舉杖凝法（微浮＋杖頂展開魔法印記）→ 前推釋放法術 */
  else if (isStaffKind(mk)) {
    let staffRot = 0.18 + runLean * 0.6;
    let staffX = 20;
    let staffY = -24 + bob;
    if (phase === 'wind') {
      // 舉杖蓄魔，身體微微騰空並後傾聚能
      bodyOffsetY = -4.5 * prog;
      bodyTilt = -0.11 * prog;
      staffRot = 0.15 - 0.55 * prog;
      staffX = 18 - 3 * prog;
      staffY = -28 - 5 * prog + bodyOffsetY;
      castSigil = { x: staffX + Math.sin(staffRot) * 34, y: staffY - Math.cos(staffRot) * 34, r: 9 + prog * 8, alpha: 0.45 + prog * 0.45 };
    } else if (phase === 'rec') {
      // 前推法杖釋放魔力波
      const thrust = Math.sin(Math.min(1, prog * 1.4) * Math.PI);
      bodyOffsetY = -4.5 * (1 - prog);
      bodyTilt = 0.14 * thrust;
      bodyOffsetX = 5 * thrust;
      staffRot = -0.40 + 1.05 * Math.min(1, prog * 1.35) + localAim * 0.45;
      staffX = 21 + 7 * thrust;
      staffY = -26 + bodyOffsetY;
      castSigil = { x: staffX + Math.sin(staffRot) * 34, y: staffY - Math.cos(staffRot) * 34, r: 16 + prog * 12, alpha: Math.max(0, (1 - prog) * 0.85) };
    } else if (isSpellChannel) {
      // 持續施法引導：人物浮空輕震＋高舉法杖
      bodyOffsetY = -5 + Math.sin(animT * 8) * 1.6;
      bodyTilt = 0.08;
      staffRot = 0.45 + Math.sin(animT * 10) * 0.08 + localAim * 0.35;
      staffX = 22;
      staffY = -30 + bodyOffsetY;
      castSigil = { x: staffX + Math.sin(staffRot) * 34, y: staffY - Math.cos(staffRot) * 34, r: 14 + Math.sin(animT * 12) * 3, alpha: 0.78 };
    } else {
      bodyTilt = runLean;
    }

    mainPose = {
      layer: 'front',
      x: staffX,
      y: staffY,
      rot: staffRot,
      scaleX: 1,
      scaleY: 1,
      pull: 0,
      casting: !!phase || isSpellChannel,
      prog,
    };
  }
  /* C) 劍／大劍／近戰動作：三段真揮劍（後仰舉劍 → 突進前傾劈斬＋俐落外弧） */
  else if (mainItem) {
    let swordRot = 0.36 + runLean * 0.9;
    let sx = 20;
    let sy = -23 + bob;
    const isSlam = skillKey.includes('smash') || skillKey.includes('slam') || skillKey.includes('nova');

    if (phase === 'wind') {
      // 後仰舉劍蓄力
      bodyOffsetX = -4.5 * prog;
      bodyOffsetY = isSlam ? -7 * prog : -1.5 * prog;
      bodyTilt = -0.15 * prog;
      swordRot = 0.35 - 1.48 * prog; // 高舉過肩
      sx = 18 - 6 * prog;
      sy = -25 - 6 * prog + bodyOffsetY;
    } else if (phase === 'rec') {
      // 向前突進劈斬！
      const easeOut = 1 - Math.pow(1 - Math.min(1, prog * 1.3), 3);
      bodyOffsetX = -4.5 + 13.5 * easeOut;
      bodyOffsetY = isSlam ? -7 * (1 - easeOut) : 0;
      bodyTilt = -0.15 + 0.35 * easeOut;
      swordRot = -1.13 + 2.48 * easeOut + localAim * 0.5;
      sx = 16 + 11 * easeOut;
      sy = -23 + 3 * easeOut + bodyOffsetY;

      const trailA = Math.max(0, 1 - prog * 1.15);
      if (trailA > 0.05) {
        slashArc = {
          x: 12 + bodyOffsetX * 0.5,
          y: -25 + bodyOffsetY,
          r: 36,
          startAng: -1.55 + localAim * 0.5,
          endAng: 0.45 + localAim * 0.5,
          alpha: trailA * 0.85,
          color: rarityGlowColor(mainItem) || 'rgba(255, 240, 200, 0.85)',
        };
      }
    } else {
      bodyTilt = runLean;
    }

    mainPose = {
      layer: 'front',
      x: sx,
      y: sy,
      rot: swordRot,
      scaleX: 1,
      scaleY: 1,
      pull: 0,
      casting: !!phase,
      prog,
    };
  }

  /* ---------------- 3. 副手武器姿態（跟隨身體與主手協調聯動！） ---------------- */
  if (offItem) {
    if (isShieldKind(ok)) {
      const guarding = ironBarrierT > 0 || phase === 'wind';
      offPose = {
        layer: 'front',
        x: guarding ? 8 + bodyOffsetX * 0.6 : -17 + bodyOffsetX * 0.5,
        y: -23 + bob * 0.65 + bodyOffsetY,
        rot: guarding ? 0.08 : -0.14 + bodyTilt * 0.5,
        scaleX: 1,
        scaleY: 1,
        pull: 0,
        casting: !!phase,
        prog,
      };
    } else if (ok === 'quiver' || ok === 'leg_returnquiver') {
      // 箭袋背喺身後（back layer！）唔會遮住人物正面！
      offPose = {
        layer: 'back',
        x: -14 + bodyOffsetX * 0.4,
        y: -30 + bob * 0.5 + bodyOffsetY,
        rot: -0.22 + bodyTilt * 0.6,
        scaleX: 1,
        scaleY: 1,
        pull: 0,
        casting: false,
        prog: 0,
      };
    } else if (ok === 'tome' || ok === 'leg_moltentome' || ok === 'prism' || ok === 'leg_arcaneprism') {
      // 魔典／稜鏡懸浮於左肩後方，施法時微微前傾共振
      offPose = {
        layer: 'back',
        x: -24 + bodyOffsetX * 0.3,
        y: -40 + Math.sin(animT * 4.2 + 1.2) * 3.8 + bodyOffsetY * 0.6,
        rot: Math.sin(animT * 2.5) * 0.1 + (phase ? 0.18 : 0),
        scaleX: 1,
        scaleY: 1,
        pull: 0,
        casting: !!phase,
        prog,
      };
    } else {
      // 雙持副手武器（例如雙持暴君之劍：與主手反向交替揮斬，放於 back 層立體感更真！）
      let offRot = -0.45 - runLean * 0.7;
      let ox = -20 + bodyOffsetX * 0.5;
      let oy = -23 + bob + bodyOffsetY;
      if (phase === 'wind') {
        offRot = -0.45 + 0.9 * prog;
        ox = -18 + 6 * prog;
      } else if (phase === 'rec') {
        const ease = 1 - Math.pow(1 - Math.min(1, prog * 1.3), 3);
        offRot = 0.45 - 1.6 * ease;
        ox = -12 - 10 * ease;
      }
      offPose = {
        layer: 'back',
        x: ox,
        y: oy,
        rot: offRot,
        scaleX: 1,
        scaleY: 1,
        pull: 0,
        casting: !!phase,
        prog,
      };
    }
  }

  return {
    face, spinMode, spinAngle,
    bodyOffsetX, bodyOffsetY, bodyTilt, bodyScaleX, bodyScaleY,
    mainPose, offPose, castSigil, slashArc,
  };
}

/* 繪製單件武器（局部座標：0,0 為握柄中心，向上為武器前端） */
function drawWeaponGraphic(ctx, item, kind, t, pose) {
  const glow = rarityGlowColor(item);
  const pull = pose?.pull || 0;
  const nockArrow = !!pose?.nockArrow;
  ctx.save();

  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = item.rarity >= 3 ? 11 : 6;
  }

  /* 1. 真圖傳奇武器：暴君之劍 / 碎星法杖 */
  if (kind === 'leg_tyrant') {
    const img = getImage('assets/items/unique-tyrant-sword.png');
    if (img) {
      ctx.save();
      ctx.rotate(-0.55);
      ctx.drawImage(img, -22, -46, 44, 62);
      ctx.restore();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#8ce9ff';
      for (let i = 0; i < 3; i++) {
        const a = t * 4.5 + i * 2.1;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 10, -18 + Math.sin(a * 1.4) * 15, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }
  }

  if (kind === 'leg_starstaff') {
    const img = getImage('assets/items/unique-star-staff.png');
    if (img) {
      ctx.save();
      ctx.rotate(0.28);
      ctx.drawImage(img, -20, -48, 38, 66);
      ctx.restore();
      ctx.shadowBlur = 0;
      for (let i = 0; i < 3; i++) {
        const a = t * 3.8 + (i * Math.PI * 2) / 3;
        ctx.fillStyle = i % 2 === 0 ? '#a8e4ff' : '#fff3bf';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 14, -30 + Math.sin(a) * 6, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }
  }

  /* 2. 手繪高質感 Q 版奇幻武器 */
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (kind === 'sword') {
    const isWood = item.name?.includes('木');
    const isGreat = item.name?.includes('大劍');
    const bladeW = isGreat ? 11 : 7.5;
    const bladeH = isGreat ? 40 : 34;

    const grad = ctx.createLinearGradient(-bladeW, -bladeH, bladeW, 0);
    if (isWood) {
      grad.addColorStop(0, '#c89258');
      grad.addColorStop(1, '#8c5a2b');
    } else if (item.rarity >= 2) {
      grad.addColorStop(0, '#fff4cc');
      grad.addColorStop(0.55, '#d4e4f7');
      grad.addColorStop(1, '#8ca4c4');
    } else {
      grad.addColorStop(0, '#f2f7fc');
      grad.addColorStop(0.6, '#b7c7db');
      grad.addColorStop(1, '#7a8ea8');
    }
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#191614';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(0, -bladeH - 6);
    ctx.lineTo(bladeW * 0.6, -bladeH + 5);
    ctx.lineTo(bladeW * 0.5, -4);
    ctx.lineTo(-bladeW * 0.5, -4);
    ctx.lineTo(-bladeW * 0.6, -bladeH + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = isWood ? 'rgba(255,220,175,0.45)' : 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -bladeH + 1);
    ctx.lineTo(0, -8);
    ctx.stroke();

    ctx.fillStyle = isWood ? '#7a4b24' : '#e8b339';
    ctx.strokeStyle = '#191614';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-bladeW * 1.05, -6, bladeW * 2.1, 5.5, 2.5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#5c3422';
    ctx.fillRect(-2.6, -0.5, 5.2, 10);
    ctx.strokeRect(-2.6, -0.5, 5.2, 10);
    ctx.fillStyle = item.rarity >= 2 ? '#ff6b4a' : '#4dabf7';
    ctx.beginPath();
    ctx.arc(0, 11.5, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'staff') {
    const isStar = item.name?.includes('星');
    ctx.strokeStyle = '#191614';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(0, 16);
    ctx.lineTo(0, -28);
    ctx.stroke();
    ctx.strokeStyle = isStar ? '#4c5b8c' : '#8c6239';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(0, 16);
    ctx.lineTo(0, -28);
    ctx.stroke();

    ctx.strokeStyle = '#191614';
    ctx.lineWidth = 2;
    ctx.fillStyle = '#f0bc42';
    ctx.beginPath();
    ctx.arc(0, -34, 10, 0.25 * Math.PI, 1.75 * Math.PI);
    ctx.arc(3, -34, 6.5, 1.75 * Math.PI, 0.25 * Math.PI, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const orbCol = isStar ? '#8e7dff' : '#4cc9f0';
    const pulse = 0.86 + 0.18 * Math.sin(t * 5);
    ctx.fillStyle = orbCol;
    ctx.beginPath();
    ctx.arc(1, -34, 5.5 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#191614';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-0.5, -36, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'bow' || kind === 'leg_thousandbow') {
    const isLeg = kind === 'leg_thousandbow';
    const pullPx = pull * 10.5;
    const limbFlex = pull * 2.8;

    // 動態拉緊嘅弓弦
    ctx.strokeStyle = isLeg ? '#b8ffd6' : '#f0e6d8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-2 - limbFlex * 0.6, -24 + limbFlex * 0.4);
    ctx.lineTo(-4 - pullPx, 0);
    ctx.lineTo(-2 - limbFlex * 0.6, 24 - limbFlex * 0.4);
    ctx.stroke();

    // 彈性彎曲弓臂
    ctx.strokeStyle = '#191614';
    ctx.lineWidth = isLeg ? 7.4 : 6.2;
    ctx.beginPath();
    ctx.moveTo(-2 - limbFlex * 0.6, -24 + limbFlex * 0.4);
    ctx.quadraticCurveTo(15 - limbFlex * 0.3, -14, 11, 0);
    ctx.quadraticCurveTo(15 - limbFlex * 0.3, 14, -2 - limbFlex * 0.6, 24 - limbFlex * 0.4);
    ctx.stroke();

    ctx.strokeStyle = isLeg ? '#f5c242' : '#9c6838';
    ctx.lineWidth = isLeg ? 4.2 : 3.2;
    ctx.beginPath();
    ctx.moveTo(-2 - limbFlex * 0.6, -24 + limbFlex * 0.4);
    ctx.quadraticCurveTo(15 - limbFlex * 0.3, -14, 11, 0);
    ctx.quadraticCurveTo(15 - limbFlex * 0.3, 14, -2 - limbFlex * 0.6, 24 - limbFlex * 0.4);
    ctx.stroke();

    if (isLeg) {
      ctx.fillStyle = '#63e6be';
      ctx.beginPath();
      ctx.arc(11, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 拉弓蓄力時搭上發光箭矢（跟隨弦拉後並隨弓指向目標！）
    if (nockArrow) {
      const tailX = -4 - pullPx;
      const tipX = tailX + 28;
      ctx.strokeStyle = isLeg ? '#96f2d7' : '#ffe8a3';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(tailX, 0);
      ctx.lineTo(tipX, 0);
      ctx.stroke();
      // 箭頭光簇
      ctx.fillStyle = isLeg ? '#63e6be' : '#ffd43b';
      ctx.beginPath();
      ctx.moveTo(tipX + 6, 0);
      ctx.lineTo(tipX - 2, -4);
      ctx.lineTo(tipX - 2, 4);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'shield' || kind === 'leg_thornshield') {
    const isLeg = kind === 'leg_thornshield';
    const sw = isLeg ? 15 : 13;
    const sh = isLeg ? 19 : 16;

    ctx.fillStyle = isLeg ? '#3b4252' : '#58697f';
    ctx.strokeStyle = '#191614';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -sh);
    ctx.lineTo(sw, -sh * 0.55);
    ctx.lineTo(sw * 0.85, sh * 0.35);
    ctx.lineTo(0, sh);
    ctx.lineTo(-sw * 0.85, sh * 0.35);
    ctx.lineTo(-sw, -sh * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = isLeg ? '#f5b038' : '#d5dce6';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = isLeg ? '#ff7b29' : '#e8b339';
    ctx.beginPath();
    ctx.arc(0, -2, isLeg ? 4.5 : 3.5, 0, Math.PI * 2);
    ctx.fill();

    if (isLeg) {
      ctx.fillStyle = '#ffe082';
      for (const [sx, sy] of [[0, -sh - 4], [sw + 3, -4], [-sw - 3, -4], [0, sh + 4]]) {
        ctx.beginPath();
        ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (kind === 'tome' || kind === 'leg_moltentome') {
    const isLeg = kind === 'leg_moltentome';
    ctx.fillStyle = isLeg ? '#7d1e12' : '#2c3e75';
    ctx.strokeStyle = '#191614';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-11, -14, 22, 27, 3.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5ecd7';
    ctx.fillRect(8, -11, 3, 21);
    ctx.fillStyle = isLeg ? '#ff922b' : '#74c0fc';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 0);
    ctx.lineTo(0, 7);
    ctx.lineTo(-5, 0);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'prism' || kind === 'leg_arcaneprism') {
    const rot = Math.sin(t * 3) * 0.14;
    ctx.rotate(rot);
    const g = ctx.createLinearGradient(-10, -16, 10, 16);
    g.addColorStop(0, '#f3d9fa');
    g.addColorStop(0.5, '#9775fa');
    g.addColorStop(1, '#4dabf7');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#191614';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.lineTo(10, 0);
    ctx.lineTo(0, 17);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.lineTo(0, 15);
    ctx.moveTo(-8, 0);
    ctx.lineTo(8, 0);
    ctx.stroke();
  } else if (kind === 'quiver' || kind === 'leg_returnquiver') {
    const isLeg = kind === 'leg_returnquiver';
    ctx.save();
    ctx.rotate(-0.28);
    for (const ax of [-4.5, 0, 4.5]) {
      ctx.strokeStyle = '#191614';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ax, -6);
      ctx.lineTo(ax, -18);
      ctx.stroke();
      ctx.fillStyle = isLeg ? '#38d9a9' : '#ff8787';
      ctx.beginPath();
      ctx.ellipse(ax, -17, 3.2, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#191614';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.fillStyle = isLeg ? '#1c6e58' : '#7a4a2a';
    ctx.strokeStyle = '#191614';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7.5, -8);
    ctx.lineTo(7.5, -8);
    ctx.lineTo(5, 13);
    ctx.lineTo(-5, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5c242';
    ctx.fillRect(-6.8, -5, 13.6, 3.5);
    ctx.restore();
  }

  ctx.restore();
}

/* 繪製指定前後層（'back' 畫喺人物背後，'front' 畫喺人物前面！） */
export function drawHeroWeaponLayer(ctx, rig, opts, layer = 'front') {
  const {
    x, y, face = 1, animT = 0,
    mainItem = null, offItem = null,
    swapFlashT = 0, scale = 1,
  } = opts;
  if (!mainItem && !offItem) return;

  ctx.save();
  ctx.translate(x, y);

  /* 換裝金光環（放於 back 層避免遮人） */
  if (layer === 'back' && swapFlashT > 0) {
    const p = swapFlashT / 0.55;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255, 224, 130, ${(p * 0.78).toFixed(2)})`;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, -30, 22 + (1 - p) * 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /* 旋風轉外圍薄刃氣弧（放喺 back 層，永遠喺人物外圍流轉而唔遮個人！） */
  if (layer === 'back' && rig.spinMode) {
    ctx.save();
    ctx.scale(scale, scale);
    ctx.strokeStyle = rarityGlowColor(mainItem) || 'rgba(175, 232, 255, 0.58)';
    ctx.lineWidth = 4.5;
    ctx.globalAlpha = 0.62;
    ctx.beginPath();
    ctx.ellipse(0, -24 + rig.bodyOffsetY, 36, 15, 0, rig.spinAngle - 1.5, rig.spinAngle);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -24 + rig.bodyOffsetY, 36, 15, 0, rig.spinAngle + Math.PI - 1.5, rig.spinAngle + Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  const drawEntry = (item, pose) => {
    if (!item || !pose || pose.layer !== layer) return;
    const kind = inferWeaponKind(item);
    ctx.save();
    if (pose.worldLocal) {
      ctx.scale(scale, scale);
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.rot);
      ctx.scale(pose.scaleX || 1, pose.scaleY || 1);
    } else {
      ctx.scale(face * scale, scale);
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.rot);
      ctx.scale(pose.scaleX || 1, pose.scaleY || 1);
    }
    drawWeaponGraphic(ctx, item, kind, animT, pose);
    ctx.restore();
  };

  /* 先畫副手再畫主手 */
  drawEntry(offItem, rig.offPose);
  drawEntry(mainItem, rig.mainPose);

  /* 鋒利外弧揮斬軌跡（唔覆蓋人物臉部，只畫喺劍鋒外緣） */
  if (layer === 'front' && rig.slashArc) {
    const a = rig.slashArc;
    ctx.save();
    ctx.scale(face * scale, scale);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = a.color;
    ctx.globalAlpha = a.alpha * 0.72;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(a.x, a.y, a.r, a.startAng, a.endAng);
    ctx.stroke();
    ctx.restore();
  }

  /* 法杖頂端施法光印（精準落喺杖頂水晶位置，絕唔遮人物面！） */
  if (layer === 'front' && rig.castSigil) {
    const sg = rig.castSigil;
    ctx.save();
    ctx.scale(face * scale, scale);
    ctx.translate(sg.x, sg.y);
    ctx.rotate(animT * 5);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rarityGlowColor(mainItem) || 'rgba(130, 208, 255, 0.9)';
    ctx.globalAlpha = sg.alpha;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, sg.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.rect(-sg.r * 0.62, -sg.r * 0.62, sg.r * 1.24, sg.r * 1.24);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/* 相容舊呼叫介面（供裝備預覽與簡單渲染直接一次畫齊前後層） */
export function drawEquippedWeapons(ctx, opts) {
  const rig = computeHeroRig(opts);
  drawHeroWeaponLayer(ctx, rig, opts, 'back');
  drawHeroWeaponLayer(ctx, rig, opts, 'front');
}

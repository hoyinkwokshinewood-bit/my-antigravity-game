/* 動態神兵外觀渲染引擎：
   - 讓所有 6 位英雄喺切換主手／副手武器（劍、大劍、雙持、法杖、長弓、護盾、箭袋、法典、稜鏡、傳奇神兵）時，
     於戰鬥舞台、副本舞台與裝備面板預覽皆即時呈現對應武器外觀、稀有度附魔光效與揮斬軌跡！ */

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

/* 繪製單件武器（局部座標：0,0 為握柄中心，向上為武器前端） */
function drawWeaponGraphic(ctx, item, kind, t, isAttacking, swingProg) {
  const glow = rarityGlowColor(item);
  ctx.save();

  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = item.rarity >= 3 ? 12 : 7;
  }

  /* 1. 真圖傳奇武器：暴君之劍 / 碎星法杖 */
  if (kind === 'leg_tyrant') {
    const img = getImage('assets/items/unique-tyrant-sword.png');
    if (img) {
      ctx.save();
      ctx.rotate(-0.55);
      ctx.drawImage(img, -22, -46, 44, 62);
      ctx.restore();
      /* 寒冰暴擊微粒繞刃 */
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#8ce9ff';
      for (let i = 0; i < 3; i++) {
        const a = t * 4.5 + i * 2.1;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 11, -18 + Math.sin(a * 1.4) * 16, 2.2, 0, Math.PI * 2);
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
      /* 星光環繞軌跡 */
      ctx.shadowBlur = 0;
      for (let i = 0; i < 3; i++) {
        const a = t * 3.8 + (i * Math.PI * 2) / 3;
        const sx = Math.cos(a) * 15;
        const sy = -30 + Math.sin(a) * 7;
        ctx.fillStyle = i % 2 === 0 ? '#a8e4ff' : '#fff3bf';
        ctx.beginPath();
        ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }
  }

  /* 2. 手繪高質感 Q 版奇幻武器（粗黑漫畫描邊＋金屬漸層，完美融合英雄畫風！） */
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (kind === 'sword') {
    const isWood = item.name?.includes('木');
    const isGreat = item.name?.includes('大劍');
    const bladeW = isGreat ? 11 : 7.5;
    const bladeH = isGreat ? 40 : 34;

    // 劍刃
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
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -bladeH - 6);
    ctx.lineTo(bladeW * 0.6, -bladeH + 5);
    ctx.lineTo(bladeW * 0.5, -4);
    ctx.lineTo(-bladeW * 0.5, -4);
    ctx.lineTo(-bladeW * 0.6, -bladeH + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 中脊高光
    ctx.strokeStyle = isWood ? 'rgba(255,220,175,0.45)' : 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -bladeH + 1);
    ctx.lineTo(0, -8);
    ctx.stroke();

    // 護手
    ctx.fillStyle = isWood ? '#7a4b24' : '#e8b339';
    ctx.strokeStyle = '#191614';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-bladeW * 1.05, -6, bladeW * 2.1, 5.5, 2.5);
    ctx.fill();
    ctx.stroke();

    // 握柄＋劍首寶石
    ctx.fillStyle = '#5c3422';
    ctx.fillRect(-2.6, -0.5, 5.2, 10);
    ctx.strokeRect(-2.6, -0.5, 5.2, 10);
    ctx.fillStyle = item.rarity >= 2 ? '#ff6b4a' : '#4dabf7';
    ctx.beginPath();
    ctx.arc(0, 11.5, 3.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'staff') {
    const isStar = item.name?.includes('星');
    // 杖身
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

    // 金屬杖冠新月
    ctx.strokeStyle = '#191614';
    ctx.lineWidth = 2;
    ctx.fillStyle = '#f0bc42';
    ctx.beginPath();
    ctx.arc(0, -34, 10, 0.25 * Math.PI, 1.75 * Math.PI);
    ctx.arc(3, -34, 6.5, 1.75 * Math.PI, 0.25 * Math.PI, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 發光法球
    const orbCol = isStar ? '#8e7dff' : '#4cc9f0';
    const pulse = 0.85 + 0.2 * Math.sin(t * 5);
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
    const pull = isAttacking ? Math.sin(swingProg * Math.PI) * 7 : 0;

    // 弓弦
    ctx.strokeStyle = isLeg ? '#b8ffd6' : '#e6dfd3';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-2, -24);
    ctx.lineTo(-4 - pull, 0);
    ctx.lineTo(-2, 24);
    ctx.stroke();

    // 弓臂
    ctx.strokeStyle = '#191614';
    ctx.lineWidth = isLeg ? 7.5 : 6.2;
    ctx.beginPath();
    ctx.moveTo(-2, -24);
    ctx.quadraticCurveTo(15, -14, 11, 0);
    ctx.quadraticCurveTo(15, 14, -2, 24);
    ctx.stroke();

    ctx.strokeStyle = isLeg ? '#f5c242' : '#9c6838';
    ctx.lineWidth = isLeg ? 4.2 : 3.2;
    ctx.beginPath();
    ctx.moveTo(-2, -24);
    ctx.quadraticCurveTo(15, -14, 11, 0);
    ctx.quadraticCurveTo(15, 14, -2, 24);
    ctx.stroke();

    if (isLeg) {
      // 千羽長弓翠翼羽飾
      ctx.fillStyle = '#38d9a9';
      ctx.strokeStyle = '#191614';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(2, -23, 6, 2.8, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(2, 23, 6, 2.8, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 搭弦能量箭矢
    ctx.strokeStyle = isLeg ? '#96f2d7' : '#ffe082';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-4 - pull, 0);
    ctx.lineTo(18 - pull * 0.4, 0);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(22 - pull * 0.4, 0);
    ctx.lineTo(15 - pull * 0.4, -3.5);
    ctx.lineTo(15 - pull * 0.4, 3.5);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'shield' || kind === 'leg_thornshield') {
    const isLeg = kind === 'leg_thornshield';
    if (isLeg) {
      // 荊棘壁壘：菱形尖刺重盾
      ctx.fillStyle = '#d49a2a';
      ctx.strokeStyle = '#191614';
      ctx.lineWidth = 2.2;
      // 四角鋼刺
      for (const [sx, sy] of [[-14, -12], [14, -12], [-13, 12], [13, 12], [0, -22], [0, 22]]) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }
      const grad = ctx.createLinearGradient(-12, -16, 12, 16);
      grad.addColorStop(0, '#5f6c7d');
      grad.addColorStop(0.5, '#333d4b');
      grad.addColorStop(1, '#1e242d');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -17);
      ctx.lineTo(13, -10);
      ctx.lineTo(11, 8);
      ctx.lineTo(0, 18);
      ctx.lineTo(-11, 8);
      ctx.lineTo(-13, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 金色荊棘徽章
      ctx.strokeStyle = '#f5c242';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = '#ff7b3b';
      ctx.beginPath();
      ctx.arc(0, -1, 4.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 精鋼圓盾
      const grad = ctx.createRadialGradient(-3, -4, 2, 0, 0, 15);
      grad.addColorStop(0, '#d8e3ef');
      grad.addColorStop(0.7, '#75879e');
      grad.addColorStop(1, '#435061');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#191614';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#e5b84b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#e5b84b';
      ctx.beginPath();
      ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#191614';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  } else if (kind === 'tome' || kind === 'leg_moltentome') {
    const isLeg = kind === 'leg_moltentome';
    // 浮空展開法典
    ctx.strokeStyle = '#191614';
    ctx.lineWidth = 2;
    // 左頁
    ctx.fillStyle = isLeg ? '#3b1c14' : '#313d54';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(-14, -12);
    ctx.lineTo(-15, 8);
    ctx.lineTo(0, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 右頁
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(14, -12);
    ctx.lineTo(15, 8);
    ctx.lineTo(0, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 內頁發光紙面
    ctx.fillStyle = isLeg ? '#ff9f43' : '#f2e8cf';
    ctx.beginPath();
    ctx.moveTo(-1.5, -6);
    ctx.lineTo(-11.5, -9);
    ctx.lineTo(-12, 6);
    ctx.lineTo(-1.5, 8.5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1.5, -6);
    ctx.lineTo(11.5, -9);
    ctx.lineTo(12, 6);
    ctx.lineTo(1.5, 8.5);
    ctx.closePath();
    ctx.fill();
    // 符文輝光
    if (isLeg) {
      ctx.fillStyle = '#fff3bf';
      ctx.beginPath();
      ctx.arc(0, -2 + Math.sin(t * 6) * 2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'leg_arcaneprism' || kind === 'prism') {
    // 旋轉奧術稜鏡晶體
    const rotY = Math.sin(t * 3.2) * 4;
    const grad = ctx.createLinearGradient(-10, -16, 10, 16);
    grad.addColorStop(0, '#e5dbff');
    grad.addColorStop(0.5, '#9775fa');
    grad.addColorStop(1, '#4dabf7');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#191614';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.lineTo(11, 0);
    ctx.lineTo(0, 17);
    ctx.lineTo(-11, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 內稜切面線
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(rotY, 0);
    ctx.lineTo(0, 16);
    ctx.moveTo(-10, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
  } else if (kind === 'quiver' || kind === 'leg_returnquiver') {
    const isLeg = kind === 'leg_returnquiver';
    // 羽翼箭袋
    ctx.save();
    ctx.rotate(-0.32);
    // 箭羽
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
    // 箭筒本體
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
    // 金帶裝飾
    ctx.fillStyle = '#f5c242';
    ctx.fillRect(-6.8, -5, 13.6, 3.5);
    ctx.restore();
  }

  ctx.restore();
}

/* 繪製英雄目前穿戴嘅主手＋副手神兵外觀（含揮斬軌跡、旋轉引導環繞與換裝金光特效！） */
export function drawEquippedWeapons(ctx, opts) {
  const {
    x, y, face = 1, state = 'Idle', animT = 0,
    casting = null, isChanneling = false,
    mainItem = null, offItem = null,
    swapFlashT = 0, scale = 1,
  } = opts;

  if (!mainItem && !offItem) return;

  const isAttacking = !!casting;
  let swingProg = 0;
  let swingAngle = 0;
  if (casting) {
    const p = Math.min(1, casting.t / Math.max(0.05, casting.dur || 0.15));
    if (casting.phase === 'wind') {
      swingProg = p * 0.45;
      swingAngle = -0.78 * p;
    } else {
      swingProg = 0.45 + p * 0.55;
      swingAngle = -0.78 + 2.08 * Math.min(1, p * 1.25);
    }
  }

  const bob = state === 'Move' ? Math.sin(animT * 14) * 3.5 : Math.sin(animT * 3.6) * 2.4;
  const runTilt = state === 'Move' ? 0.22 : 0;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(face * scale, scale);

  /* 換裝瞬間嘅光環脈衝 */
  if (swapFlashT > 0) {
    const p = swapFlashT / 0.55;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255, 224, 130, ${(p * 0.85).toFixed(2)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -32, 22 + (1 - p) * 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /* 引導旋轉模式（無盡迴旋／烈焰光環等）：主副手武器化作高速環繞刃影！ */
  if (isChanneling) {
    const orbitA = animT * 12;
    if (mainItem) {
      const k = inferWeaponKind(mainItem);
      ctx.save();
      ctx.translate(Math.cos(orbitA) * 34, -26 + Math.sin(orbitA) * 14);
      ctx.rotate(orbitA + Math.PI / 2);
      drawWeaponGraphic(ctx, mainItem, k, animT, true, 0.7);
      ctx.restore();
    }
    if (offItem) {
      const k = inferWeaponKind(offItem);
      ctx.save();
      ctx.translate(Math.cos(orbitA + Math.PI) * 34, -26 + Math.sin(orbitA + Math.PI) * 14);
      ctx.rotate(orbitA + Math.PI * 1.5);
      drawWeaponGraphic(ctx, offItem, k, animT, true, 0.7);
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  /* 副手（Off-hand）：護盾靠前護衛、法典／稜鏡／箭袋浮空懸浮、雙持副手劍反向警戒 */
  if (offItem) {
    const ok = inferWeaponKind(offItem);
    ctx.save();
    if (ok === 'shield' || ok === 'leg_thornshield') {
      ctx.translate(-22, -24 + bob * 0.7);
      ctx.rotate(-0.1 + (isAttacking ? -0.18 : 0));
    } else if (ok === 'tome' || ok === 'leg_moltentome' || ok === 'leg_arcaneprism' || ok === 'prism') {
      ctx.translate(-27, -42 + Math.sin(animT * 4.2 + 1.2) * 4);
      ctx.rotate(Math.sin(animT * 2.5) * 0.12);
    } else if (ok === 'quiver' || ok === 'leg_returnquiver') {
      ctx.translate(-22, -32 + bob * 0.5);
    } else {
      // 雙持武器（例如雙持兩把暴君之劍！）
      ctx.translate(-25, -24 + bob);
      ctx.rotate(-0.55 - runTilt - swingAngle * 0.7);
    }
    drawWeaponGraphic(ctx, offItem, ok, animT, isAttacking, swingProg);
    ctx.restore();
  }

  /* 主手（Main-hand）：最搶眼嘅右側手部主武＋揮斬光弧 */
  if (mainItem) {
    const mk = inferWeaponKind(mainItem);
    ctx.save();
    const isBow = mk === 'bow' || mk === 'leg_thousandbow';
    if (isBow) {
      ctx.translate(24, -28 + bob * 0.7);
      ctx.rotate(runTilt * 0.35 + (isAttacking ? -0.08 : 0));
    } else {
      ctx.translate(24, -23 + bob);
      ctx.rotate(0.42 + runTilt + swingAngle);
    }

    /* 攻擊揮砍光弧拖尾 */
    if (casting && casting.phase === 'rec' && !isBow) {
      const trailA = 1 - casting.t / Math.max(0.05, casting.dur || 0.13);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rarityGlowColor(mainItem) || 'rgba(255, 240, 200, 0.75)';
      ctx.globalAlpha = Math.max(0, trailA * 0.85);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(0, 0, 32, -1.65, -0.25);
      ctx.stroke();
      ctx.restore();
    }

    drawWeaponGraphic(ctx, mainItem, mk, animT, isAttacking, swingProg);
    ctx.restore();
  }

  ctx.restore();
}

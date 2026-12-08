/* 真實地形碰撞與可通行區域系統（T1–T6）：
   - 徹底擺脫「紙板平圖」！依據每張 1920×1280 生態插畫嘅真實山崖、溪流、綠洲湖、冰淵裂洞、熔岩峽谷與浮空島懸崖建立精準多邊形與橢圓阻擋區
   - 支援平滑貼邊滑行（Closest-Point Edge Projection）、擊退與瞬移邊界保護、小地圖地形輪廓渲染、以及岸邊水花／崖邊雲霧視覺層 */

export const WORLD_W = 1920;
export const WORLD_H = 1280;

/* 每個生態層嘅真實地形定義：
   - walkablePolys：若存在，角色必須位於任一可通行多邊形內部（例：T6 浮空神島＋西南石橋）
   - blockedPolys：不可跨越嘅山崖、溪流、綠洲湖、深淵岩壁、熔岩峽谷
   - blockedEllipses：不可跨越嘅冰淵裂洞、深水窪等橢圓地形 */
export const BIOME_TERRAIN = {
  1: {
    name: '微風草原',
    edgeKind: 'water',
    blockedPolys: [
      // 南部清溪（嚴格對齊 t1-ground.webp 溪岸石緣，無法涉水橫過！）
      {
        kind: 'water',
        label: '溪流',
        pts: [
          [165, 1280], [255, 1212], [430, 1185], [615, 1168],
          [775, 1118], [975, 1085], [1195, 1102], [1415, 1078],
          [1645, 1082], [1815, 1052], [1920, 1040], [1920, 1280],
        ],
      },
    ],
    blockedEllipses: [],
  },
  2: {
    name: '熔火裂隙',
    edgeKind: 'lava',
    blockedPolys: [
      // 西北熔岩裂谷深淵
      {
        kind: 'lava',
        label: '熔岩深谷',
        pts: [
          [0, 0], [1080, 0], [1010, 130], [740, 235],
          [495, 390], [285, 520], [140, 690], [0, 770],
        ],
      },
      // 東南沸騰熔岩峽谷
      {
        kind: 'lava',
        label: '熔岩峽谷',
        pts: [
          [920, 1280], [1045, 1150], [1235, 1045], [1455, 935],
          [1635, 765], [1795, 610], [1920, 525], [1920, 1280],
        ],
      },
    ],
    blockedEllipses: [],
  },
  3: {
    name: '寒霜深淵',
    edgeKind: 'ice',
    blockedPolys: [
      // 西北高聳冰崖
      {
        kind: 'cliff',
        label: '寒冰斷崖',
        pts: [
          [0, 0], [580, 0], [390, 170], [160, 310], [0, 420],
        ],
      },
    ],
    // 6 處翡翠深海冰淵裂洞（對齊 t3-ground.webp 碎冰深淵）
    blockedEllipses: [
      { kind: 'icehole', cx: 540,  cy: 1175, rx: 128, ry: 88 },
      { kind: 'icehole', cx: 505,  cy: 688,  rx: 125, ry: 84 },
      { kind: 'icehole', cx: 1158, cy: 702,  rx: 84,  ry: 54 },
      { kind: 'icehole', cx: 1055, cy: 905,  rx: 168, ry: 56 },
      { kind: 'icehole', cx: 1072, cy: 125,  rx: 168, ry: 86 },
      { kind: 'icehole', cx: 1695, cy: 505,  rx: 185, ry: 78 },
    ],
  },
  4: {
    name: '荒漠遺蹟',
    edgeKind: 'dune',
    blockedPolys: [
      // 西北陡峭沙丘山崖（無法踩上遠景高沙山！）
      {
        kind: 'cliff',
        label: '高沙斷崖',
        pts: [
          [0, 0], [1240, 0], [1110, 155], [935, 285],
          [735, 355], [535, 385], [320, 475], [140, 555], [0, 615],
        ],
      },
      // 東南綠洲湖泊（對齊 t4-ground.webp 藍色湖面，無法踩進湖水！）
      {
        kind: 'water',
        label: '綠洲湖泊',
        pts: [
          [1135, 735], [1240, 678], [1390, 668], [1565, 692],
          [1670, 755], [1642, 832], [1525, 862], [1380, 845],
          [1238, 862], [1122, 815],
        ],
      },
      // 東南沙丘陡坡山脊
      {
        kind: 'cliff',
        label: '沙丘峭壁',
        pts: [
          [1180, 1280], [1395, 1110], [1655, 1025], [1920, 995], [1920, 1280],
        ],
      },
    ],
    blockedEllipses: [],
  },
  5: {
    name: '暗影裂隙',
    edgeKind: 'abyss',
    blockedPolys: [
      // 北側暗影峭壁（對齊 t5-ground.webp 黑色斷崖岩壁）
      {
        kind: 'cliff',
        label: '暗影峭壁',
        pts: [
          [0, 0], [1305, 0], [1195, 138], [955, 220],
          [645, 240], [335, 310], [135, 430], [0, 520],
        ],
      },
      // 東南深淵斷裂岩壁
      {
        kind: 'cliff',
        label: '深淵岩壁',
        pts: [
          [1255, 1280], [1455, 1130], [1685, 965], [1835, 730],
          [1920, 565], [1920, 1280],
        ],
      },
    ],
    blockedEllipses: [],
  },
  6: {
    name: '風暴天穹',
    edgeKind: 'sky',
    // 浮空天穹神島：只可喺主浮島岩面＋西南天橋上行走，絕不可走出懸崖雲海！
    walkablePolys: [
      // 主浮空石島（順時針沿懸崖內緣精準包圍）
      [
        [195, 645], [190, 575], [275, 475], [260, 365],
        [365, 255], [510, 150], [665, 102], [925, 118],
        [1185, 74], [1460, 54], [1735, 65], [1845, 195],
        [1845, 350], [1805, 510], [1810, 660], [1740, 835],
        [1630, 982], [1410, 992], [1195, 965], [995, 1058],
        [845, 1046], [655, 982], [495, 912], [385, 838], [280, 755],
      ],
      // 西南浮空石橋（精準對齊入口橋面直駁浮島）
      [
        [0, 1142], [565, 748], [660, 868], [175, 1280], [0, 1280],
      ],
    ],
    blockedPolys: [],
    blockedEllipses: [],
  },
};

/* ---------- 幾何運算輔助（點在多邊形內＋線段最近點投影） ---------- */
export function pointInPoly(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function closestPointOnSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return { x: ax, y: ay, distSq: (px - ax) ** 2 + (py - ay) ** 2 };
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  const cx = ax + vx * t;
  const cy = ay + vy * t;
  return { x: cx, y: cy, distSq: (px - cx) ** 2 + (py - cy) ** 2 };
}

function closestPointOnPolyEdges(px, py, pts) {
  let best = null;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const res = closestPointOnSegment(px, py, pts[j][0], pts[j][1], pts[i][0], pts[i][1]);
    if (!best || res.distSq < best.distSq) best = res;
  }
  return best;
}

/* 檢查座標是否處於該生態層可通行陸地 */
export function isPointWalkable(x, y, tier, pad = 0) {
  const t = BIOME_TERRAIN[tier];
  if (!t) return true;
  if (x < 48 + pad || x > WORLD_W - 48 - pad || y < 68 + pad || y > WORLD_H - 48 - pad) return false;

  if (t.walkablePolys && t.walkablePolys.length > 0) {
    let inAny = false;
    for (const poly of t.walkablePolys) {
      if (pointInPoly(x, y, poly)) {
        inAny = true;
        break;
      }
    }
    if (!inAny) return false;
  }

  for (const bp of t.blockedPolys || []) {
    if (pointInPoly(x, y, bp.pts)) return false;
  }
  for (const el of t.blockedEllipses || []) {
    const nx = (x - el.cx) / (el.rx + pad);
    const ny = (y - el.cy) / (el.ry + pad);
    if (nx * nx + ny * ny < 1) return false;
  }
  return true;
}

/* 將實體（英雄／怪物／掉落物）平滑推回真實可通行地形內，並回報是否觸碰山崖／水岸！ */
export function constrainToTerrain(ent, entR = 16, tier = 1) {
  const t = BIOME_TERRAIN[tier];
  let hitKind = null;

  // 1. 世界外緣邊界
  const minX = 52;
  const maxX = WORLD_W - 52;
  const minY = 72;
  const maxY = WORLD_H - 52;
  if (ent.x < minX) { ent.x = minX; hitKind = hitKind || 'edge'; }
  if (ent.x > maxX) { ent.x = maxX; hitKind = hitKind || 'edge'; }
  if (ent.y < minY) { ent.y = minY; hitKind = hitKind || 'edge'; }
  if (ent.y > maxY) { ent.y = maxY; hitKind = hitKind || 'edge'; }
  if (!t) return hitKind;

  // 2. 可通行島嶼約束（例：T6 浮空神島＋天橋，走出懸崖即貼邊擋住並平滑滑行！）
  if (t.walkablePolys && t.walkablePolys.length > 0) {
    let insideAny = false;
    for (const poly of t.walkablePolys) {
      if (pointInPoly(ent.x, ent.y, poly)) {
        insideAny = true;
        break;
      }
    }
    if (!insideAny) {
      let best = null;
      for (const poly of t.walkablePolys) {
        const c = closestPointOnPolyEdges(ent.x, ent.y, poly);
        if (!best || c.distSq < best.distSq) best = c;
      }
      if (best) {
        const dx = best.x - ent.x;
        const dy = best.y - ent.y;
        const d = Math.hypot(dx, dy) || 1;
        // 向內多推 2px 確保落喺安全陸地內側
        ent.x = best.x + (dx / d) * 2.5;
        ent.y = best.y + (dy / d) * 2.5;
        hitKind = t.edgeKind || 'cliff';
      }
    }
  }

  // 3. 阻擋多邊形（溪流／綠洲湖／山崖／熔岩峽谷）
  for (const bp of t.blockedPolys || []) {
    const inside = pointInPoly(ent.x, ent.y, bp.pts);
    const closest = closestPointOnPolyEdges(ent.x, ent.y, bp.pts);
    if (!closest) continue;
    const dist = Math.sqrt(closest.distSq);
    if (inside) {
      // 在禁區內：沿最短距離推出禁區邊緣＋半徑
      const dx = closest.x - ent.x;
      const dy = closest.y - ent.y;
      const d = Math.hypot(dx, dy) || 1;
      ent.x = closest.x + (dx / d) * (entR * 0.65 + 2);
      ent.y = closest.y + (dy / d) * (entR * 0.65 + 2);
      hitKind = bp.kind || 'cliff';
    } else if (dist < entR * 0.65) {
      // 緊貼禁區邊緣：向外推開維持實體半徑，產生平滑滑邊手感
      const dx = ent.x - closest.x;
      const dy = ent.y - closest.y;
      const d = Math.hypot(dx, dy) || 1;
      ent.x = closest.x + (dx / d) * (entR * 0.65);
      ent.y = closest.y + (dy / d) * (entR * 0.65);
      hitKind = bp.kind || 'cliff';
    }
  }

  // 4. 橢圓阻擋區（T3 寒霜冰淵裂洞）
  for (const el of t.blockedEllipses || []) {
    const rx = el.rx + entR * 0.55;
    const ry = el.ry + entR * 0.55;
    const dx = ent.x - el.cx;
    const dy = ent.y - el.cy;
    const norm = Math.hypot(dx / rx, dy / ry);
    if (norm < 1) {
      const safeNorm = Math.max(0.001, norm);
      ent.x = el.cx + (dx / safeNorm) * 1.01;
      ent.y = el.cy + (dy / safeNorm) * 1.01;
      hitKind = el.kind || 'icehole';
    }
  }

  return hitKind;
}

/* 繪製真實地形邊界氛圍層（水岸波光、懸崖雲氣、熔岩微光、冰淵寒霧），令地圖具立體層次而唔再似紙板！ */
export function renderTerrainAtmosphere(ctx, tier, t) {
  const terr = BIOME_TERRAIN[tier];
  if (!terr) return;

  ctx.save();
  // T1/T4 水岸微光波紋
  for (const bp of terr.blockedPolys || []) {
    if (bp.kind === 'water') {
      ctx.strokeStyle = `rgba(185, 240, 255, ${(0.22 + 0.1 * Math.sin(t * 2.8)).toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 18]);
      ctx.lineDashOffset = -t * 22;
      ctx.beginPath();
      bp.pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (bp.kind === 'lava') {
      ctx.strokeStyle = `rgba(255, 132, 38, ${(0.26 + 0.12 * Math.sin(t * 3.4)).toFixed(3)})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      bp.pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.stroke();
    } else if (bp.kind === 'cliff') {
      // 山崖陰影邊線（柔和地強化立體高低落差感）
      ctx.strokeStyle = 'rgba(12, 10, 18, 0.34)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      bp.pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.stroke();
    }
  }

  // T3 寒霜冰淵寒霧描邊
  for (const el of terr.blockedEllipses || []) {
    const a = 0.22 + 0.1 * Math.sin(t * 2.5 + el.cx * 0.01);
    ctx.strokeStyle = `rgba(165, 242, 255, ${a.toFixed(3)})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 12]);
    ctx.lineDashOffset = t * 14;
    ctx.beginPath();
    ctx.ellipse(el.cx, el.cy, el.rx, el.ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // T6 浮空神島懸崖微光風紋（清晰標示島嶼懸崖邊緣）
  if (terr.walkablePolys) {
    ctx.strokeStyle = `rgba(170, 232, 255, ${(0.22 + 0.08 * Math.sin(t * 2.6)).toFixed(3)})`;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([18, 14]);
    ctx.lineDashOffset = -t * 18;
    for (const poly of terr.walkablePolys) {
      ctx.beginPath();
      poly.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/* 在小地圖上畫出真實可通行地形與水域／崖壁輪廓 */
export function drawTerrainOnMinimap(ctx, tier, rx, ry, rw, rh) {
  const terr = BIOME_TERRAIN[tier];
  if (!terr) return;
  const sx = (x) => rx + (x / WORLD_W) * rw;
  const sy = (y) => ry + (y / WORLD_H) * rh;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(rx, ry, rw, rh, 7);
  ctx.clip();

  if (terr.walkablePolys && terr.walkablePolys.length > 0) {
    // T6 雲海深藍底＋浮空石島剪影
    ctx.fillStyle = 'rgba(18, 30, 52, 0.55)';
    ctx.fillRect(rx, ry, rw, rh);
    ctx.fillStyle = 'rgba(180, 212, 245, 0.28)';
    ctx.strokeStyle = 'rgba(170, 230, 255, 0.45)';
    ctx.lineWidth = 0.8;
    for (const poly of terr.walkablePolys) {
      ctx.beginPath();
      poly.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(sx(x), sy(y)) : ctx.lineTo(sx(x), sy(y))));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  for (const bp of terr.blockedPolys || []) {
    ctx.fillStyle = bp.kind === 'water'
      ? 'rgba(56, 165, 235, 0.46)'
      : bp.kind === 'lava'
        ? 'rgba(245, 98, 32, 0.44)'
        : 'rgba(6, 8, 14, 0.62)';
    ctx.beginPath();
    bp.pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(sx(x), sy(y)) : ctx.lineTo(sx(x), sy(y))));
    ctx.closePath();
    ctx.fill();
  }

  for (const el of terr.blockedEllipses || []) {
    ctx.fillStyle = 'rgba(62, 198, 215, 0.46)';
    ctx.beginPath();
    ctx.ellipse(sx(el.cx), sy(el.cy), (el.rx / WORLD_W) * rw, (el.ry / WORLD_H) * rh, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* 真實地形碰撞、像素級內縮橋面／懸崖防穿模系統與實體邊界地貌（T1–T6）：
   - 徹底刪除「假虛線引導線」！改以像素級內縮安全陸地多邊形（涵蓋角色腳部與陰影寬度，絕不穿模出橋外／懸崖／河面）
   - 配合實體橋欄石柱、河岸亂石與崖邊岩塊（getTerrainEdgeProps），從視覺與物理雙重鎖定真實地形
   - 自然環境細節層（水面反光波點、熔岩微光、寒霧、浮島下層飄雲），絕無生硬框線！ */

export const WORLD_W = 1920;
export const WORLD_H = 1280;

export const BIOME_TERRAIN = {
  1: {
    name: '微風草原',
    edgeKind: 'water',
    blockedPolys: [
      // 南部清溪（向北收緊 22px，令角色雙腳停於草石岸邊而絕不踩入河水！）
      {
        kind: 'water',
        label: '溪流',
        pts: [
          [148, 1280], [240, 1192], [420, 1164], [608, 1146],
          [770, 1096], [972, 1062], [1195, 1080], [1415, 1056],
          [1642, 1060], [1812, 1030], [1920, 1018], [1920, 1280],
        ],
      },
    ],
    blockedEllipses: [],
    // 沿河岸擺放真實岸邊石塊與灌木（物理＋視覺雙重擋岸）
    edgeProps: [
      { kind: 'rocks', x: 435,  y: 1142, scale: 0.78 },
      { kind: 'bush',  x: 745,  y: 1084, scale: 0.82 },
      { kind: 'rocks', x: 968,  y: 1050, scale: 0.84 },
      { kind: 'bush',  x: 1215, y: 1066, scale: 0.8 },
      { kind: 'rocks', x: 1620, y: 1044, scale: 0.84 },
    ],
  },
  2: {
    name: '熔火裂隙',
    edgeKind: 'lava',
    blockedPolys: [
      {
        kind: 'lava',
        label: '熔岩深谷',
        pts: [
          [0, 0], [1095, 0], [1024, 148], [755, 255],
          [512, 408], [302, 538], [156, 706], [0, 788],
        ],
      },
      {
        kind: 'lava',
        label: '熔岩峽谷',
        pts: [
          [905, 1280], [1032, 1134], [1220, 1030], [1440, 918],
          [1620, 750], [1780, 595], [1920, 510], [1920, 1280],
        ],
      },
    ],
    blockedEllipses: [],
    edgeProps: [
      { kind: 'rocks', x: 525,  y: 422, scale: 0.84 },
      { kind: 'rocks', x: 1205, y: 1014, scale: 0.86 },
      { kind: 'torch', x: 1425, y: 902, scale: 0.88 },
    ],
  },
  3: {
    name: '寒霜深淵',
    edgeKind: 'ice',
    blockedPolys: [
      {
        kind: 'cliff',
        label: '寒冰斷崖',
        pts: [
          [0, 0], [600, 0], [408, 185], [176, 326], [0, 438],
        ],
      },
    ],
    blockedEllipses: [
      { kind: 'icehole', cx: 540,  cy: 1175, rx: 138, ry: 96 },
      { kind: 'icehole', cx: 505,  cy: 688,  rx: 134, ry: 92 },
      { kind: 'icehole', cx: 1158, cy: 702,  rx: 92,  ry: 62 },
      { kind: 'icehole', cx: 1055, cy: 905,  rx: 176, ry: 64 },
      { kind: 'icehole', cx: 1072, cy: 125,  rx: 176, ry: 94 },
      { kind: 'icehole', cx: 1695, cy: 505,  rx: 194, ry: 86 },
    ],
    edgeProps: [
      { kind: 'crystal', x: 382,  y: 655, scale: 0.78 },
      { kind: 'rocks',   x: 882,  y: 885, scale: 0.82 },
      { kind: 'crystal', x: 1515, y: 495, scale: 0.82 },
    ],
  },
  4: {
    name: '荒漠遺蹟',
    edgeKind: 'dune',
    blockedPolys: [
      {
        kind: 'cliff',
        label: '高沙斷崖',
        pts: [
          [0, 0], [1255, 0], [1125, 172], [950, 302],
          [750, 372], [550, 402], [338, 492], [158, 572], [0, 632],
        ],
      },
      {
        kind: 'water',
        label: '綠洲湖泊',
        pts: [
          [1118, 735], [1232, 662], [1390, 652], [1575, 678],
          [1688, 755], [1658, 845], [1530, 878], [1380, 862],
          [1230, 878], [1106, 822],
        ],
      },
      {
        kind: 'cliff',
        label: '沙丘峭壁',
        pts: [
          [1162, 1280], [1380, 1094], [1642, 1008], [1920, 978], [1920, 1280],
        ],
      },
    ],
    blockedEllipses: [],
    edgeProps: [
      { kind: 'rocks', x: 1122, y: 715, scale: 0.78 },
      { kind: 'rocks', x: 1682, y: 768, scale: 0.8 },
      { kind: 'wall',  x: 545,  y: 416, scale: 0.78 },
    ],
  },
  5: {
    name: '暗影裂隙',
    edgeKind: 'abyss',
    blockedPolys: [
      {
        kind: 'cliff',
        label: '暗影峭壁',
        pts: [
          [0, 0], [1320, 0], [1208, 154], [968, 236],
          [658, 256], [348, 326], [148, 446], [0, 538],
        ],
      },
      {
        kind: 'cliff',
        label: '深淵岩壁',
        pts: [
          [1238, 1280], [1442, 1114], [1670, 950], [1820, 718],
          [1920, 550], [1920, 1280],
        ],
      },
    ],
    blockedEllipses: [],
    edgeProps: [
      { kind: 'rocks', x: 645,  y: 268, scale: 0.84 },
      { kind: 'rocks', x: 1650, y: 938, scale: 0.85 },
    ],
  },
  6: {
    name: '風暴天穹',
    edgeKind: 'sky',
    /* 像素級精測＋全面向內收緊 26px！令角色身體同腳底絕對唔可以穿模踏出石橋護欄或浮空島懸崖半步！ */
    walkablePolys: [
      // 主浮空石島安全內緣（全面比懸崖內縮 ~28px）
      [
        [228, 635], [225, 580], [306, 485], [296, 382],
        [392, 278], [528, 178], [678, 130], [928, 144],
        [1186, 102], [1458, 82], [1714, 94], [1810, 210],
        [1808, 346], [1772, 500], [1774, 646], [1708, 814],
        [1604, 952], [1406, 960], [1196, 934], [998, 1024],
        [850, 1014], [668, 954], [520, 888], [412, 818], [308, 740],
      ],
      // 西南浮空石橋精準安全通行道（嚴格收喺兩側石橋護欄內側！）
      [
        [40, 1184], [488, 836], [562, 892], [122, 1236], [40, 1236],
      ],
    ],
    blockedPolys: [],
    blockedEllipses: [],
    // 沿西南石橋兩側與浮島懸崖邊緣實體石柱／岩石護欄（睇得到嘅實體防線！）
    edgeProps: [
      { kind: 'rocks',  x: 118,  y: 1098, scale: 0.62 },
      { kind: 'rocks',  x: 282,  y: 1124, scale: 0.62 },
      { kind: 'rocks',  x: 264,  y: 982,  scale: 0.64 },
      { kind: 'rocks',  x: 432,  y: 1006, scale: 0.64 },
      { kind: 'rocks',  x: 235,  y: 595,  scale: 0.78 },
      { kind: 'rocks',  x: 995,  y: 1038, scale: 0.82 },
      { kind: 'rocks',  x: 1732, y: 808,  scale: 0.82 },
      { kind: 'rocks',  x: 1796, y: 495,  scale: 0.78 },
    ],
  },
};

export function getTerrainEdgeProps(tier) {
  return BIOME_TERRAIN[tier]?.edgeProps || [];
}

/* ---------- 幾何運算輔助 ---------- */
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

export function isPointWalkable(x, y, tier, pad = 0) {
  const t = BIOME_TERRAIN[tier];
  if (!t) return true;
  if (x < 52 + pad || x > WORLD_W - 52 - pad || y < 72 + pad || y > WORLD_H - 52 - pad) return false;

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

/* 嚴格平滑推回安全可通行陸地（內含額外安全內縮，確保角色腳底永唔穿出橋外或崖外！） */
export function constrainToTerrain(ent, entR = 16, tier = 1) {
  const t = BIOME_TERRAIN[tier];
  let hitKind = null;

  const minX = 56;
  const maxX = WORLD_W - 56;
  const minY = 74;
  const maxY = WORLD_H - 56;
  if (ent.x < minX) { ent.x = minX; hitKind = hitKind || 'edge'; }
  if (ent.x > maxX) { ent.x = maxX; hitKind = hitKind || 'edge'; }
  if (ent.y < minY) { ent.y = minY; hitKind = hitKind || 'edge'; }
  if (ent.y > maxY) { ent.y = maxY; hitKind = hitKind || 'edge'; }
  if (!t) return hitKind;

  /* 1. 可通行島嶼＋石橋嚴格約束 */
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
        ent.x = best.x + (dx / d) * 3.5;
        ent.y = best.y + (dy / d) * 3.5;
        hitKind = t.edgeKind || 'cliff';
      }
    }
  }

  /* 2. 阻擋多邊形（溪流／綠洲／山崖／熔岩谷） */
  const pad = entR * 0.85;
  for (const bp of t.blockedPolys || []) {
    const inside = pointInPoly(ent.x, ent.y, bp.pts);
    const closest = closestPointOnPolyEdges(ent.x, ent.y, bp.pts);
    if (!closest) continue;
    const dist = Math.sqrt(closest.distSq);
    if (inside) {
      const dx = closest.x - ent.x;
      const dy = closest.y - ent.y;
      const d = Math.hypot(dx, dy) || 1;
      ent.x = closest.x + (dx / d) * (pad + 3);
      ent.y = closest.y + (dy / d) * (pad + 3);
      hitKind = bp.kind || 'cliff';
    } else if (dist < pad) {
      const dx = ent.x - closest.x;
      const dy = ent.y - closest.y;
      const d = Math.hypot(dx, dy) || 1;
      ent.x = closest.x + (dx / d) * pad;
      ent.y = closest.y + (dy / d) * pad;
      hitKind = bp.kind || 'cliff';
    }
  }

  /* 3. 橢圓阻擋區（T3 寒霜冰淵裂洞） */
  for (const el of t.blockedEllipses || []) {
    const rx = el.rx + entR * 0.7;
    const ry = el.ry + entR * 0.7;
    const dx = ent.x - el.cx;
    const dy = ent.y - el.cy;
    const norm = Math.hypot(dx / rx, dy / ry);
    if (norm < 1) {
      const safeNorm = Math.max(0.001, norm);
      ent.x = el.cx + (dx / safeNorm) * 1.02;
      ent.y = el.cy + (dy / safeNorm) * 1.02;
      hitKind = el.kind || 'icehole';
    }
  }

  return hitKind;
}

/* 自然環境細節渲染（完全唔畫人工邊框虛線！只畫真實水面波光點、浮島雲霧飄移與深淵微光） */
export function renderTerrainAtmosphere(ctx, tier, t) {
  ctx.save();
  if (tier === 1) {
    // T1 溪水內嘅自然日光波紋（唔畫框線！）
    ctx.fillStyle = 'rgba(220, 248, 255, 0.36)';
    for (let i = 0; i < 14; i++) {
      const wx = 320 + ((i * 118 + t * 28) % 1540);
      const wy = 1140 + Math.sin(i * 1.9 + t * 1.6) * 28 + (wx > 1100 ? -24 : 18);
      ctx.beginPath();
      ctx.ellipse(wx, wy, 14 + (i % 3) * 5, 2.2, -0.08, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tier === 4) {
    // T4 綠洲湖面陽光碎波
    ctx.fillStyle = 'rgba(235, 250, 255, 0.34)';
    for (let i = 0; i < 8; i++) {
      const wx = 1220 + ((i * 58 + t * 14) % 380);
      const wy = 720 + (i % 4) * 28 + Math.sin(t * 2 + i) * 4;
      ctx.beginPath();
      ctx.ellipse(wx, wy, 11, 2.0, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tier === 6) {
    // T6 浮島外圍雲海緩慢飄動嘅柔光雲團（強化浮空高度感，絕無邊界虛線！）
    const cloudAnchors = [
      [140, 210], [180, 920], [520, 1160], [1220, 1160], [1760, 1080], [1840, 740], [380, 95],
    ];
    for (let i = 0; i < cloudAnchors.length; i++) {
      const [bx, by] = cloudAnchors[i];
      const cx = bx + Math.sin(t * 0.35 + i * 1.3) * 26;
      const cy = by + Math.cos(t * 0.28 + i) * 10;
      const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 88);
      g.addColorStop(0, 'rgba(218, 236, 255, 0.24)');
      g.addColorStop(1, 'rgba(218, 236, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 92, 46, 0, 0, Math.PI * 2);
      ctx.fill();
    }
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
    ctx.fillStyle = 'rgba(18, 30, 52, 0.58)';
    ctx.fillRect(rx, ry, rw, rh);
    ctx.fillStyle = 'rgba(180, 212, 245, 0.30)';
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
      ? 'rgba(56, 165, 235, 0.48)'
      : bp.kind === 'lava'
        ? 'rgba(245, 98, 32, 0.46)'
        : 'rgba(6, 8, 14, 0.66)';
    ctx.beginPath();
    bp.pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(sx(x), sy(y)) : ctx.lineTo(sx(x), sy(y))));
    ctx.closePath();
    ctx.fill();
  }

  for (const el of terr.blockedEllipses || []) {
    ctx.fillStyle = 'rgba(62, 198, 215, 0.48)';
    ctx.beginPath();
    ctx.ellipse(sx(el.cx), sy(el.cy), (el.rx / WORLD_W) * rw, (el.ry / WORLD_H) * rh, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

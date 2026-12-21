// 한강 야경 배경 (절차 생성, 고해상도 캔버스)
function rnd(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export type Theme = 'han' | 'rain' | 'winter';
export function nightCanvas(W = 2400, H = 1500, theme: Theme = 'han') {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!, r = rnd(7);
  const horizon = H * 0.58;
  // 하늘
  let g = c.createLinearGradient(0, 0, 0, horizon);
  const sky = theme === 'rain' ? ['#0c1220', '#18233a', '#2a3550', '#55607a'] : theme === 'winter' ? ['#050a1e', '#0f1a3e', '#23305e', '#6a5a8a'] : ['#070a24', '#1a1646', '#4a2a5e', '#b0577a'];
  g.addColorStop(0, sky[0]); g.addColorStop(0.45, sky[1]); g.addColorStop(0.78, sky[2]); g.addColorStop(1, sky[3]);
  c.fillStyle = g; c.fillRect(0, 0, W, horizon + 2);
  // 별
  for (let i = 0; i < (theme === 'rain' ? 0 : theme === 'winter' ? 200 : 420); i++) {
    const x = r() * W, y = r() * horizon * 0.7, s = r() < 0.06 ? 1.8 : 0.9;
    c.fillStyle = `rgba(255,${230 + r() * 25},${220 + r() * 35},${0.25 + r() * 0.6})`; c.beginPath(); c.arc(x, y, s, 0, 7); c.fill();
  }
  // 달 + 헤일로
  const mx = W * 0.78, my = theme === 'han' ? H * 0.16 : -9999;
  g = c.createRadialGradient(mx, my, 0, mx, my, 260); g.addColorStop(0, 'rgba(255,236,220,0.35)'); g.addColorStop(1, 'rgba(255,236,220,0)');
  c.fillStyle = g; c.fillRect(mx - 260, my - 260, 520, 520);
  g = c.createRadialGradient(mx - 10, my - 10, 4, mx, my, 46); g.addColorStop(0, '#fffaf0'); g.addColorStop(1, '#f3dcc8');
  c.fillStyle = g; c.beginPath(); c.arc(mx, my, 44, 0, 7); c.fill();
  // 지평선 도시 광채
  g = c.createLinearGradient(0, horizon - 220, 0, horizon + 40); g.addColorStop(0, 'rgba(255,140,120,0)'); g.addColorStop(1, 'rgba(255,150,120,0.35)');
  c.fillStyle = g; c.fillRect(0, horizon - 220, W, 260);
  // 빌딩 스카이라인 (원경 → 근경)
  const layers = [
    { base: horizon + 4, hMin: 40, hMax: 170, col: '#2a2148', win: 0.18, wmax: 90 },
    { base: horizon + 8, hMin: 60, hMax: 300, col: '#1a1534', win: 0.32, wmax: 120 },
    { base: horizon + 12, hMin: 30, hMax: 140, col: '#120f26', win: 0.4, wmax: 160 },
  ];
  for (const L of layers) {
    let x = -20;
    while (x < W + 20) {
      const w = 40 + r() * L.wmax, h = L.hMin + Math.pow(r(), 1.6) * (L.hMax - L.hMin);
      c.fillStyle = L.col; c.fillRect(x, L.base - h, w, h);
      if (r() < 0.25) { c.fillRect(x + w * 0.4, L.base - h - 30, 3, 30); c.fillStyle = 'rgba(255,80,80,0.9)'; c.fillRect(x + w * 0.4 - 1, L.base - h - 32, 5, 4); }
      for (let wy = L.base - h + 8; wy < L.base - 6; wy += 9) for (let wx = x + 5; wx < x + w - 5; wx += 8) {
        if (r() < L.win) { const warm = r() < 0.75; c.fillStyle = warm ? `rgba(255,${200 + r() * 40},${130 + r() * 60},${0.35 + r() * 0.5})` : `rgba(170,210,255,${0.3 + r() * 0.4})`; c.fillRect(wx, wy, 4, 5); }
      }
      x += w + r() * 6;
    }
  }
  // 강
  g = c.createLinearGradient(0, horizon, 0, H); g.addColorStop(0, '#2a1b3e'); g.addColorStop(0.3, '#120e28'); g.addColorStop(1, '#060512');
  c.fillStyle = g; c.fillRect(0, horizon + 10, W, H - horizon);
  // 다리
  const by = horizon - 4;
  c.fillStyle = '#0c0a1c'; c.fillRect(0, by, W, 14);
  for (let x = 60; x < W; x += 220) {
    c.fillStyle = '#0c0a1c'; c.fillRect(x - 4, by + 14, 8, 50);
    c.strokeStyle = 'rgba(120,220,255,0.55)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 110, by); c.quadraticCurveTo(x, by - 70, x + 110, by); c.stroke();
  }
  // 다리 조명 + 수면 반사
  const lamps: [number, number, string][] = [];
  for (let x = 20; x < W; x += 46) lamps.push([x, by + 2, r() < 0.8 ? '255,214,150' : '140,220,255']);
  for (const [x, y, col] of lamps) {
    g = c.createRadialGradient(x, y, 0, x, y, 16); g.addColorStop(0, `rgba(${col},0.95)`); g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g; c.fillRect(x - 16, y - 16, 32, 32);
    for (let k = 0; k < 26; k++) {
      const ry = horizon + 18 + k * 9 + r() * 4, wob = (r() - 0.5) * (4 + k * 0.8), ww = 2 + r() * 6;
      c.fillStyle = `rgba(${col},${0.32 * (1 - k / 26)})`; c.fillRect(x + wob - ww / 2, ry, ww, 2);
    }
  }
  // 건물 반사 (흐릿한 줄)
  for (let i = 0; i < 260; i++) {
    const x = r() * W, y = horizon + 20 + r() * (H - horizon) * 0.5, w = 10 + r() * 40;
    c.fillStyle = `rgba(255,${180 + r() * 50},${150 + r() * 60},${0.04 + r() * 0.07})`; c.fillRect(x, y, w, 1.5);
  }
  // 근경 난간 (하단)
  g = c.createLinearGradient(0, H * 0.86, 0, H); g.addColorStop(0, 'rgba(5,4,12,0)'); g.addColorStop(1, 'rgba(5,4,12,0.9)');
  c.fillStyle = g; c.fillRect(0, H * 0.86, W, H * 0.14);
  if (theme === 'rain') {
    // 비 안개 + 젖은 바닥 반사
    g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(120,140,170,0.18)'); g.addColorStop(0.6, 'rgba(120,140,170,0.28)'); g.addColorStop(1, 'rgba(40,50,70,0.2)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 160; i++) { const x = r() * W, w = 2 + r() * 5, col = r() < 0.6 ? '255,200,140' : r() < 0.5 ? '255,120,150' : '140,200,255'; const gg = c.createLinearGradient(0, horizon + 20, 0, H); gg.addColorStop(0, `rgba(${col},0.22)`); gg.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gg; c.fillRect(x, horizon + 20, w, H - horizon); }
  }
  if (theme === 'winter') {
    // 눈 덮인 바닥
    g = c.createLinearGradient(0, H * 0.78, 0, H); g.addColorStop(0, 'rgba(200,215,255,0)'); g.addColorStop(0.35, 'rgba(200,215,255,0.35)'); g.addColorStop(1, 'rgba(230,236,255,0.55)');
    c.fillStyle = g; c.fillRect(0, H * 0.78, W, H * 0.22);
    // 전구 줄 장식
    for (let row = 0; row < 4; row++) {
      const y0 = H * (0.05 + row * 0.09), sag = 60 + row * 20;
      for (let x = -40; x < W + 40; x += 300) {
        c.strokeStyle = 'rgba(20,16,30,0.7)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y0); c.quadraticCurveTo(x + 150, y0 + sag, x + 300, y0); c.stroke();
        for (let k = 0; k <= 14; k++) {
          const u = k / 14, bx = x + u * 300, by = y0 + 2 * sag * u * (1 - u) * 1;
          const col = r() < 0.7 ? '255,210,140' : r() < 0.5 ? '255,140,170' : '170,220,255';
          const rg = c.createRadialGradient(bx, by, 0, bx, by, 18); rg.addColorStop(0, `rgba(${col},0.95)`); rg.addColorStop(1, `rgba(${col},0)`);
          c.fillStyle = rg; c.fillRect(bx - 18, by - 18, 36, 36);
        }
      }
    }
    // 큰 트리
    const tx = W * 0.22, ty = horizon - 380;
    c.fillStyle = '#0a1a20'; c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx - 190, horizon + 20); c.lineTo(tx + 190, horizon + 20); c.closePath(); c.fill();
    for (let i = 0; i < 140; i++) {
      const v = r(), y = ty + v * 400, hw = v * 185, x = tx + (r() * 2 - 1) * hw;
      const col = r() < 0.6 ? '255,214,150' : '255,150,180';
      const rg = c.createRadialGradient(x, y, 0, x, y, 12); rg.addColorStop(0, `rgba(${col},0.95)`); rg.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = rg; c.fillRect(x - 12, y - 12, 24, 24);
    }
    const sg = c.createRadialGradient(tx, ty, 0, tx, ty, 40); sg.addColorStop(0, 'rgba(255,240,200,1)'); sg.addColorStop(1, 'rgba(255,240,200,0)'); c.fillStyle = sg; c.fillRect(tx - 40, ty - 40, 80, 80);
  }
  return cv;
}

export function bokehCanvas(size = 128) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const c = cv.getContext('2d')!, h = size / 2;
  const g = c.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.72, 'rgba(255,255,255,0.62)'); g.addColorStop(0.86, 'rgba(255,255,255,0.9)'); g.addColorStop(0.94, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, size, size);
  return cv;
}
export function softCanvas(size = 256, a = 1) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const c = cv.getContext('2d')!, h = size / 2, g = c.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.4, `rgba(255,255,255,${a * 0.45})`); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, size, size); return cv;
}
export function vignetteCanvas(W = 1024, H = 1024) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!, g = c.createRadialGradient(W / 2, H * 0.45, W * 0.22, W / 2, H / 2, W * 0.75);
  g.addColorStop(0, 'rgba(6,3,16,0)'); g.addColorStop(0.65, 'rgba(6,3,16,0.35)'); g.addColorStop(1, 'rgba(6,3,16,0.88)');
  c.fillStyle = g; c.fillRect(0, 0, W, H); return cv;
}
export function heartCanvas(size = 64) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const c = cv.getContext('2d')!, s = size / 24;
  c.scale(s, s); c.fillStyle = '#fff';
  c.fill(new Path2D('M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3 4.5 6.6 4.5c2.1 0 3.8 1.2 5.4 3.1 1.6-1.9 3.3-3.1 5.4-3.1 3.6 0 5.7 3.7 4.2 7.2C19.5 16.4 12 21 12 21z'));
  return cv;
}

// 1인칭 시점의 손 (손등 + 소매) — 서린 원화와 비슷한 셀 셰이딩 스타일
export function handCanvas() {
  const W = 512, H = 640, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  // ── 1) 실루엣 마스크 (손가락·손등·엄지를 하나로) ──
  const fingerPath = (bx: number, by: number, ang: number, len: number, w0: number, w1: number, bend: number) => {
    // bx,by: 손가락 뿌리 중심, ang: 위쪽 기준 각도, bend: 끝이 손바닥 쪽으로 살짝 휨
    const dx = Math.sin(ang), dy = -Math.cos(ang), nx = -dy, ny = dx;
    const tx = bx + dx * len + nx * bend, ty = by + dy * len + ny * bend;
    const m1x = bx + dx * len * 0.45 + nx * bend * 0.15, m1y = by + dy * len * 0.45 + ny * bend * 0.15;
    const p = new Path2D();
    const wm = (w0 + w1) / 2 * 1.02;
    p.moveTo(bx - nx * w0, by - ny * w0);
    p.bezierCurveTo(m1x - nx * wm, m1y - ny * wm, tx - nx * w1 * 1.05 - dx * w1 * 1.2, ty - ny * w1 * 1.05 - dy * w1 * 1.2, tx - nx * w1 * 0.75 - dx * w1 * 0.25, ty - ny * w1 * 0.75 - dy * w1 * 0.25);
    p.quadraticCurveTo(tx + dx * w1 * 0.55, ty + dy * w1 * 0.55, tx + nx * w1 * 0.75 - dx * w1 * 0.25, ty + ny * w1 * 0.75 - dy * w1 * 0.25);
    p.bezierCurveTo(tx + nx * w1 * 1.05 - dx * w1 * 1.2, ty + ny * w1 * 1.05 - dy * w1 * 1.2, m1x + nx * wm, m1y + ny * wm, bx + nx * w0, by + ny * w0);
    p.closePath();
    return { p, tx, ty, dx, dy, nx, ny, bx, by, len, w1, w0 };
  };
  // 오른손 손등 (엄지는 왼쪽), 자연스럽게 살짝 벌어진 손가락
  const F = [
    fingerPath(314, 330, 0.13, 116, 16, 11.5, 12),  // 새끼
    fingerPath(282, 314, 0.05, 152, 17.5, 12.5, 13),// 약지
    fingerPath(248, 308, -0.01, 168, 18, 13, 11),   // 중지
    fingerPath(213, 316, -0.07, 150, 17.5, 12.5, 8),// 검지
  ];
  const thumb = fingerPath(204, 448, -0.62, 108, 21, 13.5, -12);
  const back = new Path2D();
  back.moveTo(198, 322);
  back.bezierCurveTo(230, 300, 292, 300, 330, 334);
  back.bezierCurveTo(338, 380, 332, 430, 314, 474);
  back.lineTo(312, 640); back.lineTo(214, 640); back.lineTo(212, 478);
  back.bezierCurveTo(198, 450, 190, 410, 192, 378);
  back.bezierCurveTo(193, 352, 194, 336, 198, 322);
  back.closePath();
  const shapes = [thumb.p, back, ...F.map(f => f.p)];
  const mask = document.createElement('canvas'); mask.width = W; mask.height = H;
  const m = mask.getContext('2d')!; m.fillStyle = '#000'; shapes.forEach(s => m.fill(s));
  // ── 2) 외곽선: 마스크를 여러 방향으로 살짝 밀어 그린 뒤 위에 피부를 채움 ──
  const tint = (col: string) => { const t = document.createElement('canvas'); t.width = W; t.height = H; const x = t.getContext('2d')!; x.drawImage(mask, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, W, H); return t; };
  const line = tint('rgba(150,88,80,0.95)');
  for (let a = 0; a < 16; a++) { const r = 3.2; c.drawImage(line, Math.cos(a / 16 * Math.PI * 2) * r, Math.sin(a / 16 * Math.PI * 2) * r); }
  // 피부 기본색 + 빛(왼쪽 위에서)
  const skin = document.createElement('canvas'); skin.width = W; skin.height = H;
  const k = skin.getContext('2d')!;
  let g = k.createLinearGradient(150, 150, 380, 560); g.addColorStop(0, '#fbe0d0'); g.addColorStop(0.45, '#f2c4ae'); g.addColorStop(1, '#e2a68e');
  k.fillStyle = g; k.fillRect(0, 0, W, H);
  // 둥근 입체감: 실루엣 안쪽 가장자리를 부드럽게 어둡게 (빛은 왼쪽 위) — 이음새 없이 한 덩어리로
  { const inv = document.createElement('canvas'); inv.width = W; inv.height = H; const v = inv.getContext('2d')!;
    v.fillStyle = 'rgba(196,112,96,1)'; v.fillRect(0, 0, W, H); v.globalCompositeOperation = 'destination-out'; v.drawImage(mask, 0, 0);
    k.globalAlpha = 0.07;
    for (let r = 3; r <= 15; r += 3) for (let a = 0; a < 12; a++) { const an = a / 12 * Math.PI * 2; k.drawImage(inv, Math.cos(an) * r - 3, Math.sin(an) * r - 3); }
    k.globalAlpha = 1; }
  // 손가락 사이 그림자 (겹침 깊이감)
  for (let i = 0; i < F.length - 1; i++) {
    const a = F[i], b = F[i + 1];
    k.save(); k.clip(b.p);
    k.lineWidth = 10; k.strokeStyle = 'rgba(214,140,122,0.35)';
    k.beginPath(); k.moveTo(a.bx - a.nx * a.w0, a.by - a.ny * a.w0); k.lineTo(a.bx - a.nx * a.w0 + a.dx * a.len * 0.75, a.by - a.ny * a.w0 + a.dy * a.len * 0.75); k.stroke();
    k.restore();
  }
  // 손등 뼈 살짝, 마디 하이라이트
  k.lineCap = 'round';
  for (const f of F) {
    k.strokeStyle = 'rgba(255,240,232,0.5)'; k.lineWidth = 3.5;
    k.beginPath(); k.moveTo(f.bx - f.nx * f.w0 * 0.35 + f.dx * 26, f.by - f.ny * f.w0 * 0.35 + f.dy * 26);
    k.lineTo(f.bx - f.nx * f.w1 * 0.3 + f.dx * f.len * 0.8, f.by - f.ny * f.w1 * 0.3 + f.dy * f.len * 0.8); k.stroke();
    // 마디 주름 (아주 옅게)
    for (const q of [0.38, 0.68]) {
      const px = f.bx + f.dx * f.len * q, py = f.by + f.dy * f.len * q, ww = f.w0 + (f.w1 - f.w0) * q;
      k.strokeStyle = 'rgba(205,130,115,0.35)'; k.lineWidth = 1.6;
      k.beginPath(); k.moveTo(px - f.nx * ww * 0.35, py - f.ny * ww * 0.35); k.quadraticCurveTo(px + f.dx * 3, py + f.dy * 3, px + f.nx * ww * 0.15, py + f.ny * ww * 0.15); k.stroke();
    }
    // 손톱
    const nxp = f.tx - f.dx * f.w1 * 0.95, nyp = f.ty - f.dy * f.w1 * 0.95, ang = Math.atan2(f.dy, f.dx);
    k.save(); k.translate(nxp, nyp); k.rotate(ang);
    k.beginPath(); k.ellipse(0, 0, f.w1 * 0.95, f.w1 * 0.55, 0, 0, Math.PI * 2);
    k.fillStyle = 'rgba(255,226,222,0.95)'; k.fill(); k.lineWidth = 1.2; k.strokeStyle = 'rgba(214,150,140,0.7)'; k.stroke();
    k.beginPath(); k.ellipse(-f.w1 * 0.2, -f.w1 * 0.15, f.w1 * 0.4, f.w1 * 0.14, 0, 0, Math.PI * 2); k.fillStyle = 'rgba(255,255,255,0.8)'; k.fill();
    k.restore();
  }
  // 손등 힘줄 아주 옅게 + 큰 하이라이트
  k.strokeStyle = 'rgba(214,150,135,0.12)'; k.lineWidth = 2;
  for (const f of F.slice(1, 4)) { k.beginPath(); k.moveTo(f.bx + f.dx * 8, f.by + f.dy * 8); k.quadraticCurveTo(f.bx - f.dx * 40, f.by + 60, 262 + (f.bx - 262) * 0.35, 460); k.stroke(); }
  g = k.createRadialGradient(236, 360, 4, 236, 360, 80); g.addColorStop(0, 'rgba(255,240,232,0.35)'); g.addColorStop(1, 'rgba(255,240,232,0)');
  k.fillStyle = g; k.fillRect(0, 0, W, H);
  // 손끝·관절 홍조
  for (const f of F.concat([thumb])) { const rg = k.createRadialGradient(f.tx, f.ty, 0, f.tx, f.ty, f.w1 * 2.2); rg.addColorStop(0, 'rgba(255,150,150,0.28)'); rg.addColorStop(1, 'rgba(255,150,150,0)'); k.fillStyle = rg; k.fillRect(0, 0, W, H); }
  // 마스크로 피부 오려내기
  k.globalCompositeOperation = 'destination-in'; k.drawImage(mask, 0, 0);
  c.drawImage(skin, 0, 0);
  // 손가락 경계선 (안쪽 선, 가늘게)
  c.lineCap = 'round'; c.strokeStyle = 'rgba(150,88,80,0.8)'; c.lineWidth = 2.2;
  for (const f of F.slice(0, 3)) { c.beginPath(); c.moveTo(f.bx - f.nx * f.w0 + f.dx * 18, f.by - f.ny * f.w0 + f.dy * 18); c.bezierCurveTo(f.bx - f.nx * f.w0 * 1.02 + f.dx * f.len * 0.4, f.by - f.ny * f.w0 * 1.02 + f.dy * f.len * 0.4, f.tx - f.nx * f.w1 * 1.0 - f.dx * f.w1 * 2.2, f.ty - f.ny * f.w1 - f.dy * f.w1 * 2.2, f.tx - f.nx * f.w1 * 0.8 - f.dx * f.w1 * 0.6, f.ty - f.ny * f.w1 * 0.8 - f.dy * f.w1 * 0.6); c.stroke(); }
  // 엄지 경계
  c.beginPath(); c.moveTo(thumb.bx + thumb.nx * thumb.w0 * 0.6 + thumb.dx * 30, thumb.by + thumb.ny * thumb.w0 * 0.6 + thumb.dy * 30); c.quadraticCurveTo(thumb.bx + thumb.dx * 70 + thumb.nx * 16, thumb.by + thumb.dy * 70 + thumb.ny * 16, thumb.tx + thumb.nx * thumb.w1 * 0.7, thumb.ty + thumb.ny * thumb.w1 * 0.7); c.globalAlpha = 0.5; c.stroke(); c.globalAlpha = 1;
  // ── 3) 소매: 흰 셔츠 커프 + 남색 재킷 ──
  const cuff = new Path2D(); cuff.moveTo(200, 500); cuff.quadraticCurveTo(262, 486, 326, 502); cuff.lineTo(332, 546); cuff.quadraticCurveTo(262, 530, 194, 546); cuff.closePath();
  const jacket = new Path2D(); jacket.moveTo(182, 540); jacket.quadraticCurveTo(262, 522, 344, 542); jacket.lineTo(366, 640); jacket.lineTo(160, 640); jacket.closePath();
  c.lineWidth = 3; c.strokeStyle = 'rgba(70,52,70,0.95)';
  g = c.createLinearGradient(190, 0, 334, 0); g.addColorStop(0, '#f6f7fb'); g.addColorStop(0.7, '#e6e8f0'); g.addColorStop(1, '#cfd3e0');
  c.fillStyle = g; c.fill(cuff); c.stroke(cuff);
  g = c.createLinearGradient(160, 0, 362, 0); g.addColorStop(0, '#2a2f44'); g.addColorStop(0.45, '#3d4460'); g.addColorStop(1, '#1d2132');
  c.fillStyle = g; c.fill(jacket); c.stroke(jacket);
  c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 4; c.beginPath(); c.moveTo(196, 552); c.quadraticCurveTo(250, 540, 300, 546); c.stroke();
  return cv;
}
// 닿는 순간의 물결 링
export function ringCanvas(size = 128) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const c = cv.getContext('2d')!, h = size / 2;
  const g = c.createRadialGradient(h, h, h * 0.55, h, h, h);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, size, size); return cv;
}

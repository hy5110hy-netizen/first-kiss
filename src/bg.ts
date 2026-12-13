// 한강 야경 배경 (절차 생성, 고해상도 캔버스)
function rnd(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function nightCanvas(W = 2400, H = 1500) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!, r = rnd(7);
  const horizon = H * 0.58;
  // 하늘
  let g = c.createLinearGradient(0, 0, 0, horizon);
  g.addColorStop(0, '#070a24'); g.addColorStop(0.45, '#1a1646'); g.addColorStop(0.78, '#4a2a5e'); g.addColorStop(1, '#b0577a');
  c.fillStyle = g; c.fillRect(0, 0, W, horizon + 2);
  // 별
  for (let i = 0; i < 420; i++) {
    const x = r() * W, y = r() * horizon * 0.7, s = r() < 0.06 ? 1.8 : 0.9;
    c.fillStyle = `rgba(255,${230 + r() * 25},${220 + r() * 35},${0.25 + r() * 0.6})`; c.beginPath(); c.arc(x, y, s, 0, 7); c.fill();
  }
  // 달 + 헤일로
  const mx = W * 0.78, my = H * 0.16;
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

// 1인칭 시점의 손 (손등 + 소매) — 하루 원화와 비슷한 셀 셰이딩 스타일
export function handCanvas() {
  const W = 512, H = 640, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  const OUT = '#5a2f30', SKIN = '#f8dccb', SH = '#e8b9a6', HI = 'rgba(255,246,240,0.9)';
  c.lineJoin = 'round'; c.lineCap = 'round';
  // 소매
  c.beginPath(); c.moveTo(150, 640); c.lineTo(172, 470); c.quadraticCurveTo(255, 448, 336, 468); c.lineTo(362, 640); c.closePath();
  let g = c.createLinearGradient(150, 0, 362, 0); g.addColorStop(0, '#262a36'); g.addColorStop(0.55, '#454b5c'); g.addColorStop(1, '#1f222d');
  c.fillStyle = g; c.fill(); c.lineWidth = 6; c.strokeStyle = '#1a1420'; c.stroke();
  c.beginPath(); c.moveTo(170, 486); c.quadraticCurveTo(255, 462, 340, 484); c.lineWidth = 13; c.strokeStyle = '#eef0f6'; c.stroke();
  // 손가락: 가늘어지고 살짝 굽은 모양
  const finger = (bx: number, by: number, ang: number, len: number, w0: number, w1: number, bend: number) => {
    const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
    const tx = bx + dx * len + nx * bend, ty = by + dy * len + ny * bend;
    const mx = bx + dx * len * 0.55 + nx * bend * 0.2, my = by + dy * len * 0.55 + ny * bend * 0.2;
    const path = new Path2D();
    path.moveTo(bx - nx * w0, by - ny * w0);
    path.quadraticCurveTo(mx - nx * (w0 + w1) * 0.55, my - ny * (w0 + w1) * 0.55, tx - nx * w1, ty - ny * w1);
    path.arc(tx, ty, w1, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
    path.quadraticCurveTo(mx + nx * (w0 + w1) * 0.55, my + ny * (w0 + w1) * 0.55, bx + nx * w0, by + ny * w0);
    path.closePath();
    const fg = c.createLinearGradient(bx - nx * w0, by - ny * w0, bx + nx * w0, by + ny * w0);
    fg.addColorStop(0, '#fbe6da'); fg.addColorStop(0.6, SKIN); fg.addColorStop(1, SH);
    c.lineWidth = 8; c.strokeStyle = OUT; c.stroke(path); c.fillStyle = fg; c.fill(path);
    // 하이라이트, 마디 주름
    c.beginPath(); c.moveTo(bx - nx * w0 * 0.45 + dx * 20, by - ny * w0 * 0.45 + dy * 20); c.quadraticCurveTo(mx - nx * w1 * 0.6, my - ny * w1 * 0.6, tx - nx * w1 * 0.5 - dx * 18, ty - ny * w1 * 0.5 - dy * 18);
    c.lineWidth = 4; c.strokeStyle = HI; c.stroke();
    for (const k of [0.42, 0.72]) { const px = bx + dx * len * k + nx * bend * k * k, py = by + dy * len * k + ny * bend * k * k, ww = w0 + (w1 - w0) * k; c.beginPath(); c.moveTo(px - nx * ww * 0.4, py - ny * ww * 0.4); c.lineTo(px + nx * ww * 0.2, py + ny * ww * 0.2); c.lineWidth = 2.5; c.strokeStyle = 'rgba(190,120,105,0.55)'; c.stroke(); }
    // 손톱
    const na = Math.atan2(ty - my, tx - mx);
    c.beginPath(); c.ellipse(tx - Math.cos(na) * w1 * 0.55, ty - Math.sin(na) * w1 * 0.55, w1 * 0.62, w1 * 0.85, na + Math.PI / 2, 0, Math.PI * 2);
    c.fillStyle = '#ffe9e4'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#e2a99a'; c.stroke();
  };
  const A = -Math.PI / 2;
  finger(332, 322, A + 0.2, 150, 21, 15, 14);    // 새끼
  finger(298, 302, A + 0.08, 198, 24, 17, 14);   // 약지
  finger(258, 294, A - 0.02, 214, 25, 18, 12);   // 중지
  finger(218, 302, A - 0.12, 194, 24, 17, 8);    // 검지
  // 엄지
  finger(192, 408, A - 0.78, 140, 30, 21, -14);
  // 손등
  const palm = new Path2D();
  palm.moveTo(188, 300); palm.quadraticCurveTo(262, 272, 350, 310); palm.quadraticCurveTo(366, 390, 336, 470); palm.quadraticCurveTo(255, 486, 172, 472); palm.quadraticCurveTo(152, 380, 188, 300); palm.closePath();
  g = c.createLinearGradient(170, 290, 360, 470); g.addColorStop(0, '#fbe4d6'); g.addColorStop(0.55, SKIN); g.addColorStop(1, SH);
  c.lineWidth = 8; c.strokeStyle = OUT; c.stroke(palm); c.fillStyle = g; c.fill(palm);
  // 손가락 뿌리 덮기(외곽선 이음새 제거) + 마디
  c.save(); c.clip(palm);
  c.lineWidth = 3; c.strokeStyle = 'rgba(200,138,118,0.6)';
  for (const [x, y] of [[216, 314], [258, 306], [300, 312], [334, 330]]) { c.beginPath(); c.arc(x, y + 6, 11, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }
  c.lineWidth = 2.5; c.strokeStyle = 'rgba(200,138,118,0.4)';
  c.beginPath(); c.moveTo(238, 336); c.quadraticCurveTo(232, 400, 226, 458); c.moveTo(286, 338); c.quadraticCurveTo(290, 400, 296, 458); c.stroke();
  c.beginPath(); c.moveTo(196, 320); c.quadraticCurveTo(250, 300, 300, 318); c.lineWidth = 10; c.strokeStyle = 'rgba(255,245,238,0.45)'; c.stroke();
  c.restore();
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

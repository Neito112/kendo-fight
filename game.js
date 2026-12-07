'use strict';
/* ============================================================
   KENDO FIGHT — Đấu kiếm Nhật (Ippon Shōbu)
   Vanilla JS + Canvas 2D. Không dependency, không file ngoài.
   Luật: FIK Regulations of Kendo Shiai and Shinpan (2023).
   ============================================================ */

// ---------- Helpers ----------
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const lerp = (a, b, t) => a + (b - a) * t;
const fmtTime = s => {
  s = Math.max(0, Math.ceil(s));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

// ---------- Canvas ----------
const canvas = $('game');
const ctx = canvas.getContext('2d');
const W = 960, H = 540;
const FLOOR_Y = 452;
const COURT_L = 70, COURT_R = 890;
const START_DIST = 260;

// ---------- Audio (WebAudio tổng hợp, không file ngoài) ----------
const AudioSys = {
  ctx: null, muted: localStorage.getItem('kf-muted') === '1',
  ensure() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  },
  noiseBuf(dur) {
    const c = this.ctx, buf = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  },
  play(fn) { if (this.muted) return; const c = this.ensure(); if (!c) return; try { fn(c); } catch (e) {} },
  // Tiếng shinai "chát" — noise burst + bandpass
  snap(vol = 1) {
    this.play(c => {
      const t = c.currentTime;
      const src = c.createBufferSource(); src.buffer = this.noiseBuf(0.09);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 1.2;
      const g = c.createGain();
      g.gain.setValueAtTime(0.9 * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      src.connect(bp); bp.connect(g); g.connect(c.destination); src.start(t); src.stop(t + 0.1);
      const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(1900, t);
      o.frequency.exponentialRampToValueAtTime(500, t + 0.06);
      const g2 = c.createGain(); g2.gain.setValueAtTime(0.25 * vol, t);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      o.connect(g2); g2.connect(c.destination); o.start(t); o.stop(t + 0.08);
    });
  },
  // Tiếng kim loại khi đỡ trúng — clang
  clang(vol = 1) {
    this.play(c => {
      const t = c.currentTime;
      [1244, 1866, 2490].forEach((f, i) => {
        const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
        const g = c.createGain(); g.gain.setValueAtTime(0.22 * vol / (i + 1), t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.3);
      });
    });
  },
  // Kiai — tiếng hét tổng hợp (sawtooth + noise, pitch rơi)
  kiai(vol = 1) {
    this.play(c => {
      const t = c.currentTime;
      const o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(95, t + 0.28);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5 * vol, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(lp); lp.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.32);
      const src = c.createBufferSource(); src.buffer = this.noiseBuf(0.25);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
      const g2 = c.createGain(); g2.gain.setValueAtTime(0.3 * vol, t);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      src.connect(bp); bp.connect(g2); g2.connect(c.destination); src.start(t); src.stop(t + 0.26);
    });
  },
  // Trống taiko khi ippon
  taiko(vol = 1) {
    this.play(c => {
      const t = c.currentTime;
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.45);
      const g = c.createGain(); g.gain.setValueAtTime(0.9 * vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.52);
      const src = c.createBufferSource(); src.buffer = this.noiseBuf(0.08);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
      const g2 = c.createGain(); g2.gain.setValueAtTime(0.5 * vol, t);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      src.connect(lp); lp.connect(g2); g2.connect(c.destination); src.start(t); src.stop(t + 0.1);
    });
  },
  // Bước chân fumikomi
  step(vol = 1) {
    this.play(c => {
      const t = c.currentTime;
      const src = c.createBufferSource(); src.buffer = this.noiseBuf(0.07);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
      const g = c.createGain(); g.gain.setValueAtTime(0.4 * vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      src.connect(lp); lp.connect(g); g.connect(c.destination); src.start(t); src.stop(t + 0.08);
    });
  },
  // Gió vút khi vung kiếm / feint
  whoosh(vol = 1) {
    this.play(c => {
      const t = c.currentTime;
      const src = c.createBufferSource(); src.buffer = this.noiseBuf(0.22);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.5;
      bp.frequency.setValueAtTime(400, t); bp.frequency.exponentialRampToValueAtTime(1600, t + 0.2);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35 * vol, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      src.connect(bp); bp.connect(g); g.connect(c.destination); src.start(t); src.stop(t + 0.24);
    });
  },
  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('kf-muted', this.muted ? '1' : '0');
    $('btn-mute').textContent = this.muted ? '🔇' : '🔊';
    return this.muted;
  }
};

// ---------- Constants ----------
const STRIKES = {
  men:   { name: 'Men',   kanji: '面',  range: 300, windup: 0.32, recover: 0.50, cost: 12, hit: 0.55, label: 'Men' },
  kote:  { name: 'Kote',  kanji: '小手', range: 230, windup: 0.22, recover: 0.35, cost: 8,  hit: 0.50, label: 'Kote' },
  do:    { name: 'Do',    kanji: '胴',  range: 250, windup: 0.38, recover: 0.55, cost: 14, hit: 0.45, label: 'Do' },
  tsuki: { name: 'Tsuki', kanji: '突き', range: 170, windup: 0.26, recover: 0.40, cost: 10, hit: 0.35, label: 'Tsuki' }
};
// Góc kiếm (rad, so với hướng tiến; âm = giơ lên, dương = bổ xuống)
const SWORD = {
  chudan: -0.14, raised: -1.95,
  men: 0.55, kote: 0.18, do: 0.38, tsuki: -0.02, parry: -1.35
};
const RANKS = [
  { name: '9 Kyu', reaction: 0.55, aggression: 0.35, parry: 0.15, feint: 0.00, seme: 0.15, punish: 0.30, speed: 0.90 },
  { name: '5 Kyu', reaction: 0.42, aggression: 0.45, parry: 0.30, feint: 0.08, seme: 0.30, punish: 0.50, speed: 0.95 },
  { name: '1 Kyu', reaction: 0.32, aggression: 0.55, parry: 0.45, feint: 0.20, seme: 0.45, punish: 0.65, speed: 1.00 },
  { name: '1 Dan', reaction: 0.24, aggression: 0.65, parry: 0.55, feint: 0.30, seme: 0.55, punish: 0.80, speed: 1.05 },
  { name: '3 Dan', reaction: 0.17, aggression: 0.75, parry: 0.65, feint: 0.40, seme: 0.65, punish: 0.90, speed: 1.10 }
];
const AI_NAMES = ['Black Dragon', 'White Crane', 'Iron Tiger', 'Silent Wolf', 'Golden Phoenix'];
const MATCH_TIME = 180, ENCHO_TIME = 60;

// ---------- Game state ----------
const G = {
  mode: 'menu',            // menu | rei | fight | ippon | over | paused | training
  matchMode: 'friendly',   // friendly | training | 2p
  phase: 'menu',           // sub-state inside a match: rei | hajime | fight | ippon
  time: MATCH_TIME,
  encho: false,
  paused: false,
  rankIdx: parseInt(localStorage.getItem('kf-rank') || '0', 10),
  wins: parseInt(localStorage.getItem('kf-wins') || '0', 10),
  ipponLog: [],
  bannerTimer: null,
  timeSec: 0,
  trainingHits: 0,
  trainingTotal: 0
};
G.rankIdx = clamp(G.rankIdx, 0, RANKS.length - 1);

function makeFighter(cfg) {
  return Object.assign({
    x: 0, dir: 1, vx: 0,
    state: 'idle', stateT: 0, stateDur: 0,
    strike: null,            // {type, windup, isCounter, isDebana, feintBait}
    stamina: 100, composure: 100, semeGauge: 0,
    score: 0, hansoku: 0, jogaiCd: 0,
    kamae: 'chudan',
    parryActive: 0, parryCd: 0, counterT: 0,
    kuzushiT: 0, sukiT: 0, semeHoldT: 0, semeDealt: 0,
    feintBonusT: 0, feintBait: null, lastFeint: null,
    guardTarget: null, guardT: 0,
    fumikomiT: 0, dashT: 0, dashDir: 0,
    kiaiCd: 0, moveDir: 0,
    hitFlash: 0, animSeed: Math.random() * 10,
    isAI: false, ai: null,
    whiffPunishable: false
  }, cfg);
}

let P1 = makeFighter({ name: 'Bạn', color: '#2b3a8f', trim: '#7fa0ff', dir: 1 });
let P2 = makeFighter({ name: 'Black Dragon', color: '#4a4a52', trim: '#d43a2e', dir: -1, isAI: true });

function dist() { return Math.abs(P2.x - P1.x); }
function maaiZone() {
  const d = dist();
  if (d > 280) return 'toma';
  if (d < 130) return 'chika';
  return 'issoku';
}
function maaiLabel() {
  const z = maaiZone();
  if (z === 'toma') return 'Toma 遠間 — Xa quá, đánh không tới';
  if (z === 'chika') return 'Chika-ma 近間 — Sát nhau (tsuba-zeriai)';
  return 'Issoku-itto-no-maai 一足一刀の間合い — Vừa tầm';
}

// ---------- Floating texts & particles ----------
const floaters = [];   // {x,y,text,life,maxLife,color,size}
const particles = []; // {x,y,vx,vy,life,maxLife,color,size}
function addFloater(x, y, text, color, size) {
  floaters.push({ x, y, text, life: 1.1, maxLife: 1.1, color: color || '#ffd76a', size: size || 22 });
}
function burst(x, y, color, n) {
  for (let i = 0; i < (n || 12); i++) {
    const a = rand(0, Math.PI * 2), sp = rand(40, 220);
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: rand(0.3, 0.7), maxLife: 0.7, color: color || '#ffe9a8', size: rand(2, 5) });
  }
}

// ---------- Banner & HUD ----------
function showBanner(main, sub, cls, dur) {
  const b = $('banner');
  $('banner-main').textContent = main;
  $('banner-main').className = cls || '';
  $('banner-sub').textContent = sub || '';
  b.classList.remove('hidden');
  if (G.bannerTimer) clearTimeout(G.bannerTimer);
  G.bannerTimer = setTimeout(() => b.classList.add('hidden'), dur || 1400);
}
function hideBanner() { $('banner').classList.add('hidden'); if (G.bannerTimer) clearTimeout(G.bannerTimer); }

function updateHUD() {
  $('p1-name').textContent = P1.name;
  $('p2-name').textContent = P2.name;
  $('p1-rank').textContent = P1.rankLabel || '';
  $('p2-rank').textContent = P2.rankLabel || '';
  for (let i = 0; i < 2; i++) {
    $('p1-c' + i).classList.toggle('won', P1.score > i);
    $('p2-c' + i).classList.toggle('won', P2.score > i);
  }
  $('p1-sta').style.width = clamp(P1.stamina, 0, 100) + '%';
  $('p2-sta').style.width = clamp(P2.stamina, 0, 100) + '%';
  $('p1-com').style.width = clamp(P1.composure, 0, 100) + '%';
  $('p2-com').style.width = clamp(P2.composure, 0, 100) + '%';
  $('p1-sem').style.width = clamp(P1.semeGauge, 0, 100) + '%';
  $('p2-sem').style.width = clamp(P2.semeGauge, 0, 100) + '%';
  $('timer').textContent = fmtTime(G.time);
  $('timer').classList.toggle('encho', G.encho);
  $('mode-label').textContent = G.encho ? 'ENCHO — Hiệp phụ sudden-death'
    : (G.matchMode === 'friendly' ? 'Friendly — ' + RANKS[G.rankIdx].name
    : (G.matchMode === 'training' ? 'Training — Tập luyện' : '2P Local'));
  $('maai-label').textContent = maaiLabel();
  const d = clamp(dist(), 55, 460);
  $('maai-marker').style.left = (100 - ((d - 55) / (460 - 55)) * 100) + '%';
  $('fight-hint').style.display = (G.phase === 'fight' && G.matchMode !== '2p') ? 'block' : 'none';
  $('menu-rank').textContent = RANKS[G.rankIdx].name;
  $('menu-wins').textContent = G.wins > 0 ? '· ' + G.wins + ' trận thắng' : '';
}

// ---------- Screens ----------
function show(id) { $(id).classList.remove('hidden'); }
function hide(id) { $(id).classList.add('hidden'); }
function showMenu() {
  G.mode = 'menu'; G.phase = 'menu'; G.paused = false;
  G.time = MATCH_TIME; G.encho = false;
  hideBanner();
  hide('rules'); hide('over'); hide('pause'); show('menu');
  P1 = makeFighter({ name: 'Bạn', color: '#2b3a8f', trim: '#7fa0ff', dir: 1 });
  P2 = makeFighter({ name: 'Black Dragon', color: '#4a4a52', trim: '#d43a2e', dir: -1, isAI: true });
  resetPositions();
  P1.state = 'idle'; P2.state = 'idle';
  updateHUD();
}
function resetPositions() {
  P1.x = W / 2 - START_DIST / 2; P2.x = W / 2 + START_DIST / 2;
  P1.dir = 1; P2.dir = -1;
  [P1, P2].forEach(f => {
    f.state = 'idle'; f.stateT = 0; f.strike = null; f.vx = 0;
    f.parryActive = 0; f.counterT = 0; f.kuzushiT = 0; f.sukiT = 0;
    f.feintBonusT = 0; f.feintBait = null; f.guardTarget = null; f.guardT = 0;
    f.fumikomiT = 0; f.dashT = 0; f.semeHoldT = 0; f.semeGauge = 0; f.hitFlash = 0;
  });
}
function startMatch(mode) {
  G.matchMode = mode;
  G.ipponLog = [];
  G.encho = false; G.time = MATCH_TIME;
  G.trainingHits = 0; G.trainingTotal = 0;
  const rk = RANKS[G.rankIdx];
  if (mode === 'friendly') {
    P1 = makeFighter({ name: 'Bạn', color: '#2b3a8f', trim: '#7fa0ff', dir: 1 });
    P1.rankLabel = rk.name;
    P2 = makeFighter({ name: AI_NAMES[G.rankIdx], color: '#4a4a52', trim: '#d43a2e', dir: -1, isAI: true });
    P2.rankLabel = rk.name;
    P2.ai = makeAI(G.rankIdx);
  } else if (mode === 'training') {
    P1 = makeFighter({ name: 'Bạn', color: '#2b3a8f', trim: '#7fa0ff', dir: 1 });
    P1.rankLabel = rk.name;
    P2 = makeFighter({ name: 'Hình nộm', color: '#5a4630', trim: '#c9a86a', dir: -1, isAI: true });
    P2.rankLabel = 'Mokujin';
    P2.ai = makeAI(0); P2.ai.dummy = true;
  } else { // 2p
    P1 = makeFighter({ name: 'Người chơi 1', color: '#2b3a8f', trim: '#7fa0ff', dir: 1 });
    P1.rankLabel = 'P1';
    P2 = makeFighter({ name: 'Người chơi 2', color: '#7a1f1f', trim: '#ff7a6a', dir: -1, isAI: false });
    P2.rankLabel = 'P2';
  }
  hide('menu'); hide('over'); hide('pause'); hide('rules');
  resetPositions();
  G.mode = 'rei'; G.phase = 'rei'; G.phaseT = 0;
  P1.state = 'bow'; P2.state = 'bow';
  showBanner('Rei! 礼', 'Cúi chào — Sonkyo', '', 1100);
  AudioSys.ensure();
  updateHUD();
}
function endMatch(winner, reason, sub) {
  G.mode = 'over'; G.phase = 'over';
  if (reason === 'draw') {
    $('over-title').textContent = 'HIKIWAKI! 引き分け';
    $('over-title').style.color = '#fff';
    $('over-sub').textContent = sub || '';
    $('over-stats').innerHTML = 'Tỉ số: ' + P1.score + ' — ' + P2.score + '<br>' +
      (G.ipponLog.length ? 'Các ippon:<br>' + G.ipponLog.map(s => '· ' + s).join('<br>') : '');
    show('over');
    updateHUD();
    return;
  }
  const youWon = winner === P1;
  $('over-title').textContent = reason === 'hantei' ? (youWon ? 'HANTEI — Bạn thắng!' : 'HANTEI — Bạn thua') : (youWon ? 'KACHI! 勝ち' : 'MAKE! 負け');
  $('over-title').style.color = youWon ? '#ffd76a' : '#ff6a5e';
  $('over-sub').textContent = sub || '';
  let stats = 'Tỉ số: ' + P1.score + ' — ' + P2.score + '<br>';
  if (G.ipponLog.length) stats += 'Các ippon:<br>' + G.ipponLog.map(s => '· ' + s).join('<br>');
  if (G.matchMode === 'training') stats += 'Đòn trúng hình nộm: ' + G.trainingHits + ' / ' + G.trainingTotal + '<br>';
  if (G.matchMode === 'friendly' && youWon && G.rankIdx < RANKS.length - 1) {
    G.rankIdx++;
    localStorage.setItem('kf-rank', String(G.rankIdx));
    stats += '<br><b>Thăng hạng! Hạng mới: ' + RANKS[G.rankIdx].name + '</b>';
  }
  if (G.matchMode === 'friendly' && youWon) {
    G.wins++; localStorage.setItem('kf-wins', String(G.wins));
  }
  $('over-stats').innerHTML = stats;
  if (youWon) AudioSys.taiko(1);
  show('over');
  updateHUD();
}

// ---------- Input ----------
const keys = {};           // key code -> bool
const input = {
  p1Move: 0,               // -1 back, +1 forward (relative to facing)
  p1Seme: false,
  p2Move: 0, p2Seme: false,
  touchMove: 0, touchSeme: false
};
let lastFwdTap = { p1: 0, p2: 0 };

function tryFumikomi(f) {
  const now = performance.now();
  const slot = f === P1 ? 'p1' : 'p2';
  if (now - lastFwdTap[slot] < 320 && f.dashT <= 0 && f.state === 'idle' && f.stamina > 5) {
    f.dashT = 0.28; f.dashDir = f.dir; f.fumikomiT = 0.55;
    f.stamina = Math.max(0, f.stamina - 5);
    AudioSys.step(0.8);
    lastFwdTap[slot] = 0;
    return true;
  }
  lastFwdTap[slot] = now;
  return false;
}

function readMoveInput() {
  // P1 keyboard
  let m1 = 0;
  if (G.matchMode === '2p') {
    if (keys['KeyD']) m1 = 1; else if (keys['KeyA']) m1 = -1;
  } else {
    if (keys['KeyD'] || keys['ArrowRight']) m1 = 1;
    else if (keys['KeyA'] || keys['ArrowLeft']) m1 = -1;
  }
  input.p1Move = m1 + input.touchMove;
  input.p1Move = clamp(input.p1Move, -1, 1);
  // P2 keyboard (2p only)
  let m2 = 0;
  if (G.matchMode === '2p') {
    if (keys['ArrowLeft']) m2 = 1; else if (keys['ArrowRight']) m2 = -1;
  }
  input.p2Move = m2;
  input.p1Seme = !!(keys['KeyS'] || keys['ShiftLeft'] || input.touchSeme);
  input.p2Seme = !!(keys['KeyL'] || keys['ShiftRight']);
}

// Keyboard
window.addEventListener('keydown', e => {
  if (e.repeat) { if (['Space', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); return; }
  AudioSys.ensure();
  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;

  if (G.mode === 'menu' || G.mode === 'over') {
    if (e.code === 'Enter' && G.mode === 'menu') startMatch('friendly');
    return;
  }
  if (e.code === 'Escape' || e.code === 'KeyP') { togglePause(); return; }
  if (e.code === 'KeyM') { AudioSys.toggleMute(); return; }
  if (G.paused || G.phase !== 'fight') return;

  // --- P1 actions (không áp dụng phím 2P của P2) ---
  if (e.code === 'KeyD' || e.code === 'ArrowRight') {
    if (G.matchMode !== '2p' || e.code === 'KeyD') tryFumikomi(P1);
  }
  if (e.code === 'KeyJ' && G.matchMode !== '2p') doStrike(P1, 'men');
  if (e.code === 'KeyK' && G.matchMode !== '2p') doStrike(P1, 'kote');
  if (e.code === 'KeyL' && G.matchMode !== '2p') doStrike(P1, 'do');
  if (e.code === 'KeyU' && G.matchMode !== '2p') doStrike(P1, 'tsuki');
  if (e.code === 'Space' && G.matchMode !== '2p') doParry(P1);
  if (e.code === 'KeyC' && G.matchMode !== '2p') doKamae(P1);
  if (e.code === 'KeyH' && G.matchMode !== '2p') doKiai(P1);

  // --- P2 actions (2p only) ---
  if (G.matchMode === '2p') {
    if (e.code === 'ArrowLeft') tryFumikomi(P2);
    if (e.code === 'KeyI') doStrike(P2, 'men');
    if (e.code === 'KeyO') doStrike(P2, 'kote');
    if (e.code === 'KeyP') doStrike(P2, 'do');
    if (e.code === 'KeyU') doStrike(P2, 'tsuki');
    if (e.code === 'Enter') doParry(P2);
    if (e.code === 'KeyK') doKamae(P2);
    if (e.code === 'KeyJ') doKiai(P2);
    // 2p P1 remap
    if (e.code === 'KeyF') doStrike(P1, 'men');
    if (e.code === 'KeyG') doStrike(P1, 'kote');
    if (e.code === 'KeyH') doStrike(P1, 'do');
    if (e.code === 'KeyT') doStrike(P1, 'tsuki');
    if (e.code === 'KeyV') doParry(P1);
    if (e.code === 'KeyR') doKamae(P1);
    if (e.code === 'KeyY') doKiai(P1);
  }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; input.touchMove = 0; input.touchSeme = false; });

function togglePause() {
  if (G.mode !== 'rei' && G.mode !== 'fight' && G.mode !== 'ippon') return;
  G.paused = !G.paused;
  if (G.paused) show('pause'); else hide('pause');
}

// ---------- Touch controls ----------
function bindHold(id, down, up) {
  const el = $(id);
  const on = e => { e.preventDefault(); AudioSys.ensure(); el.classList.add('held'); down(); };
  const off = e => { e.preventDefault(); el.classList.remove('held'); if (up) up(); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointerleave', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('contextmenu', e => e.preventDefault());
}
bindHold('ctl-left', () => { input.touchMove = -1; }, () => { input.touchMove = 0; });
bindHold('ctl-right', () => { input.touchMove = 1; tryFumikomi(P1); }, () => { input.touchMove = 0; });
bindHold('ctl-seme', () => { input.touchSeme = true; }, () => { input.touchSeme = false; });
$('ctl-men').addEventListener('pointerdown', e => { e.preventDefault(); AudioSys.ensure(); doStrike(P1, 'men'); });
$('ctl-kote').addEventListener('pointerdown', e => { e.preventDefault(); AudioSys.ensure(); doStrike(P1, 'kote'); });
$('ctl-do').addEventListener('pointerdown', e => { e.preventDefault(); AudioSys.ensure(); doStrike(P1, 'do'); });
$('ctl-tsuki').addEventListener('pointerdown', e => { e.preventDefault(); AudioSys.ensure(); doStrike(P1, 'tsuki'); });
$('ctl-parry').addEventListener('pointerdown', e => { e.preventDefault(); AudioSys.ensure(); doParry(P1); });
$('ctl-kamae').addEventListener('pointerdown', e => { e.preventDefault(); AudioSys.ensure(); doKamae(P1); });
$('ctl-kiai').addEventListener('pointerdown', e => { e.preventDefault(); AudioSys.ensure(); doKiai(P1); });

// ---------- Menu / overlay buttons ----------
$('btn-mode-friendly').addEventListener('click', () => startMatch('friendly'));
$('btn-mode-training').addEventListener('click', () => startMatch('training'));
$('btn-mode-2p').addEventListener('click', () => startMatch('2p'));
$('btn-rules').addEventListener('click', () => { hide('menu'); show('rules'); });
$('btn-rules-close').addEventListener('click', () => { hide('rules'); if (G.mode === 'menu') show('menu'); });
$('btn-rematch').addEventListener('click', () => { hide('over'); startMatch(G.matchMode); });
$('btn-to-menu').addEventListener('click', () => { hide('over'); showMenu(); });
$('btn-resume').addEventListener('click', () => togglePause());
$('btn-quit').addEventListener('click', () => { hide('pause'); showMenu(); });
$('btn-mute').addEventListener('click', () => AudioSys.toggleMute());
$('btn-pause').addEventListener('click', () => togglePause());
$('btn-mute').textContent = AudioSys.muted ? '🔇' : '🔊';

// ---------- Actions ----------
function canAct(f) {
  return G.phase === 'fight' && !G.paused && (f.state === 'idle' || f.state === 'seme');
}
function semeHeld(f) {
  if (f === P1) return input.p1Seme;
  if (G.matchMode === '2p') return input.p2Seme;
  return f.semeHeldAI || false;
}

function doStrike(f, type) {
  if (!canAct(f)) return;
  // Seme + đòn = Feint (đòn giả: lay kiếm, dụ đối thủ đỡ nhầm chỗ)
  if (semeHeld(f) && f.semeGauge > 10) return doFeint(f, type);
  const s = STRIKES[type];
  const opp = f === P1 ? P2 : P1;
  if (f.stamina < 3) { addFloater(f.x, FLOOR_Y - 170, 'Hết sức!', '#ff8a7a', 16); return; }
  const tired = f.stamina < 25;
  let windup = s.windup * (tired ? 1.4 : 1);
  if (f.kamae === 'jodan' && type === 'men') windup *= 0.8;
  if (f.counterT > 0) windup *= 0.55;              // phản đòn nhanh hơn
  if (f.feintBonusT > 0) windup *= 0.85;           // sau feint đánh nhanh hơn
  f.stamina = Math.max(0, f.stamina - s.cost);
  f.state = 'windup'; f.stateT = 0; f.stateDur = windup;
  f.strike = {
    type, windup, startT: G.timeSec,
    isCounter: f.counterT > 0,
    isDebana: opp.state === 'windup' && opp.stateT < 0.15,
    feintBait: f.lastFeint || null,
    landed: false
  };
  f.counterT = 0;
  AudioSys.whoosh(0.7);
}

function doFeint(f, type) {
  if (!canAct(f)) return;
  const s = STRIKES[type];
  f.stamina = Math.max(0, f.stamina - 5);
  f.semeGauge = Math.max(0, f.semeGauge - 10);
  f.state = 'feint'; f.stateT = 0; f.stateDur = 0.38;
  f.feintBait = type; f.lastFeint = type;
  f.feintBonusT = 1.2;
  const opp = f === P1 ? P2 : P1;
  opp.composure = Math.max(0, opp.composure - 8);
  // AI bị dụ: có thể giơ đỡ nhầm mục tiêu, hoặc lùi lại
  if (opp.isAI && opp.ai && !opp.ai.dummy) {
    const r = Math.random();
    if (r < 0.55) { opp.guardTarget = type; opp.guardT = 1.0; }
    else if (r < 0.8) { opp.ai.retreatT = 0.5; }
  }
  addFloater(f.x + f.dir * 60, FLOOR_Y - 190, 'Feint!  フェイント', '#ffd76a', 20);
  AudioSys.whoosh(1);
}

function doParry(f) {
  if (!canAct(f) || f.parryCd > 0) return;
  f.stamina = Math.max(0, f.stamina - 6);
  f.state = 'parry'; f.stateT = 0; f.stateDur = 0.32;
  f.parryActive = 0.32; f.parryCd = 0.9;
  AudioSys.whoosh(0.5);
}

function doKamae(f) {
  if (!canAct(f)) return;
  f.kamae = f.kamae === 'chudan' ? 'jodan' : 'chudan';
  addFloater(f.x, FLOOR_Y - 180, f.kamae === 'jodan' ? 'Jodan 上段' : 'Chudan 中段', '#8fb8ff', 18);
  AudioSys.whoosh(0.4);
}

function doKiai(f) {
  if (!canAct(f) || f.kiaiCd > 0) return;
  f.kiaiCd = 2.0;
  f.stamina = Math.max(0, f.stamina - 3);
  f.composure = clamp(f.composure + 6, 0, 100);
  f.semeGauge = clamp(f.semeGauge + 10, 0, 100);
  const opp = f === P1 ? P2 : P1;
  opp.composure = Math.max(0, opp.composure - 4);
  addFloater(f.x, FLOOR_Y - 190, 'KIAI! 気合', '#fff', 24);
  burst(f.x, FLOOR_Y - 130, '#fff', 6);
  AudioSys.kiai(0.9);
}

// Seme: giữ để ép — bào mòn thế thủ đối thủ
function updateSeme(f, opp, dt) {
  const holding = semeHeld(f);
  if (holding && f.state === 'idle' && G.phase === 'fight' && !G.paused) {
    f.state = 'seme'; f.stateT = 0;
  }
  if (f.state === 'seme') {
    if (!holding) { f.state = 'idle'; f.stateT = 0; f.semeHoldT = 0; return; }
    f.semeHoldT += dt;
    f.semeGauge = clamp(f.semeGauge + dt * 42, 0, 100);
    f.stamina = Math.max(0, f.stamina - dt * 6);
    const z = maaiZone();
    const drain = (z === 'issoku' ? 16 : (z === 'chika' ? 12 : 8)) * (f.stamina < 25 ? 0.6 : 1);
    // Hai bên cùng seme thì triệt tiêu nhau một phần
    const clash = opp.state === 'seme' ? 0.45 : 1;
    opp.composure = Math.max(0, opp.composure - drain * clash * dt);
    f.semeDealt += drain * clash * dt;
    // Giữ seme quá lâu → lộ sơ hở (suki)
    if (f.semeHoldT > 2.5) {
      f.state = 'idle'; f.stateT = 0; f.semeHoldT = 0;
      f.semeGauge = 0; f.sukiT = 1.2; f.composure = Math.max(0, f.composure - 12);
      addFloater(f.x, FLOOR_Y - 180, 'Suki! 隙 — Lộ sơ hở!', '#ff8a7a', 18);
    }
    // Thế thủ đối thủ vỡ → Kuzushi
    if (opp.composure <= 0 && opp.kuzushiT <= 0) {
      opp.kuzushiT = 1.5;
      opp.composure = 55;
      addFloater(opp.x, FLOOR_Y - 190, 'Kuzushi! 崩し — Mất thế!', '#ff5a4e', 22);
      AudioSys.kiai(0.5);
    }
  }
}

// ---------- Hit resolution ----------
function strikeRange(f, type) {
  let r = STRIKES[type].range;
  if (f.fumikomiT > 0) r += 70;
  return r;
}

function resolveStrike(att, def) {
  const st = att.strike;
  if (!st || st.landed) return;
  st.landed = true;
  const s = STRIKES[st.type];
  const d = dist();
  const inRange = d <= strikeRange(att, st.type);
  const opp = def;

  // Training: hình nộm chỉ ghi nhận đòn trúng / hụt
  if (G.matchMode === 'training' && def === P2) {
    G.trainingTotal++;
    if (inRange) {
      G.trainingHits++;
      def.hitFlash = 0.3; def.state = 'hit'; def.stateT = 0; def.stateDur = 0.4;
      addFloater(def.x, FLOOR_Y - 190, s.label + ' — Trúng! Đúng tầm.', '#7be495', 18);
      AudioSys.snap(1);
      burst(def.x + def.dir * -20, FLOOR_Y - 120, '#ffe9a8', 10);
    } else {
      addFloater(att.x, FLOOR_Y - 190, 'Hụt — quá xa (Toma)!', '#ff8a7a', 18);
      AudioSys.whoosh(0.5);
    }
    att.state = 'recover'; att.stateT = 0; att.stateDur = inRange ? 0.4 : 0.7;
    att.whiffPunishable = !inRange;
    return;
  }

  // 1) Đối thủ đang parry đúng lúc → bị gạt
  if (def.parryActive > 0 && def.state === 'parry') {
    def.counterT = 0.8;
    att.composure = Math.max(0, att.composure - 10);
    att.state = 'recover'; att.stateT = 0; att.stateDur = 0.7;
    addFloater(def.x, FLOOR_Y - 190, 'Parry! 受け — Gạt được!', '#8fb8ff', 20);
    AudioSys.clang(1);
    burst(att.x + att.dir * 70, FLOOR_Y - 120, '#cfe4ff', 8);
    return;
  }
  // 2) Đánh đồng thời (ai-uchi) — cả hai cùng khởi đòn trong 0.12s
  if (def.state === 'windup' && def.strike && Math.abs(def.strike.startT - st.startT) < 0.12) {
    def.state = 'recover'; def.stateT = 0; def.stateDur = 0.5; def.strike = null;
    att.state = 'recover'; att.stateT = 0; att.stateDur = 0.5;
    addFloater((att.x + def.x) / 2, FLOOR_Y - 210, 'Ai-uchi! 相打ち — Không điểm', '#fff', 20);
    AudioSys.clang(0.8); AudioSys.snap(0.6);
    return;
  }
  // 3) Hụt tầm
  if (!inRange) {
    att.state = 'recover'; att.stateT = 0; att.stateDur = s.recover + 0.35;
    att.whiffPunishable = true;
    addFloater(att.x, FLOOR_Y - 190, 'Whiff — Hụt!', '#ff8a7a', 16);
    return;
  }
  // 4) Tính tỉ lệ trúng → ippon hay bị đỡ
  let chance = s.hit;
  if (st.isCounter) chance = 0.95;                       // phản đòn sau parry gần như chắc chắn
  if (st.isDebana) chance = 0.95;                        // debana là ippon đặc biệt
  if (def.kuzushiT > 0) chance = 1;                      // đối thủ mất thế
  if (def.sukiT > 0) chance += 0.25;                     // đối thủ lộ sơ hở
  if (att.feintBonusT > 0 && st.feintBait && st.type !== st.feintBait) chance += 0.35; // nidan sau feint
  if (def.guardTarget === st.type) chance -= 0.45;      // đối thủ đang thủ đúng chỗ này
  if (def.guardTarget && def.guardTarget !== st.type) chance += 0.25; // đỡ nhầm chỗ
  if (att.kamae === 'jodan' && st.type === 'men') chance += 0.10;
  if (def.kamae === 'jodan' && (st.type === 'kote' || st.type === 'do')) chance += 0.15;
  if (st.type === 'tsuki' && def.kamae === 'jodan') chance -= 0.10;
  if (att.stamina < 25) chance -= 0.15;
  if (def.composure < 30) chance += 0.15;
  if (maaiZone() === 'chika' && (st.type === 'kote' || st.type === 'tsuki')) chance += 0.08;
  if (att.fumikomiT > 0) chance += 0.10;
  chance = clamp(chance, 0.05, 1);

  if (Math.random() < chance) {
    scoreIppon(att, def, st);
  } else {
    // Bị đỡ (không phải parry chủ động — shinai chặn được)
    def.composure = Math.max(0, def.composure - 6);
    att.composure = Math.max(0, att.composure - 4);
    att.state = 'recover'; att.stateT = 0; att.stateDur = s.recover;
    addFloater(def.x, FLOOR_Y - 180, 'Đỡ được!', '#cfe4ff', 16);
    AudioSys.clang(0.7);
    burst(att.x + att.dir * 80, FLOOR_Y - 120, '#cfe4ff', 6);
  }
}

function scoreIppon(att, def, st) {
  const s = STRIKES[st.type];
  let label = '';
  if (st.feintBait && st.feintBait !== st.type) label += STRIKES[st.feintBait].name + ' feint → ';
  else if (st.feintBait) label += 'Feint → ';
  if (st.isDebana) label += 'Debana-';
  if (st.isCounter) label += 'Kaeshi-';
  label += s.label + ' Ippon!';
  att.score++;
  att.state = 'zanshin'; att.stateT = 0; att.stateDur = 2.2;
  def.state = 'hit'; def.stateT = 0; def.stateDur = 2.2;
  def.hitFlash = 0.5;
  def.composure = Math.max(0, def.composure - 25);
  G.ipponLog.push(label + ' (' + att.name + ')');
  burst(def.x + def.dir * -10, FLOOR_Y - 120, '#ffe9a8', 18);
  AudioSys.snap(1); AudioSys.kiai(1); AudioSys.taiko(1);
  G.mode = 'ippon'; G.phase = 'ippon'; G.phaseT = 0;
  showBanner('IPPON! 一本', label, 'gold', 2000);
  updateHUD();
}

// ---------- Hansoku (jogai) ----------
function checkJogai(f, opp) {
  if (G.phase !== 'fight') return;
  if (f.jogaiCd > 0) return;
  if (f.x < COURT_L || f.x > COURT_R) {
    f.hansoku++;
    f.jogaiCd = 1.5;
    f.x = clamp(f.x, COURT_L + 20, COURT_R - 20);
    if (f.hansoku >= 2) {
      showBanner('HANSOKU! 反則', f.name + ' ra ngoài sân lần 2 — ' + opp.name + ' được 1 ippon', 'red', 1800);
      opp.score++;
      G.ipponLog.push('Hansoku (jogai) — ' + opp.name);
      G.mode = 'ippon'; G.phase = 'ippon'; G.phaseT = 0;
      opp.state = 'zanshin'; opp.stateT = 0; opp.stateDur = 2.0;
      f.state = 'idle'; f.stateT = 0;
      AudioSys.taiko(0.8);
      updateHUD();
    } else {
      showBanner('Jogai! 場外', f.name + ' bước ra ngoài sân — Hansoku 1/2', 'red', 1400);
      AudioSys.kiai(0.4);
    }
  }
}

// ---------- AI ----------
function makeAI(rankIdx) {
  const r = RANKS[rankIdx];
  return {
    rank: r, rankIdx,
    dummy: false,
    thinkT: rand(0.1, 0.3),
    moveDir: 0, moveT: 0,
    semeHeldAI: false, semeT: 0, semePlan: 0,
    retreatT: 0, attackCd: rand(0.5, 1.2),
    feintPlan: null, feintT: 0, feintDelay: 0, feintBaitStored: null
  };
}

function aiThink(f, opp, dt) {
  const ai = f.ai;
  if (!ai || ai.dummy) return;
  ai.thinkT -= dt;
  if (ai.thinkT > 0) return;
  ai.thinkT = 0.12;
  const r = ai.rank;
  const d = dist();
  const z = maaiZone();

  // Đang seme theo kế hoạch → tiếp tục giữ
  if (f.state === 'seme') {
    if (ai.feintDelay > 0) {
      ai.feintDelay -= 0.12;
      if (ai.feintDelay <= 0) {
        doFeint(f, ai.feintBaitStored);
        ai.feintT = 0.5;
      }
      return;
    }
    if (ai.semeT > 0) { ai.semeT -= 0.12; return; }
    f.semeHeldAI = false;
    // Sau seme: đánh thật (có thể sau feint)
    if (ai.feintPlan) {
      const t = ai.feintPlan; ai.feintPlan = null;
      doStrike(f, t);
    } else if (Math.random() < 0.85) {
      doStrike(f, pickAttack(f, opp));
    }
    return;
  }
  // Đang feint xong → đánh thật ngay
  if (ai.feintT > 0) {
    ai.feintT -= 0.12;
    if (ai.feintT <= 0) {
      if (f.state === 'idle' && ai.feintPlan) doStrike(f, ai.feintPlan);
      ai.feintPlan = null;
    }
    return;
  }
  if (ai.retreatT > 0) { ai.retreatT -= 0.12; f.moveDir = -1; return; }

  // 1) Phản ứng với đòn của người chơi: parry theo thời gian phản ứng của hạng
  if (opp.state === 'windup' && opp.strike) {
    const age = opp.stateT;
    if (age > r.reaction * 0.5 && age < r.reaction + 0.25 && Math.random() < r.parry && f.parryCd <= 0) {
      doParry(f);
      return;
    }
  }
  // 2) Trừng phạt đòn hụt
  if (opp.whiffPunishable && opp.state === 'recover' && d <= 300 && Math.random() < r.punish) {
    opp.whiffPunishable = false;
    doStrike(f, pickAttack(f, opp));
    return;
  }
  // 3) Đối thủ mất thế / lộ sơ hở → tấn công ngay
  if ((opp.kuzushiT > 0 || opp.sukiT > 0) && d <= 300) {
    doStrike(f, pickAttack(f, opp));
    return;
  }
  // 4) Thế thủ mình thấp → lùi lấy lại thế
  if (f.composure < 30 && Math.random() < 0.6) { f.moveDir = -1; ai.moveT = 0.4; return; }
  // 5) Quản lý khoảng cách
  if (d > 290) { f.moveDir = 1; return; }              // xa quá → tiến vào
  if (d < 110 && Math.random() < 0.5) { f.moveDir = -1; ai.moveT = 0.3; return; } // sát quá → lùi
  // 6) Seme rồi đánh (tỉ lệ theo hạng)
  ai.attackCd -= 0.12;
  if (ai.attackCd <= 0 && z !== 'toma') {
    ai.attackCd = rand(0.9, 2.2) / r.aggression;
    if (Math.random() < r.seme && f.stamina > 30) {
      f.semeHeldAI = true; ai.semeT = rand(0.6, 1.4);
      // Hạng cao: feint trước rồi đánh thật vào mục tiêu khác
      if (Math.random() < r.feint) {
        const bait = pickAttack(f, opp);
        let real = pickAttack(f, opp);
        if (real === bait) real = bait === 'men' ? 'kote' : 'men';
        ai.feintPlan = real;
        ai.feintBaitStored = bait;
        ai.feintDelay = 0.25;
        ai.semeT = 0.35;
      }
      return;
    }
    // Tấn công trực tiếp (đôi khi feint không cần seme dài)
    if (Math.random() < r.feint * 0.5 && f.stamina > 20) {
      const bait = pickAttack(f, opp);
      let real = pickAttack(f, opp);
      if (real === bait) real = bait === 'men' ? 'kote' : 'men';
      f.semeGauge = 30;
      doFeint(f, bait);
      ai.feintPlan = real; ai.feintT = 0.45;
      return;
    }
    doStrike(f, pickAttack(f, opp));
    return;
  }
  // Mặc định: giữ thế, nhích nhẹ
  if (Math.random() < 0.15) f.moveDir = Math.random() < 0.5 ? 1 : -1;
  else if (ai.moveT <= 0) f.moveDir = 0;
}

function pickAttack(f, opp) {
  const r = Math.random();
  const d = dist();
  if (d < 130) { // chika-ma: kote/tsuki hiệu quả
    if (r < 0.4) return 'kote';
    if (r < 0.7) return 'tsuki';
    return 'men';
  }
  if (f.kamae === 'jodan') return r < 0.6 ? 'men' : (r < 0.8 ? 'do' : 'kote');
  if (r < 0.42) return 'men';
  if (r < 0.67) return 'kote';
  if (r < 0.87) return 'do';
  return 'tsuki';
}

// ---------- Update ----------
function updateFighter(f, opp, dt, isPlayerControlled) {
  // Timers
  f.parryCd = Math.max(0, f.parryCd - dt);
  f.parryActive = Math.max(0, f.parryActive - dt);
  f.counterT = Math.max(0, f.counterT - dt);
  f.kuzushiT = Math.max(0, f.kuzushiT - dt);
  f.sukiT = Math.max(0, f.sukiT - dt);
  f.feintBonusT = Math.max(0, f.feintBonusT - dt);
  f.guardT = Math.max(0, f.guardT - dt);
  if (f.guardT <= 0) f.guardTarget = null;
  f.fumikomiT = Math.max(0, f.fumikomiT - dt);
  f.kiaiCd = Math.max(0, f.kiaiCd - dt);
  f.jogaiCd = Math.max(0, f.jogaiCd - dt);
  f.hitFlash = Math.max(0, f.hitFlash - dt);
  if (f.feintBonusT <= 0) f.lastFeint = null;

  // Hồi thể lực + thế thủ (chậm)
  const regen = f.state === 'idle' ? 9 : 5;
  f.stamina = clamp(f.stamina + regen * dt, 0, 100);
  if (f.kuzushiT <= 0) f.composure = clamp(f.composure + 1.5 * dt, 0, 100);
  if (f.state !== 'seme') f.semeGauge = clamp(f.semeGauge - dt * 25, 0, 100);

  // Seme (người chơi: input; AI: flag)
  updateSeme(f, opp, dt);

  // Di chuyển
  let mv = 0;
  if (isPlayerControlled) {
    mv = f === P1 ? input.p1Move : input.p2Move;
  } else if (f.isAI && f.ai) {
    if (f.ai.moveT > 0) f.ai.moveT -= dt;
    mv = f.moveDir || 0;
  }
  const speed = 150 * (f.ai ? f.ai.rank.speed : 1);
  if (f.dashT > 0) {
    f.dashT -= dt;
    f.x += f.dashDir * 430 * dt;
  } else if ((f.state === 'idle' || f.state === 'seme') && mv !== 0) {
    f.x += mv * f.dir * speed * dt * (f.state === 'seme' ? 0.35 : 1);
    if (Math.random() < dt * 3) AudioSys.step(0.25);
  }
  // Không cho xuyên qua nhau (tsuba-zeriai tối thiểu)
  const minD = 55;
  if (f === P1 && P2.x - P1.x < minD) P1.x = P2.x - minD;
  if (f === P2 && P2.x - P1.x < minD) P2.x = P1.x + minD;
  f.x = clamp(f.x, COURT_L - 40, COURT_R + 40);
  checkJogai(f, opp);

  // State machine
  f.stateT += dt;
  switch (f.state) {
    case 'windup': {
      if (f.stateT >= f.stateDur) {
        // Tới thời điểm ra đòn
        f.state = 'strike'; f.stateT = 0; f.stateDur = 0.22;
        // Lao fumikomi kèm đòn
        if (f.fumikomiT > 0) f.x += f.dir * 26;
        AudioSys.whoosh(0.9);
        resolveStrike(f, opp);
      }
      break;
    }
    case 'strike': {
      if (f.stateT >= f.stateDur) { f.state = 'recover'; f.stateT = 0; f.stateDur = f.strike ? STRIKES[f.strike.type].recover : 0.4; }
      break;
    }
    case 'recover': {
      if (f.stateT >= f.stateDur) { f.state = 'idle'; f.stateT = 0; f.whiffPunishable = false; }
      break;
    }
    case 'parry': {
      if (f.stateT >= f.stateDur) { f.state = 'idle'; f.stateT = 0; }
      break;
    }
    case 'feint': {
      if (f.stateT >= f.stateDur) { f.state = 'idle'; f.stateT = 0; }
      break;
    }
    case 'hit': case 'zanshin': {
      if (f.stateT >= f.stateDur) { f.state = 'idle'; f.stateT = 0; }
      break;
    }
    case 'bow': break;
    default: break;
  }
}

function update(dt) {
  G.timeSec += dt;
  if (G.mode === 'menu' || G.mode === 'over') {
    // Menu: hai kiếm sĩ đứng chudan nhún nhẹ
    P1.state = 'idle'; P2.state = 'idle';
    updateFloaters(dt);
    return;
  }
  if (G.paused) return;

  if (G.mode === 'rei') {
    G.phaseT += dt;
    if (G.phaseT > 1.2) {
      G.mode = 'fight'; G.phase = 'fight'; G.phaseT = 0;
      P1.state = 'idle'; P2.state = 'idle';
      showBanner('Hajime! 始め', G.encho ? 'Encho — Ippon đầu tiên thắng!' : 'Sanbon-shobu — 2 ippon thắng', '', 1000);
      AudioSys.taiko(0.7);
    }
    updateFloaters(dt);
    return;
  }
  if (G.mode === 'ippon') {
    G.phaseT += dt;
    updateFighter(P1, P2, dt, false);
    updateFighter(P2, P1, dt, false);
    updateFloaters(dt);
    if (G.phaseT > 2.2) {
      hideBanner();
      if (P1.score >= 2 || P2.score >= 2) {
        endMatch(P1.score >= 2 ? P1 : P2, 'ippon',
          P1.score >= 2 ? 'Bạn thắng ' + P1.score + ' — ' + P2.score + '!' : 'Đối thủ thắng ' + P2.score + ' — ' + P1.score + '.');
        return;
      }
      resetPositions();
      G.mode = 'rei'; G.phase = 'rei'; G.phaseT = 0;
      P1.state = 'bow'; P2.state = 'bow';
      showBanner('Hajime! 始め', '', '', 900);
    }
    return;
  }
  if (G.mode !== 'fight') { updateFloaters(dt); return; }

  // --- Đang đấu ---
  readMoveInput();
  if (G.matchMode !== 'training') {
    G.time -= dt;
    if (G.time <= 0) {
      if (!G.encho && P1.score !== P2.score) {
        endMatch(P1.score > P2.score ? P1 : P2, 'time',
          'Hết giờ — tỉ số ' + P1.score + ' — ' + P2.score + '.');
        return;
      }
      if (!G.encho) {
        G.encho = true; G.time = ENCHO_TIME;
        showBanner('ENCHO! 延長', 'Hiệp phụ — Ippon đầu tiên thắng!', 'red', 1800);
        AudioSys.taiko(1);
      } else {
        // Hantei: so thể lực + thế thủ + seme đã gây ra
        const s1 = P1.stamina + P1.composure + P1.semeDealt * 0.5;
        const s2 = P2.stamina + P2.composure + P2.semeDealt * 0.5;
        if (Math.abs(s1 - s2) < 1) {
          endMatch(null, 'draw', 'Hikiwake — hòa. Trọng tài xử hòa, đấu lại nhé!');
        } else {
          endMatch(s1 > s2 ? P1 : P2, 'hantei',
            'Hết encho — trọng tài xử thắng theo thế trận (thể lực + thế thủ + seme).');
        }
        return;
      }
    }
  }

  // AI suy nghĩ (friendly / training)
  if (P2.isAI && P2.ai && G.matchMode !== '2p') aiThink(P2, P1, dt);
  updateFighter(P1, P2, dt, true);
  updateFighter(P2, P1, dt, G.matchMode === '2p');
  updateFloaters(dt);
  updateHUD();
}

function updateFloaters(dt) {
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.life -= dt; f.y -= 28 * dt;
    if (f.life <= 0) floaters.splice(i, 1);
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

// ---------- Main loop ----------
let lastT = 0;
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
  lastT = t;
  update(dt);
  render();
}

// ---------- Render ----------
function drawDojo() {
  // Tường
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  wall.addColorStop(0, '#2a2118'); wall.addColorStop(1, '#3d2f1f');
  ctx.fillStyle = wall; ctx.fillRect(0, 0, W, FLOOR_Y);
  // Panel tường
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
  for (let x = 40; x < W; x += 80) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, FLOOR_Y); ctx.stroke(); }
  // Kamiza — bức thư pháp giữa tường (vòng ensō, không chữ)
  ctx.fillStyle = '#e8dfc8';
  ctx.fillRect(W / 2 - 46, 64, 92, 120);
  ctx.strokeStyle = '#8a7a55'; ctx.lineWidth = 3; ctx.strokeRect(W / 2 - 46, 64, 92, 120);
  ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(W / 2, 124, 30, 0.4, Math.PI * 1.75); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W / 2 - 18, 162); ctx.lineTo(W / 2 + 18, 162); ctx.stroke();
  // Cờ hiệu đỏ / trắng
  drawFlag(60, 60, '#d43a2e');
  drawFlag(W - 60, 60, '#f2ede4');
  // Sàn gỗ
  const fl = ctx.createLinearGradient(0, FLOOR_Y, 0, H);
  fl.addColorStop(0, '#a9804f'); fl.addColorStop(1, '#7d5a33');
  ctx.fillStyle = fl; ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
  ctx.strokeStyle = 'rgba(60,35,10,0.5)'; ctx.lineWidth = 1;
  for (let y = FLOOR_Y + 14; y < H; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  // Vân gỗ
  ctx.strokeStyle = 'rgba(90,55,20,0.25)';
  for (let i = 0; i < 14; i++) {
    const y = FLOOR_Y + 8 + i * 6;
    ctx.beginPath(); ctx.moveTo(0, y);
    ctx.bezierCurveTo(300, y + 3, 600, y - 3, W, y + 2); ctx.stroke();
  }
  // Biên sân (shiai-jo)
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(COURT_L, FLOOR_Y + 4); ctx.lineTo(COURT_L, H - 6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(COURT_R, FLOOR_Y + 4); ctx.lineTo(COURT_R, H - 6); ctx.stroke();
  // Vạch giữa sân
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(W / 2, FLOOR_Y + 4); ctx.lineTo(W / 2, H - 6); ctx.stroke();
}
function drawFlag(x, y, color) {
  ctx.strokeStyle = '#222'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, y - 26); ctx.lineTo(x, y + 26); ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(x, y - 26); ctx.lineTo(x + 34, y - 16); ctx.lineTo(x, y - 6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1; ctx.stroke();
}

function poseOf(f) {
  const t = G.timeSec + f.animSeed;
  const p = { lean: 0.06, sword: SWORD.chudan, arm: 0.55, lunge: 0, crouch: 0, head: 0, bob: 0, recoil: 0 };
  if (f.kamae === 'jodan' && f.state === 'idle') { p.sword = -1.45; p.arm = 0.62; p.lean = 0.09; }
  const easeOut = x => 1 - Math.pow(1 - x, 3);
  const easeIn = x => x * x;
  switch (f.state) {
    case 'idle':
      p.bob = Math.sin(t * 2.2) * 2;
      p.sword = (f.kamae === 'jodan' ? -1.45 : SWORD.chudan) + Math.sin(t * 2.2) * 0.02;
      break;
    case 'bow':
      p.lean = 0.5; p.sword = -0.5; p.arm = 0.4; p.crouch = 2;
      break;
    case 'windup': {
      const k = clamp(f.stateT / Math.max(0.01, f.stateDur), 0, 1);
      p.sword = lerp(SWORD.chudan, SWORD.raised, easeOut(k));
      p.lean = lerp(0.06, -0.1, k); p.arm = lerp(0.55, 0.78, k); p.crouch = 3 * k;
      break;
    }
    case 'strike': {
      const k = clamp(f.stateT / Math.max(0.01, f.stateDur), 0, 1);
      const target = f.strike ? SWORD[f.strike.type] : SWORD.men;
      p.sword = lerp(SWORD.raised, target, easeIn(k));
      p.lunge = 26 * Math.sin(k * Math.PI);
      p.lean = 0.2; p.arm = 0.95; p.crouch = 2;
      break;
    }
    case 'recover': {
      const k = clamp(f.stateT / Math.max(0.01, f.stateDur), 0, 1);
      const from = f.strike ? SWORD[f.strike.type] : SWORD.men;
      p.sword = lerp(from, SWORD.chudan, easeOut(k));
      p.arm = lerp(0.95, 0.55, k); p.lean = lerp(0.2, 0.06, k);
      break;
    }
    case 'parry':
      p.sword = SWORD.parry; p.arm = 0.72; p.lean = 0.0;
      p.sword += Math.sin(t * 40) * 0.02;
      break;
    case 'seme':
      p.lean = 0.17; p.arm = 0.72;
      p.sword = SWORD.chudan - 0.05 + Math.sin(t * 14) * 0.025;
      p.lunge = 6;
      break;
    case 'feint':
      p.lean = 0.12; p.arm = 0.72; p.lunge = 8 * Math.sin(f.stateT * 20);
      p.sword = SWORD.chudan + Math.sin(t * 30) * 0.17;
      break;
    case 'hit':
      p.recoil = -20 * (1 - clamp(f.stateT / 0.4, 0, 1));
      p.head = -0.25; p.lean = -0.14; p.sword = SWORD.chudan + 0.35; p.arm = 0.4;
      break;
    case 'zanshin':
      p.lean = 0.1; p.arm = 0.88; p.sword = -0.05; p.lunge = 4;
      break;
    default: break;
  }
  return p;
}

function drawFighter(f) {
  const p = poseOf(f);
  const dir = f.dir;
  const bx = f.x + p.lunge * dir + p.recoil * dir;
  const by = FLOOR_Y + p.bob;
  const t = G.timeSec + f.animSeed;

  // Bóng dưới chân
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(bx, FLOOR_Y + 8, 52, 7, 0, 0, Math.PI * 2); ctx.fill();

  // Chân trước / sau (hakama)
  const footF = bx + dir * 24, footB = bx - dir * 20;
  ctx.strokeStyle = '#14141c'; ctx.lineWidth = 15; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(bx + dir * 4, by - 78); ctx.lineTo(footF, by); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(bx - dir * 6, by - 78); ctx.lineTo(footB, by); ctx.stroke();
  // Hakama (váy xếp ly)
  ctx.fillStyle = '#171722';
  ctx.beginPath();
  ctx.moveTo(bx - 20, by - 84); ctx.lineTo(bx + 20, by - 84);
  ctx.lineTo(footF + 6, by - 2); ctx.lineTo(footB - 6, by - 2);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath(); ctx.moveTo(bx + i * 10, by - 82); ctx.lineTo(bx + i * 14 + dir * 6, by - 4); ctx.stroke();
  }
  // Bàn chân
  ctx.fillStyle = '#e8e0cc';
  ctx.beginPath(); ctx.ellipse(footF, by - 2, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(footB, by - 2, 12, 4, 0, 0, Math.PI * 2); ctx.fill();

  // Thân (do)
  const chestX = bx + p.lean * 46, chestY = by - 104 + p.crouch;
  ctx.fillStyle = f.color;
  roundRect(chestX - 17, chestY - 22, 34, 48, 10); ctx.fill();
  ctx.strokeStyle = f.trim; ctx.lineWidth = 2;
  roundRect(chestX - 17, chestY - 22, 34, 48, 10); ctx.stroke();
  // Tare (3 tấm che hông)
  ctx.fillStyle = '#1c1c26';
  for (let i = -1; i <= 1; i++) {
    ctx.fillRect(chestX + i * 12 - 5, chestY + 24, 10, 16);
  }
  ctx.fillStyle = '#e8dfc8';
  ctx.fillRect(chestX - 8, chestY + 26, 16, 6); // nafuda (thẻ tên)

  // Đầu (men)
  const headX = chestX + dir * 6 + p.head * 20, headY = chestY - 34 + p.head * 8;
  ctx.fillStyle = '#16161d';
  ctx.beginPath(); ctx.arc(headX, headY, 17, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3a3a46'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(headX, headY, 17, 0, Math.PI * 2); ctx.stroke();
  // Lưới men (mengane)
  ctx.strokeStyle = 'rgba(220,220,230,0.75)'; ctx.lineWidth = 1.2;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath(); ctx.moveTo(headX - 13, headY + i * 5); ctx.lineTo(headX + 13, headY + i * 5); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(headX + dir * 2, headY - 12); ctx.lineTo(headX + dir * 2, headY + 12); ctx.stroke();
  // Khăn tenugui
  ctx.fillStyle = '#f2ede4';
  ctx.beginPath(); ctx.moveTo(headX - dir * 14, headY - 6); ctx.lineTo(headX - dir * 26, headY - 14); ctx.lineTo(headX - dir * 22, headY - 2); ctx.closePath(); ctx.fill();

  // Tay + kote
  const shX = chestX + dir * 8, shY = chestY - 12;
  const handX = chestX + dir * (22 + 30 * p.arm), handY = chestY - 2 + (1 - p.arm) * 14;
  ctx.strokeStyle = '#171722'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(shX, shY); ctx.lineTo(handX, handY); ctx.stroke();
  ctx.fillStyle = f.color;
  ctx.beginPath(); ctx.arc(handX, handY, 8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = f.trim; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(handX, handY, 8, 0, Math.PI * 2); ctx.stroke();

  // Shinai
  const a = p.sword;
  const sx = Math.cos(a) * dir, sy = Math.sin(a);
  const hx = handX, hy = handY;
  const tipX = hx + sx * 178, tipY = hy + sy * 178;
  // Vòng cung vung kiếm khi đang đánh
  if (f.state === 'strike') {
    const sa = ang => (dir === 1 ? ang : Math.PI - ang);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(hx, hy, 178, sa(SWORD.raised), sa(a), dir === -1); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,215,106,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(hx, hy, 178, sa(SWORD.raised), sa(a), dir === -1); ctx.stroke();
  }
  // Bóng ma khi feint (lay kiếm)
  if (f.state === 'feint') {
    ctx.strokeStyle = 'rgba(255,215,106,0.45)'; ctx.lineWidth = 4;
    [-0.16, 0.16].forEach(off => {
      const gx = hx + Math.cos(a + off) * dir * 178, gy = hy + Math.sin(a + off) * 178;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(gx, gy); ctx.stroke();
    });
  }
  // Cán (tsuka) + lưỡi tre
  const hx2 = hx + sx * 36, hy2 = hy + sy * 36;
  ctx.strokeStyle = '#2b1d12'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx2, hy2); ctx.stroke();
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(hx2, hy2); ctx.lineTo(tipX, tipY); ctx.stroke();
  ctx.strokeStyle = '#8a6f3f'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(hx2, hy2); ctx.lineTo(tipX, tipY); ctx.stroke();
  // Đầu kiếm (kensen)
  ctx.fillStyle = f.kuzushiT > 0 ? '#ff5a4e' : '#ffd76a';
  ctx.beginPath(); ctx.arc(tipX, tipY, 3.5, 0, Math.PI * 2); ctx.fill();

  // Sóng áp lực khi seme
  if (f.state === 'seme') {
    ctx.strokeStyle = 'rgba(255,160,60,' + (0.5 - (t % 0.6) / 0.6 * 0.4) + ')';
    ctx.lineWidth = 3;
    const rr = 30 + ((t * 60) % 60);
    ctx.beginPath(); ctx.arc(bx + dir * 40, by - 100, rr, -1.1, 1.1); ctx.stroke();
  }
  // Hào quang phản đòn sẵn sàng
  if (f.counterT > 0) {
    ctx.strokeStyle = 'rgba(255,215,106,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(hx, hy, 26 + Math.sin(t * 20) * 4, 0, Math.PI * 2); ctx.stroke();
  }
  // Mất thế (kuzushi): sao xoay trên đầu
  if (f.kuzushiT > 0) {
    ctx.fillStyle = '#ff5a4e'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const ang = t * 3 + i * 2.1;
      ctx.fillText('★', headX + Math.cos(ang) * 26, headY - 22 + Math.sin(ang) * 6);
    }
  }
  // Flash khi trúng đòn
  if (f.hitFlash > 0) {
    ctx.fillStyle = 'rgba(255,255,220,' + (f.hitFlash * 1.4) + ')';
    ctx.beginPath(); ctx.arc(chestX, chestY - 10, 46, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,80,40,0.9)'; ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const ang = i * Math.PI / 4 + 0.3;
      ctx.beginPath();
      ctx.moveTo(chestX + Math.cos(ang) * 34, chestY - 10 + Math.sin(ang) * 34);
      ctx.lineTo(chestX + Math.cos(ang) * 52, chestY - 10 + Math.sin(ang) * 52);
      ctx.stroke();
    }
  }
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawParticles() {
  particles.forEach(p => {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  });
  ctx.globalAlpha = 1;
}
function drawFloaters() {
  ctx.textAlign = 'center';
  floaters.forEach(f => {
    ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
    ctx.font = 'bold ' + f.size + 'px sans-serif';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  });
  ctx.globalAlpha = 1;
}

function render() {
  ctx.clearRect(0, 0, W, H);
  // Zoom nhẹ vào võ đường để hai kiếm sĩ rõ hơn (tâm zoom tại mặt sàn)
  ctx.save();
  ctx.translate(W / 2, FLOOR_Y);
  ctx.scale(1.12, 1.12);
  ctx.translate(-W / 2, -FLOOR_Y);
  drawDojo();
  drawFighter(P2);
  drawFighter(P1);
  drawParticles();
  drawFloaters();
  ctx.restore();
}

// ---------- Boot ----------
document.addEventListener('visibilitychange', () => {
  if (document.hidden && G.mode === 'fight' && !G.paused) togglePause();
});
showMenu();
updateHUD();
requestAnimationFrame(loop);

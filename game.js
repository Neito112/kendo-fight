'use strict';
/* ============================================================
   KENDO FIGHT v2 (2D anime) — game.js (glue code)
   Nối match.js (logic thuần) + renderer.js (cutout/OTS/POV) +
   room.js + points.js + profile.js + items.js.
   Luật/cơ chế/nút giữ nguyên v1, trừ cách di chuyển §2b:
   - W/S hoặc ↑/↓ = TIẾN/LÙI dọc sân (trục chính, đổi dist/maai)
   - A/D hoặc ←/→ = đi vòng (lệch ngang nhỏ, CHỈ HIỂN THỊ)
   - Nhấn đúp tiến = fumikomi; joystick kéo lên/xuống = tiến/lùi
   - Seme = giữ Shift (S đã là phím LÙI trong kiểu chơi mới;
     xem màn Luật chơi). 2P local giữ nguyên map phím v1.
   - V = đổi góc OTS → POV → SIDE (chỉ chế độ 1 người; ở 2P,
     V vẫn là Parry của P1 như v1).
   ============================================================ */
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const fmtTime = s => {
  s = Math.max(0, Math.ceil(s));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

/* ---------- Audio (WebAudio tổng hợp, giữ nguyên v1) ---------- */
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
    const b = $('btn-mute'); if (b) b.textContent = this.muted ? '🔇' : '🔊';
    return this.muted;
  }
};

/* ---------- State ---------- */
const KF = window.KFMatch, KFR = window.KFRoom, KFP = window.KFPoints,
      KFProf = window.KFProfile, KFI = window.KFItems, KFRend = window.KFRenderer;

const G = {
  mode: 'menu',            // menu | match | over | paused | profile | wardrobe | rules
  matchMode: 'friendly',   // friendly | training | 2p | team
  view: 'ots',             // ots | pov | side (người dùng chọn)
  viewBeforeReplay: 'ots',
  replaying: false, // true chỉ khi vừa có ippon (đang chiếu replay góc ngang)
  paused: false,
  profile: KFProf.loadProfile(),
  loadout: KFI.loadLoadout(),
  room: null,              // room.js (chế độ đội)
  teamPending: [],         // kết quả bout chờ ghi khi đội xong
  teamLog: [],
  ipponTypes: { p1: [], p2: [] },
  lastIpponLabel: '',
  bigText: null, bigTextT: 0,
  blockAt: null, blockT: 0,
  bannerTimer: null,
  strafe: 0,               // lệch ngang hiển thị (-1..1), không đổi dist
  aiRankIdx: 0             // hạng AI (0..4) suy từ hạng điểm của người chơi
};
function aiRankIdxFromProfile() {
  const r = KFP.rankFromPoints(G.profile.points.total).index; // 0..11
  return clamp(Math.floor(r / 3), 0, 4); // 9Kyu->0 ... 3Dan->4 (xấp xỉ)
}
const OPP_RANK_12 = [0, 2, 5, 8, 11]; // hạng 12-bậc tương ứng của AI từng nấc

let match = null;
const canvas = $('game');
const renderer = new KFRend.Renderer(canvas);
let rendererReady = false;
renderer.load().then(() => {
  rendererReady = true;
  renderer.applyLoadout(G.loadout, KFI.resolveColors(G.loadout)); // A7: tô đồ đã trang bị
});

/* A8/A9: màn ngang điện thoại — nâng mặt đất trong canvas để chân nhân vật
   không bị cụm nút cảm ứng (phủ dưới sân) che. Cùng breakpoint với media
   query landscape trong style.css. lift tính bằng px canvas (canvas 960×540).
   A9: lift 115 → 100 (nút phone nhỏ lại: 52px → 48px), P1 thu còn 0.71H
   (renderer.compact) để vừa khung 390px: chân P1 đo live phải ở trên đỉnh
   nút, đầu P2 vẫn thấy phía trên đầu P1 ở cự ly bắt đầu (d=260). */
function updateMobileLift() {
  const compact = window.matchMedia('(orientation: landscape) and (max-height: 500px)').matches;
  renderer.compact = compact;
  renderer.lift = compact ? 100 : 0;
}
updateMobileLift();
window.addEventListener('resize', updateMobileLift);
window.addEventListener('orientationchange', updateMobileLift);

/* ---------- Banner & HUD ---------- */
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

const TECH_LETTER = { men: 'M', kote: 'K', do: 'D', tsuki: 'T', hansoku: 'H' };

function updateHUD() {
  if (!match) return;
  const P1 = match.p1, P2 = match.p2;
  $('p1-name').textContent = P1.name;
  $('p2-name').textContent = P2.name;
  $('p1-rank').textContent = P1.rankLabel || '';
  $('p2-rank').textContent = P2.rankLabel || '';
  $('p1-kamae').textContent = P1.kamae === 'jodan' ? 'JODAN 上段' : (P1.kamae === 'nitou' ? 'NITOU 二刀' : 'CHUDAN 中段');
  $('p2-kamae').textContent = P2.kamae === 'jodan' ? 'JODAN 上段' : (P2.kamae === 'nitou' ? 'NITOU 二刀' : 'CHUDAN 中段');
  for (let i = 0; i < 2; i++) {
    const c1 = $('p1-c' + i), c2 = $('p2-c' + i);
    c1.classList.toggle('won', P1.score > i);
    c2.classList.toggle('won', P2.score > i);
    c1.textContent = P1.score > i ? (TECH_LETTER[G.ipponTypes.p1[i]] || '') : '';
    c2.textContent = P2.score > i ? (TECH_LETTER[G.ipponTypes.p2[i]] || '') : '';
  }
  $('p1-sta').style.width = clamp(P1.stamina, 0, 100) + '%';
  $('p2-sta').style.width = clamp(P2.stamina, 0, 100) + '%';
  $('p1-com').style.width = clamp(P1.composure, 0, 100) + '%';
  $('p2-com').style.width = clamp(P2.composure, 0, 100) + '%';
  $('p1-sem').style.width = clamp(P1.semeGauge, 0, 100) + '%';
  $('p2-sem').style.width = clamp(P2.semeGauge, 0, 100) + '%';
  $('timer').textContent = G.matchMode === 'training' ? '∞' : fmtTime(match.time);
  $('timer').classList.toggle('encho', match.encho);
  $('clock-seal').classList.toggle('encho', match.encho);
  $('clock-sub').textContent = match.encho ? 'ENCHO' : '';
  // Thước maai DỌC (§11): xa = trên, gần = dưới; vùng issoku rộng hơn khi P1 ở jodan
  const r = match.issokuRange(P1.kamae);
  $('maai-vtoma').style.flex = String(460 - r.max);
  $('maai-vissoku').style.flex = String(r.max - r.min);
  $('maai-vchika').style.flex = String(r.min - 55);
  const z = match.maaiZone();
  $('maai-vlabel').textContent = z === 'toma' ? '遠' : (z === 'chika' ? '近' : '一');
  const d = clamp(match.dist(), 55, 460);
  $('maai-vmarker').style.bottom = ((460 - d) / (460 - 55) * 100) + '%';
  const rank = KFP.rankFromPoints(G.profile.points.total);
  $('menu-rank').textContent = rank.name;
  $('menu-wins').textContent = G.profile.single.wins > 0 ? '· ' + G.profile.single.wins + ' trận thắng' : '';
  $('view-label').textContent = G.view === 'ots' ? 'Sau lưng' : (G.view === 'pov' ? 'Góc nhìn thứ nhất' : 'Góc ngang');
}

/* ---------- Screens ---------- */
function show(id) { $(id).classList.remove('hidden'); }
function hide(id) { $(id).classList.add('hidden'); }
function showMenu() {
  G.mode = 'menu'; G.paused = false; G.room = null; G.teamPending = []; G.teamLog = [];
  hideBanner();
  ['rules', 'over', 'pause', 'profile', 'wardrobe'].forEach(hide);
  show('menu');
  setStyle(G.loadout.style || 'ittou'); // đồng bộ nút chọn kiểu kiếm
  if (!match) {
    match = KF.createMatch({ mode: 'friendly', rankIdx: 0, p1Sword: KFI.getEquippedSword(G.loadout) });
    match.resetPositions();
  }
  updateHUD();
}

/* ---------- Match events -> âm thanh / banner / hiệu ứng / profile ---------- */
let curMatchStats = null; // {ippons:[], parryAttempts}
function handleMatchEvent(ev) {
  switch (ev.kind) {
    case 'sound': {
      const fn = { snap: 'snap', clang: 'clang', kiai: 'kiai', taiko: 'taiko', step: 'step', whoosh: 'whoosh' }[ev.name];
      if (fn) AudioSys[fn](ev.vol || 1);
      break;
    }
    case 'banner': showBanner(ev.main, ev.sub, ev.cls, ev.dur); break;
    case 'phase':
      // Chỉ khôi phục góc nhìn sau replay ippon; rei -> fight đầu trận không
      // reset (người chơi đổi góc trong lúc rei phải được giữ).
      if (ev.phase === 'fight' && G.replaying) { G.view = G.viewBeforeReplay; G.replaying = false; }
      break;
    case 'ippon': {
      const side = ev.fighter;
      // Ippon ghi điểm: xóa hẳn chữ lớn trước đó (Blocking! / No point /
      // khóa) + mọi floater đang hiện — chỉ còn banner IPPON! + Replay.
      G.bigText = null; G.bigTextT = 0;
      G.blockAt = null; G.blockT = 0;
      if (match && match.floaters) match.floaters.length = 0;
      G.ipponTypes[side].push(ev.type);
      G.lastIpponLabel = ev.label;
      if (curMatchStats) curMatchStats.ippons.push({ type: ev.type, perfect: ev.perfect, fighter: side });
      G.viewBeforeReplay = G.view;
      G.replaying = true;
      break;
    }
    case 'blocked': {
      const L = renderer.layout(G.view, match, G.strafe);
      const a = renderer.anchorFor(match, match[ev.fighter === 'p1' ? 'p1' : 'p2'].x, L, G.view);
      G.bigText = { text: ev.type === 'tsuki' ? 'Tsuki blocked' : (KF.STRIKES[ev.type] ? KF.STRIKES[ev.type].name + ' — No point' : 'Blocking!'), sub: 'Blocking!', color: '#fffdf6' };
      G.bigTextT = 0.9;
      G.blockAt = { x: a.x, y: a.y - 20 };
      G.blockT = 0.9;
      break;
    }
    case 'parry': {
      if (curMatchStats) curMatchStats.parryAttempts++;
      const L = renderer.layout(G.view, match, G.strafe);
      const a = renderer.anchorFor(match, match[ev.fighter === 'p1' ? 'p1' : 'p2'].x, L, G.view);
      G.bigText = { text: 'Blocking!', sub: 'Parry — phản đòn ngay!', color: '#1f3a5f' };
      G.bigTextT = 0.9;
      G.blockAt = { x: a.x, y: a.y - 20 };
      G.blockT = 0.9;
      break;
    }
    case 'locked':
      G.bigText = ev.reason === 'kamae-locked-nitou'
        ? { text: 'Nitou — khóa trong trận', sub: 'Đã chọn 2 kiếm, không đổi thế', color: '#c0392b' }
        : { text: 'Không đánh được', sub: 'Tsuki khóa ở Jodan', color: '#c0392b' };
      G.bigTextT = 1.0;
      break;
    case 'match_end':
      onMatchEnd(ev);
      break;
    default: break;
  }
}

function finisherTypeOf(side) {
  const ips = (curMatchStats && curMatchStats.ippons) || [];
  for (let i = ips.length - 1; i >= 0; i--) {
    if (ips[i].fighter === side && ips[i].type && KF.STRIKES[ips[i].type]) return ips[i].type;
  }
  return null;
}

function onMatchEnd(ev) {
  const youWon = ev.winner === 'p1';
  const shutout = ev.shutout;
  const p1sum = ev.p1, p2sum = ev.p2;
  const finisher = finisherTypeOf('p1');
  const oppFinisher = finisherTypeOf('p2');
  const ips = ((curMatchStats && curMatchStats.ippons) || []).filter(ip => ip.fighter === 'p1');

  if (G.matchMode === 'friendly') {
    const res = KFP.pointsForSingle({
      won: ev.winner === null ? null : youWon,
      shutout,
      myRankIdx: KFP.rankFromPoints(G.profile.points.total).index,
      oppRankIdx: OPP_RANK_12[G.aiRankIdx]
    });
    KFProf.recordMatch(G.profile, {
      mode: 'single', won: ev.winner === null ? null : youWon, shutout,
      pointsDelta: res.delta,
      ippons: ips,
      strikesUsed: p1sum.strikesUsed,
      finisherType: youWon ? finisher : null,
      oppFinisherType: !youWon ? oppFinisher : null,
      seme: p1sum.semeCount, kuzushi: p1sum.kuzushiCount, feint: p1sum.feintCount,
      parrySuccess: p1sum.parrySuccess, parryCounter: p1sum.parryCounter,
      parryAttempts: curMatchStats ? curMatchStats.parryAttempts : 0,
      kamaeTime: p1sum.kamaeTime, moveFwdT: p1sum.moveFwdT, moveBackT: p1sum.moveBackT,
      fightSec: match.timeSec
    }, KFP);
    KFProf.saveProfile(G.profile);
    G.aiRankIdx = aiRankIdxFromProfile();
    showOver(ev, res);
  } else if (G.matchMode === 'team' && G.room) {
    // Ghi bout vào room; điểm đội ghi dồn khi trận đội xong.
    const boutWinner = ev.winner === 'p1' ? 'A' : (ev.winner === 'p2' ? 'B' : 'draw');
    const decisive = G.room.isDecisiveBout() && boutWinner === 'A';
    G.teamPending.push({
      bout: boutWinner === 'A' ? 'win' : (boutWinner === 'draw' ? 'draw' : 'loss'),
      shutout, decisive,
      ippons: ips.slice(), strikesUsed: p1sum.strikesUsed,
      finisherType: boutWinner === 'A' ? finisher : null,
      oppFinisherType: boutWinner === 'B' ? oppFinisher : null,
      seme: p1sum.semeCount, kuzushi: p1sum.kuzushiCount, feint: p1sum.feintCount,
      parrySuccess: p1sum.parrySuccess, parryCounter: p1sum.parryCounter,
      parryAttempts: curMatchStats ? curMatchStats.parryAttempts : 0,
      kamaeTime: p1sum.kamaeTime, moveFwdT: p1sum.moveFwdT, moveBackT: p1sum.moveBackT,
      fightSec: match.timeSec
    });
    const r = G.room.recordBoutResult(boutWinner);
    G.teamLog.push('Bout ' + (G.room.boutResults.length) + ': ' +
      (boutWinner === 'draw' ? 'Hòa' : 'Đội ' + boutWinner + ' thắng') +
      ' (' + ev.score[0] + '–' + ev.score[1] + ')');
    if (r.phase === 'done') {
      finishTeamMatch(r.winner);
    } else if (r.phase === 'daihyo') {
      showBanner('DAIHO-SEN! 代表戦', 'Hòa số bout — 1 bout phụ quyết định!', 'red', 2000);
      setTimeout(() => startNextTeamBout(), 1600);
    } else {
      setTimeout(() => startNextTeamBout(), 1200);
    }
    showOver(ev, null, true); // hiện bảng bout rồi tự chuyển bout sau
  } else {
    showOver(ev, null);
  }
}

function finishTeamMatch(teamWinner) {
  const teamWon = teamWinner === 'A';
  let totalDelta = 0;
  G.teamPending.forEach(b => {
    const res = KFP.pointsForTeam({
      bout: b.bout, teamWon, shutout: b.shutout, decisive: b.decisive
    });
    totalDelta += res.delta;
    KFProf.recordMatch(G.profile, {
      mode: 'team', won: teamWon, bout: b.bout, teamWon,
      shutout: b.shutout, daihyoWin: false,
      pointsDelta: res.delta,
      ippons: b.ippons, strikesUsed: b.strikesUsed,
      finisherType: b.finisherType, oppFinisherType: b.oppFinisherType,
      seme: b.seme, kuzushi: b.kuzushi, feint: b.feint,
      parrySuccess: b.parrySuccess, parryCounter: b.parryCounter,
      parryAttempts: b.parryAttempts,
      kamaeTime: b.kamaeTime, moveFwdT: b.moveFwdT, moveBackT: b.moveBackT,
      fightSec: b.fightSec
    }, KFP);
  });
  if (teamWinner && G.room && G.room.daihyoWinner) {
    // Thắng daihyo-sen: kỷ lục riêng
    G.profile.records.daihyoWins++;
  }
  KFProf.saveProfile(G.profile);
  G.aiRankIdx = aiRankIdxFromProfile();
  const over = $('over');
  $('over-title').textContent = teamWon ? 'ĐỘI BẠN THẮNG!' : 'ĐỘI BẠN THUA';
  $('over-title').style.color = teamWon ? '#a67c00' : '#c0392b';
  $('over-sub').textContent = 'Tỉ số bout: ' + G.room.boutsWon.A + '–' + G.room.boutsWon.B +
    (G.room.daihyoWinner ? ' · Daihyo-sen: đội ' + G.room.daihyoWinner : '');
  $('over-stats').innerHTML = G.teamLog.map(s => '· ' + s).join('<br>') +
    '<br>Điểm hạng (đội): ' + (totalDelta >= 0 ? '+' : '') + totalDelta +
    '<br>Hạng hiện tại: <b>' + KFP.rankFromPoints(G.profile.points.total).name + '</b>';
  show('over');
  G.mode = 'over';
}

function showOver(ev, pointsRes, isTeamBout) {
  G.mode = 'over';
  if (ev.reason === 'draw') {
    $('over-title').textContent = 'HIKIWAKI! 引き分け';
    $('over-title').style.color = '#2b2620';
    $('over-sub').textContent = ev.sub || '';
  } else {
    const youWon = ev.winner === 'p1';
    $('over-title').textContent = ev.reason === 'hantei' ? (youWon ? 'HANTEI — Bạn thắng!' : 'HANTEI — Bạn thua') : (youWon ? 'KACHI! 勝ち' : 'MAKE! 負け');
    $('over-title').style.color = youWon ? '#a67c00' : '#c0392b';
    $('over-sub').textContent = ev.sub || '';
  }
  let stats = 'Tỉ số: ' + ev.score[0] + ' — ' + ev.score[1] + '<br>';
  if (ev.ipponLog.length) stats += 'Các ippon:<br>' + ev.ipponLog.map(s => '· ' + s).join('<br>');
  if (pointsRes) {
    stats += '<br>Điểm hạng: ' + (pointsRes.delta >= 0 ? '+' : '') + pointsRes.delta +
      ' (' + pointsRes.detail.join(' · ') + ')' +
      '<br>Hạng hiện tại: <b>' + KFP.rankFromPoints(G.profile.points.total).name + '</b>';
  }
  if (isTeamBout) {
    stats += '<br><br>' + G.teamLog.map(s => '· ' + s).join('<br>') +
      '<br><i>Bout tiếp theo bắt đầu sau giây lát…</i>';
    $('btn-rematch').style.display = 'none';
  } else {
    $('btn-rematch').style.display = '';
  }
  $('over-stats').innerHTML = stats;
  show('over');
  updateHUD();
}

/* ---------- Tạo / bắt đầu trận ---------- */
/* Kiểu kiếm (A6): chọn ở menu trước trận, lưu vào loadout, khóa trong trận. */
function setStyle(style) {
  G.loadout.style = style;
  KFI.saveLoadout(G.loadout);
  $('btn-style-ittou').classList.toggle('active', style === 'ittou');
  $('btn-style-nitou').classList.toggle('active', style === 'nitou');
}
function newMatch(mode, extra) {
  extra = extra || {};
  G.aiRankIdx = aiRankIdxFromProfile();
  curMatchStats = { ippons: [], parryAttempts: 0 };
  G.ipponTypes = { p1: [], p2: [] };
  match = KF.createMatch(Object.assign({
    mode: mode === 'team' ? 'friendly' : mode,
    rankIdx: G.aiRankIdx,
    p1Style: G.loadout.style,
    p2Style: 'ittou',
    p1Sword: KFI.getEquippedSword(G.loadout),
    // A7: đồ là của riêng từng người — đối thủ AI dùng tre thường mặc định.
    p2Sword: KFI.getSwordById('bamboo'),
    onEvent: handleMatchEvent
  }, extra));
  return match;
}

function startMatch(mode, extra) {
  G.matchMode = mode;
  G.matchExtra = extra || null; // Đấu lại giữ nguyên trận đặc biệt (vd Musashi)
  G.room = null; G.teamPending = []; G.teamLog = [];
  newMatch(mode, extra);
  hide('menu'); hide('over'); hide('pause'); hide('rules'); hide('profile'); hide('wardrobe');
  match.start();
  G.mode = 'match';
  G.view = 'ots';
  G.replaying = false;
  updateHUD();
}

function startTeam(size) {
  G.matchMode = 'team';
  G.room = KFR.createRoom({ size, teamA: ['Bạn'], teamB: null });
  G.teamPending = []; G.teamLog = [];
  hide('menu'); hide('over'); hide('pause'); hide('rules'); hide('profile'); hide('wardrobe');
  G.mode = 'match';
  startNextTeamBout();
}

function startNextTeamBout() {
  const room = G.room;
  if (!room) return;
  G.mode = 'match';
  const bout = room.currentBout();
  if (!bout) return;
  hide('over');
  // Bout của người chơi (Senpo) hoặc daihyo: đánh live. Các bout
  // còn lại của đội A: bot trong đội tự đánh — mô phỏng nhanh.
  const isUserBout = (room.phase === 'daihyo') || bout.index === 0;
  if (!isUserBout) {
    const winner = Math.random() < 0.5 ? 'A' : 'B';
    const shut = Math.random() < 0.15;
    G.teamPending.push({
      bout: winner === 'A' ? 'win' : 'loss', shutout: shut, decisive: false,
      ippons: [], strikesUsed: { men: 0, kote: 0, do: 0, tsuki: 0 },
      finisherType: null, oppFinisherType: null,
      seme: 0, kuzushi: 0, feint: 0, parrySuccess: 0, parryCounter: 0, parryAttempts: 0,
      kamaeTime: { chudan: 0, jodan: 0, nitou: 0 }, moveFwdT: 0, moveBackT: 0, fightSec: 0
    });
    const r = room.recordBoutResult(winner);
    G.teamLog.push('Bout ' + (room.boutResults.length) + ' (' + bout.position + ', ' + bout.a.name + ' vs ' + bout.b.name + '): ' +
      (winner === 'A' ? 'Đội bạn thắng' : 'Đội bạn thua') + (shut ? ' 2–0' : ''));
    showBanner('Bout ' + room.boutResults.length, bout.a.name + ' vs ' + bout.b.name + ' — ' + (winner === 'A' ? 'Đội bạn thắng' : 'Đội bạn thua'), '', 1400);
    if (r.phase === 'done') { setTimeout(() => finishTeamMatch(r.winner), 1400); return; }
    if (r.phase === 'daihyo') { setTimeout(() => startNextTeamBout(), 1400); return; }
    setTimeout(() => startNextTeamBout(), 1400);
    return;
  }
  curMatchStats = { ippons: [], parryAttempts: 0 };
  G.ipponTypes = { p1: [], p2: [] };
  const m = room.startBout((b) => KF.createMatch({
    mode: 'friendly', rankIdx: G.aiRankIdx,
    p1Name: room.phase === 'daihyo' ? 'Bạn (Daihyo)' : 'Bạn (' + b.position.split(' ')[0] + ')',
    p2Name: b.b.name,
    p1Style: G.loadout.style,
    p1Sword: KFI.getEquippedSword(G.loadout),
    p2Sword: KFI.getSwordById('bamboo'), // A7: đồ là của riêng từng người
    onEvent: handleMatchEvent
  }));
  match = m;
  match.p1.rankLabel = KFP.rankFromPoints(G.profile.points.total).name;
  match.p2.rankLabel = KF.RANKS[G.aiRankIdx].name;
  G.view = 'ots';
  updateHUD();
}

function togglePause() {
  if (G.mode !== 'match') return;
  G.paused = !G.paused;
  if (match) match.paused = G.paused;
  if (G.paused) show('pause'); else hide('pause');
}

/* ---------- Input (§2b) ---------- */
const keys = {};
const input = {
  fwd: false, back: false, strafeL: false, strafeR: false,
  seme: false, p2Move: 0, p2Seme: false,
  joyMove: 0, joyStrafe: 0, touchSeme: false
};

function readMoveInput() {
  if (!match) return { p1Move: 0, p1Seme: false, p2Move: 0, p2Seme: false };
  if (G.matchMode === '2p') {
    // 2P giữ map v1: P1 A/D, P2 ←/→
    let m1 = 0;
    if (keys['KeyD']) m1 = 1; else if (keys['KeyA']) m1 = -1;
    let m2 = 0;
    if (keys['ArrowLeft']) m2 = 1; else if (keys['ArrowRight']) m2 = -1;
    return { p1Move: m1, p1Seme: !!(keys['KeyS'] || keys['ShiftLeft']), p2Move: m2, p2Seme: !!(keys['KeyL'] || keys['ShiftRight']) };
  }
  const fwd = (input.fwd || input.joyMove > 0.3) ? 1 : 0;
  const back = (input.back || input.joyMove < -0.3) ? 1 : 0;
  const strafe = clamp(
    (input.strafeR ? 1 : 0) - (input.strafeL ? 1 : 0) + input.joyStrafe, -1, 1);
  G.strafe = G.strafe * 0.85 + strafe * 0.15; // lệch ngang mượt, chỉ hiển thị
  return {
    p1Move: fwd - back,
    p1Seme: !!(input.seme || keys['ShiftLeft'] || keys['ShiftRight'] || input.touchSeme),
    p2Move: 0, p2Seme: false
  };
}

function tryFwdFumikomi() {
  if (!match || G.matchMode === '2p') return;
  // match.js giữ cửa sổ đúp 320ms + kiểm state/stamina — chỉ gọi 1 cổng duy nhất
  match.tryFumikomi(match.p1);
}

window.addEventListener('keydown', e => {
  if (e.repeat) { if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); return; }
  AudioSys.ensure();
  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;

  if (G.mode === 'menu') {
    if (e.code === 'Enter') startMatch('friendly');
    return;
  }
  if (G.mode === 'over') return;
  if (e.code === 'Escape') { togglePause(); return; }
  if (e.code === 'KeyM') { AudioSys.toggleMute(); return; }
  if (e.code === 'KeyV' && G.matchMode !== '2p' && G.mode === 'match') {
    cycleView(); return;
  }
  if (G.paused || !match || match.phase !== 'fight') return;

  if (G.matchMode === '2p') {
    // Map v1 (P1: A/D + F/G/H/T + V parry + R kamae + Y kiai;
    //        P2: ←/→ + I/O/P/U + Enter parry + K kamae + J kiai)
    if (e.code === 'KeyD') match.tryFumikomi(match.p1);
    if (e.code === 'ArrowLeft') match.tryFumikomi(match.p2);
    if (e.code === 'KeyF') match.doStrike(match.p1, 'men');
    if (e.code === 'KeyG') match.doStrike(match.p1, 'kote');
    if (e.code === 'KeyH') match.doStrike(match.p1, 'do');
    if (e.code === 'KeyT') match.doStrike(match.p1, 'tsuki');
    if (e.code === 'KeyV') match.doParry(match.p1);
    if (e.code === 'KeyR') match.doKamae(match.p1);
    if (e.code === 'KeyY') match.doKiai(match.p1);
    if (e.code === 'KeyI') match.doStrike(match.p2, 'men');
    if (e.code === 'KeyO') match.doStrike(match.p2, 'kote');
    if (e.code === 'KeyP') match.doStrike(match.p2, 'do');
    if (e.code === 'KeyU') match.doStrike(match.p2, 'tsuki');
    if (e.code === 'Enter') match.doParry(match.p2);
    if (e.code === 'KeyK') match.doKamae(match.p2);
    if (e.code === 'KeyJ') match.doKiai(match.p2);
    return;
  }

  // 1 người: W/↑ tiến (đúp = fumikomi), S/↓ lùi, A/D đi vòng
  if (e.code === 'KeyW' || e.code === 'ArrowUp') { input.fwd = true; tryFwdFumikomi(); }
  if (e.code === 'KeyS' || e.code === 'ArrowDown') input.back = true;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.strafeL = true;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') input.strafeR = true;
  if (e.code === 'KeyJ') match.doStrike(match.p1, 'men');
  if (e.code === 'KeyK') match.doStrike(match.p1, 'kote');
  if (e.code === 'KeyL') match.doStrike(match.p1, 'do');
  if (e.code === 'KeyU') match.doStrike(match.p1, 'tsuki');
  if (e.code === 'Space') match.doParry(match.p1);
  if (e.code === 'KeyC') match.doKamae(match.p1);
  if (e.code === 'KeyH') match.doKiai(match.p1);
});
window.addEventListener('keyup', e => {
  keys[e.code] = false;
  if (e.code === 'KeyW' || e.code === 'ArrowUp') input.fwd = false;
  if (e.code === 'KeyS' || e.code === 'ArrowDown') input.back = false;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.strafeL = false;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') input.strafeR = false;
});
window.addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
  input.fwd = input.back = input.strafeL = input.strafeR = false;
  input.joyMove = 0; input.joyStrafe = 0; input.touchSeme = false;
});

function cycleView() {
  G.view = G.view === 'ots' ? 'pov' : (G.view === 'pov' ? 'side' : 'ots');
  updateHUD();
}

/* ---------- Touch: joystick + nút ---------- */
function bindHold(id, down, up) {
  const el = $(id);
  if (!el) return;
  const on = e => { e.preventDefault(); AudioSys.ensure(); el.classList.add('held'); down(); };
  const off = e => { e.preventDefault(); el.classList.remove('held'); if (up) up(); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointerleave', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('contextmenu', e => e.preventDefault());
}
function bindTap(id, fn) {
  const el = $(id);
  if (!el) return;
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); AudioSys.ensure();
    if (match) fn();
  });
}
bindTap('ctl-men', () => match.doStrike(match.p1, 'men'));
bindTap('ctl-kote', () => match.doStrike(match.p1, 'kote'));
bindTap('ctl-do', () => match.doStrike(match.p1, 'do'));
bindTap('ctl-tsuki', () => match.doStrike(match.p1, 'tsuki'));
bindTap('ctl-parry', () => match.doParry(match.p1));
bindHold('ctl-seme', () => { input.touchSeme = true; }, () => { input.touchSeme = false; });
bindTap('ctl-kamae', () => match.doKamae(match.p1));
bindTap('ctl-kiai', () => match.doKiai(match.p1));
bindTap('ctl-camera', () => { if (G.matchMode !== '2p') cycleView(); });

// Joystick: kéo lên/xuống = tiến/lùi, kéo ngang = đi vòng
(function () {
  const joy = $('joystick');
  if (!joy) return;
  const knob = $('joy-knob');
  let active = null;
  function setKnob(dx, dy) {
    knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  }
  function update(e) {
    const r = joy.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = (e.clientX - cx) / (r.width / 2);
    let dy = (e.clientY - cy) / (r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    input.joyMove = -dy;       // kéo lên = tiến
    input.joyStrafe = dx;      // kéo ngang = đi vòng
    setKnob(dx * 26, dy * 26);
    if (dy < -0.85) tryFwdFumikomi();
  }
  joy.addEventListener('pointerdown', e => {
    e.preventDefault(); AudioSys.ensure();
    active = e.pointerId;
    joy.setPointerCapture(active);
    update(e);
  });
  joy.addEventListener('pointermove', e => { if (active === e.pointerId) update(e); });
  const end = e => {
    if (active === e.pointerId) {
      active = null;
      input.joyMove = 0; input.joyStrafe = 0;
      setKnob(0, 0);
    }
  };
  joy.addEventListener('pointerup', end);
  joy.addEventListener('pointercancel', end);
})();

/* ---------- Menu / overlay buttons ---------- */
$('btn-mode-friendly').addEventListener('click', () => startMatch('friendly'));
$('btn-mode-musashi').addEventListener('click', () => startMatch('friendly', {
  p2Name: 'Musashi 二刀', p2Style: 'nitou', rankIdx: 4, p2RankLabel: '3 Dan'
}));
$('btn-style-ittou').addEventListener('click', () => setStyle('ittou'));
$('btn-style-nitou').addEventListener('click', () => setStyle('nitou'));
$('btn-mode-training').addEventListener('click', () => startMatch('training'));
$('btn-mode-2p').addEventListener('click', () => startMatch('2p'));
$('btn-team-3v3').addEventListener('click', () => startTeam(3));
$('btn-team-5v5').addEventListener('click', () => startTeam(5));
$('btn-profile').addEventListener('click', () => { hide('menu'); renderProfile(); show('profile'); G.mode = 'profile'; });
$('btn-profile-close').addEventListener('click', () => { hide('profile'); showMenu(); });
$('btn-wardrobe').addEventListener('click', () => { hide('menu'); renderWardrobe(); show('wardrobe'); G.mode = 'wardrobe'; });
$('btn-wardrobe-close').addEventListener('click', () => {
  hide('wardrobe');
  if (G.loadoutDirty) { match = null; G.loadoutDirty = false; } // trận menu tạo lại với kiếm mới
  showMenu();
});
$('btn-rules').addEventListener('click', () => { hide('menu'); show('rules'); G.mode = 'rules'; });
$('btn-rules-close').addEventListener('click', () => { hide('rules'); if (G.mode === 'rules') showMenu(); });
$('btn-rotate-dismiss').addEventListener('click', () => { $('rotate-hint').style.display = 'none'; });
$('btn-rematch').addEventListener('click', () => {
  hide('over');
  if (G.matchMode === 'team' && G.room) startTeam(G.room.size);
  else startMatch(G.matchMode, G.matchExtra);
});
$('btn-to-menu').addEventListener('click', () => { hide('over'); showMenu(); });
$('btn-resume').addEventListener('click', () => togglePause());
$('btn-quit').addEventListener('click', () => { hide('pause'); showMenu(); });
$('btn-mute').addEventListener('click', () => AudioSys.toggleMute());
$('btn-pause').addEventListener('click', () => togglePause());
$('btn-camera').addEventListener('click', () => { if (G.matchMode !== '2p') cycleView(); });
$('btn-mute').textContent = AudioSys.muted ? '🔇' : '🔊';

/* ---------- Màn Hồ sơ (DUY NHẤT 1 bảng chỉ số) ---------- */
function pct(x) { return Math.round(x * 100) + '%'; }
function barRow(label, frac) {
  return '<div class="pv-row"><span>' + label + '</span><div class="pv-bar"><i style="width:' + Math.round(frac * 100) + '%"></i></div><b>' + pct(frac) + '</b></div>';
}
function renderProfile() {
  const v = KFProf.computeView(G.profile, KFP);
  const r = v.rank;
  $('pf-rank').textContent = r.name;
  $('pf-shogo').textContent = v.shogo ? 'Shogo: ' + v.shogo : '—';
  $('pf-points').style.width = (r.pointsInTier / 100 * 100) + '%';
  $('pf-points-label').textContent = r.pointsToNext === 0
    ? 'Đã đạt hạng cao nhất (3 Dan)'
    : r.pointsInTier + ' / 100 điểm — còn ' + r.pointsToNext + ' điểm lên ' + (KFP.RANK_LADDER[r.index + 1] || '');
  $('pf-single').textContent = v.single.wins + ' thắng · ' + v.single.losses + ' thua · ' + v.single.draws + ' hòa';
  $('pf-team').textContent = v.team.wins + ' thắng · ' + v.team.losses + ' thua · ' + v.team.draws + ' hòa' +
    ' (bout: ' + v.team.boutsWon + ' thắng / ' + v.team.boutsLost + ' thua / ' + v.team.boutsDrawn + ' hòa)';
  $('pf-streak').textContent = 'Hiện tại: ' + v.streak.current + ' · Dài nhất: ' + v.streak.best;
  $('pf-badges').innerHTML = v.badges.length
    ? v.badges.map(b => '<span class="badge">' + b.name + '</span>').join(' ')
    : '<span class="dim">Chưa có huy hiệu</span>';
  $('pf-records').innerHTML =
    'Tổng ippon: <b>' + v.records.totalIppon + '</b> · Ippon PERFECT: <b>' + v.records.perfectIppon + '</b><br>' +
    'Thắng trắng 2–0: <b>' + v.records.shutouts + '</b> · Thắng daihyo-sen: <b>' + v.records.daihyoWins + '</b>';
  const strikeNames = { men: 'Men 面', kote: 'Kote 小手', do: 'Do 胴', tsuki: 'Tsuki 突き', harai: 'Harai 払い' };
  $('pf-strikes').innerHTML = Object.keys(strikeNames).map(t =>
    barRow(strikeNames[t], v.strikeShare[t] || 0)).join('');
  $('pf-finisher').textContent = v.favoriteFinisher
    ? strikeNames[v.favoriteFinisher] + ' (' + v.favoriteFinisherCount + ' ippon)'
    : '—';
  $('pf-winrate').innerHTML = Object.keys(strikeNames).map(t => {
    const w = v.winRateByStrike[t];
    return '<div class="pv-row"><span>' + strikeNames[t] + '</span><b>' + (w === null ? '—' : pct(w)) + '</b></div>';
  }).join('');
  $('pf-seme').innerHTML = 'Seme: ' + v.semeCount + ' · Kuzushi: ' + v.kuzushiCount +
    ' · Feint: ' + v.feintCount + '<br>' +
    'Parry: ' + v.parry.success +
    (v.parry.attempts ? ' (' + pct(v.parry.rate) + ' / ' + v.parry.attempts + ')' : '') +
    ' · Phản đòn: ' + v.parry.counter;
  $('pf-kamae').innerHTML = barRow('Chudan 中段', v.kamaeShare.chudan) +
    barRow('Jodan 上段', v.kamaeShare.jodan) + barRow('Nitou 二刀', v.kamaeShare.nitou);
  $('pf-tempo').textContent = 'Đòn/phút: ' + v.strikesPerMinute.toFixed(1) +
    ' · Tiến: ' + (v.advanceShare === null ? '—' : pct(v.advanceShare)) +
    ' / Lùi: ' + (v.advanceShare === null ? '—' : pct(1 - v.advanceShare)) +
    ' · Số trận: ' + v.matchesPlayed;
}

/* ---------- Màn Tủ đồ (A7) ----------
   Xem trước trên nhân vật ở 3 góc (sau lưng / thứ nhất / ngang),
   trang bị/tháo, lưu localStorage. Đồng bộ server để sẵn ở
   syncLoadoutToServer (stub offline — làm ở giai đoạn online).
   Trang phục + phụ kiện chỉ đổi vẻ ngoài, KHÔNG chỉ số.
   Ngoại lệ duy nhất: kiếm có chỉ số (hiện trên thẻ từng cây). */
const BADGE_NAMES = { sword1: 'Huy hiệu Kiếm Lv1', sword2: 'Huy hiệu Kiếm Lv2', sword3: 'Huy hiệu Kiếm Lv3' };
const CLOTHING_SLOTS = [
  ['keikogi', 'Keikogi'], ['hakama', 'Hakama'], ['men', 'Men'], ['menHimo', 'Men-himo'],
  ['kote', 'Kote'], ['do', 'Do'], ['tare', 'Tare']
];
const ACC_SLOTS = [['sword', 'Ô kiếm'], ['men', 'Ô men'], ['zekken', 'Ô thẻ tên']];
function profileForUnlock() {
  return {
    points: G.profile.points, badges: G.profile.badges,
    rankIndex: KFP.rankFromPoints(G.profile.points.total).index,
    paidOwned: G.profile.paidOwned || []
  };
}
function unlockLabel(item) {
  const u = item.unlock;
  if (!u || u.type === 'default') return '';
  if (u.type === 'rank') return 'Cần ' + (KFP.RANK_LADDER[u.rankIdx] || ('hạng ' + u.rankIdx));
  if (u.type === 'badge') return 'Cần ' + (BADGE_NAMES[u.badge] || u.badge);
  if (u.type === 'paid') return 'Trả phí · sắp bán';
  return '';
}
function lockReasonText(reason) {
  if (reason === 'locked-rank') return 'Chưa đủ hạng để trang bị.';
  if (reason === 'locked-badge') return 'Chưa có huy hiệu cần thiết.';
  if (reason === 'locked-paid') return 'Món trả phí — sắp bán qua Xsolla Web Shop.';
  return 'Không trang bị được.';
}
function findWardrobeItem(kind, slot, id) {
  if (kind === 'sword') return KFI.getSwordById(id);
  if (kind === 'clothing') return KFI.findClothing(slot, id);
  return KFI.findAccessory(slot, id);
}

// 3 renderer xem trước — chia sẻ art đã tô của renderer chính.
let wdRenderers = null, wdPreviewMatch = null;
function ensureWardrobePreviews() {
  if (wdRenderers) return;
  wdRenderers = {};
  for (const [key, id] of [['ots', 'wd-cv-ots'], ['pov', 'wd-cv-pov'], ['side', 'wd-cv-side']]) {
    const cv = $(id);
    const pv = new KFRend.Renderer(cv);
    pv.parts = renderer.parts; pv.ots = renderer.ots;
    pv.shinai = renderer.shinai; pv.bg = renderer.bg;
    pv.loaded = true;
    wdRenderers[key] = pv;
  }
}
function renderWardrobePreviews() {
  if (!rendererReady || !wdRenderers) return;
  // Trận giả đứng yên (idle) để xem trước — không step, không đánh.
  wdPreviewMatch = KF.createMatch({
    mode: 'training', rankIdx: 0,
    p1Style: G.loadout.style, p1Sword: KFI.getEquippedSword(G.loadout),
    p2Sword: KFI.getSwordById('bamboo'), onEvent: () => {}
  });
  wdPreviewMatch.start();
  wdPreviewMatch.phase = 'fight';
  wdPreviewMatch.p1.state = 'idle'; wdPreviewMatch.p1.stateT = 0.2; wdPreviewMatch.p1.stateDur = 1;
  wdPreviewMatch.p2.state = 'idle'; wdPreviewMatch.p2.stateT = 0.2; wdPreviewMatch.p2.stateDur = 1;
  wdPreviewMatch.p1.x = 350; wdPreviewMatch.p2.x = 610;
  wdPreviewMatch.timeSec = 0.6;
  for (const key of ['ots', 'pov', 'side']) {
    wdRenderers[key].draw(key, wdPreviewMatch, { strafe: 0 });
  }
}
function renderWardrobe() {
  const lo = G.loadout;
  const prof = profileForUnlock();
  ensureWardrobePreviews();
  $('wd-name').value = lo.playerName || 'Bạn';
  $('wd-club').value = lo.club || 'Kendo Fight';
  let html = '<div class="wd-sec"><h3>Kiếm — có chỉ số</h3><div class="wd-row">';
  html += KFI.SWORDS.map(s => {
    const unlocked = KFI.isUnlocked(s, prof);
    const eq = s.id === lo.sword;
    return '<button class="wd-item' + (eq ? ' equipped' : '') + (unlocked ? '' : ' locked') +
      '" data-kind="sword" data-id="' + s.id + '">' + s.name + ' ' + s.kanji +
      ' <span class="wd-stat">Tốc ' + s.speed + '/8 · Chính xác ' + s.accuracy + '/8</span>' +
      (eq ? ' ✓' : '') + (unlocked ? '' : ' <span class="wd-lock">🔒 ' + unlockLabel(s) + '</span>') + '</button>';
  }).join('');
  html += '</div><p class="wd-note">Tốc độ = hệ số thời gian vung · Chính xác = hệ số cửa sổ PERFECT. Nitou: daito dùng cây đã trang bị, shoto cố định 0,85×/0,85×.</p></div>';
  for (const [slot, label] of CLOTHING_SLOTS) {
    html += '<div class="wd-sec"><h3>' + label + '</h3><div class="wd-row">';
    html += KFI.CLOTHING[slot].map(c => {
      const unlocked = KFI.isUnlocked(c, prof);
      const eq = lo[slot] === c.id;
      return '<button class="wd-item' + (eq ? ' equipped' : '') + (unlocked ? '' : ' locked') +
        '" data-kind="clothing" data-slot="' + slot + '" data-id="' + c.id + '">' +
        '<span class="sw" style="background:' + c.color + '"></span>' + c.name +
        (eq ? ' ✓' : '') + (unlocked ? '' : ' <span class="wd-lock">🔒 ' + unlockLabel(c) + '</span>') + '</button>';
    }).join('');
    html += '</div></div>';
  }
  for (const [slot, label] of ACC_SLOTS) {
    html += '<div class="wd-sec"><h3>' + label + '</h3><div class="wd-row">';
    html += KFI.ACCESSORIES[slot].map(a => {
      const unlocked = KFI.isUnlocked(a, prof);
      const eq = lo.accessories[slot] === a.id;
      return '<button class="wd-item' + (eq ? ' equipped' : '') + (unlocked ? '' : ' locked') +
        '" data-kind="accessory" data-slot="' + slot + '" data-id="' + a.id + '">' + a.name +
        (eq ? ' ✓' : '') + (unlocked ? '' : ' <span class="wd-lock">🔒 ' + unlockLabel(a) + '</span>') + '</button>';
    }).join('');
    if (lo.accessories[slot]) {
      html += '<button class="wd-item" data-kind="accessory" data-slot="' + slot + '" data-id="">Tháo</button>';
    }
    html += '</div></div>';
  }
  html += '<p class="wd-note">Tối đa 3 phụ kiện, mỗi ô 1 món. Trang phục + phụ kiện chỉ đổi vẻ ngoài, không chỉ số.</p>';
  $('wd-body').innerHTML = html;
  $('wd-status').textContent = '';
  renderWardrobePreviews();
}
$('wd-body').addEventListener('click', (e) => {
  const btn = e.target.closest('.wd-item');
  if (!btn) return;
  const kind = btn.dataset.kind, slot = btn.dataset.slot, id = btn.dataset.id;
  if (btn.classList.contains('locked')) {
    const item = findWardrobeItem(kind, slot, id);
    $('wd-status').textContent = item ? unlockLabel(item) + '.' : 'Chưa mở khóa.';
    return;
  }
  let r;
  if (kind === 'sword') r = KFI.equipSword(G.loadout, id, profileForUnlock());
  else if (kind === 'clothing') r = KFI.equipClothing(G.loadout, slot, id, profileForUnlock());
  else {
    // Bấm món đang đeo = tháo; bấm món khác = đổi (mỗi ô 1 món).
    const cur = G.loadout.accessories[slot];
    r = KFI.equipAccessory(G.loadout, slot, (id && cur === id) ? null : (id || null), profileForUnlock());
  }
  if (!r.ok) { $('wd-status').textContent = lockReasonText(r.reason); return; }
  KFI.saveLoadout(G.loadout);
  KFI.syncLoadoutToServer(G.loadout); // stub offline — để sẵn cho online
  renderer.applyLoadout(G.loadout, KFI.resolveColors(G.loadout));
  if (kind === 'sword') G.loadoutDirty = true; // trận menu tạo lại với kiếm mới
  renderWardrobe();
});
function saveWardrobeName() {
  const name = ($('wd-name').value || '').trim().slice(0, 12) || 'Bạn';
  const club = ($('wd-club').value || '').trim().slice(0, 20) || 'Kendo Fight';
  if (name === G.loadout.playerName && club === G.loadout.club) return;
  G.loadout.playerName = name; G.loadout.club = club;
  KFI.saveLoadout(G.loadout);
  renderer.applyLoadout(G.loadout, KFI.resolveColors(G.loadout));
  renderWardrobePreviews();
}
$('wd-name').addEventListener('change', saveWardrobeName);
$('wd-club').addEventListener('change', saveWardrobeName);

/* ---------- Main loop ---------- */
let lastT = 0;
let hudTick = 0;
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
  lastT = t;
  if (match && G.mode === 'match' && !G.paused) {
    match.step(dt, readMoveInput());
    if (match.phase === 'ippon' && G.view !== 'side') G.view = 'side';
    if (match.phase === 'over') { /* over screen do match_end xử lý */ }
  }
  if (G.bigTextT > 0) G.bigTextT -= dt;
  if (G.blockT > 0) G.blockT -= dt;
  if (match && rendererReady && (G.mode === 'match' || G.mode === 'menu' || G.mode === 'over')) {
    const fx = {
      strafe: G.strafe,
      bigText: G.bigTextT > 0 ? G.bigText : null,
      blockAt: G.blockT > 0 ? G.blockAt : null,
      replayLabel: (match.phase === 'ippon' && G.lastIpponLabel) ? 'Replay · ' + G.lastIpponLabel : null
    };
    renderer.draw(match.phase === 'ippon' ? 'side' : G.view, match, fx);
  }
  // HUD DOM chỉ cập nhật 10Hz (đủ cho đồng hồ 1s + vạch) — giảm layout/paint mỗi frame
  if (match && (++hudTick % 6 === 0)) updateHUD();
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && G.mode === 'match' && !G.paused) togglePause();
});
showMenu();
updateHUD();
requestAnimationFrame(loop);

/* Debug hook cho A5/A6 (không ảnh hưởng game): */
window.KFDebug = { get match() { return match; }, G, renderer };

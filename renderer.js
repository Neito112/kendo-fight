'use strict';
/* KENDO FIGHT v2 — renderer.js
   Port rig2.py (A2) sang canvas:
   - pose_params(): cùng 19 clip, cùng góc/timing theo POSES-STUDY
     (kote vung nhỏ, do chém chéo, tsuki không giơ, furikaburi 45°,
     parry nhỏ, seme vững, feint nửa chừng, fumikomi giữ chudan,
     jodan hidari + katate-men/katate-kote).
   - compose(): thứ tự legs → torso → cap → armL → shinai → armR
     → head; solver 2 tay trên chuôi (1 tay khi katate).
   - 3 chế độ: OTS (pose-swap ảnh back/front), POV, SIDE (rig cutout).
   Tối ưu: parts resize 50% lúc load, vẽ bằng drawImage có transform.
   Chạy node được phần pose_params (không DOM) để test số. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.KFRenderer = factory();
})(typeof self !== 'undefined' ? self : this, function () {

const D = 180 / Math.PI;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const easeOut = x => 1 - Math.pow(1 - x, 3);
const easeIn = x => x * x;
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const STRIKE_T = { men: 0.55, kote: 0.18, do: 0.38, tsuki: -0.02 };

/* pose_params — port trực tiếp từ rig2.py (góc trả về theo ĐỘ,
   như Python; các px đã chia 2 vì parts resize 50%). */
function poseParams(clip, k) {
  const p = { sword: -0.14 * D, ext: 0.55, lean: 0.06 * 45, lunge: 0, crouch: 0, head: 0, bob: 0, shear: 0 };
  if (clip === 'idle') {
    p.bob = Math.sin(k * 6.28) * 3;
    p.sword = (-0.14 + Math.sin(k * 6.28) * 0.02) * D;
  } else if (clip === 'bow') {
    p.lean = lerp(0.06, 0.5, k) * 45;
    p.head = 0;
    p.sword = lerp(-0.14, -0.5, k) * D;
    p.ext = lerp(0.55, 0.4, k);
    p.crouch = 2 * k;
  } else if (clip === 'windup') {
    const e = easeOut(k);
    p.sword = lerp(-0.14, -2.36, e) * D;
    p.lean = lerp(0.06, -0.1, k) * 45;
    p.ext = lerp(0.55, 0.78, k);
    p.crouch = 3 * k;
  } else if (clip === 'strike_men') {
    p.sword = lerp(-2.36, 0.55, easeIn(k)) * D;
    p.lunge = 26 * Math.sin(k * Math.PI) * 2.8;
    p.lean = 0.2 * 45;
    p.ext = 0.95;
    p.crouch = 2;
    p.shear = 120 * Math.sin(k * Math.PI);
  } else if (clip === 'strike_kote') {
    p.sword = lerp(-0.6, 0.18, easeIn(k)) * D;
    p.lunge = 16 * Math.sin(k * Math.PI) * 2.8;
    p.lean = 0.14 * 45;
    p.ext = 0.9;
    p.crouch = 1;
    p.shear = 80 * Math.sin(k * Math.PI);
  } else if (clip === 'strike_do') {
    p.sword = lerp(-1.3, 0.38, easeIn(k)) * D;
    p.lunge = 22 * Math.sin(k * Math.PI) * 2.8;
    p.lean = lerp(-0.08, 0.22, k) * 45;
    p.ext = 0.9;
    p.crouch = 2;
    p.shear = 100 * Math.sin(k * Math.PI);
  } else if (clip === 'strike_tsuki') {
    p.sword = lerp(-0.14, -0.02, k) * D;
    p.lunge = 35 * Math.sin(k * Math.PI) * 2.8;
    p.lean = 0.18 * 45;
    p.ext = 1.0;
    p.crouch = 1;
    p.shear = 150 * Math.sin(k * Math.PI);
  } else if (clip === 'recover') {
    const t = STRIKE_T.men;
    p.sword = lerp(t, -0.14, easeOut(k)) * D;
    p.ext = lerp(0.95, 0.55, k);
    p.lean = lerp(0.2, 0.06, k) * 45;
  } else if (clip === 'parry') {
    p.sword = -0.6 * D;
    p.ext = 0.65;
    p.lean = 0;
  } else if (clip === 'seme') {
    p.lean = 0.17 * 45;
    p.ext = 0.72;
    p.sword = -0.19 * D;
    p.lunge = 6 * 2.8;
  } else if (clip === 'feint') {
    p.lean = 0.12 * 45;
    p.ext = 0.72;
    p.sword = (-0.14 + Math.sin(k * Math.PI) * -0.9) * D;
    p.lunge = 8 * Math.sin(k * Math.PI) * 2.8;
  } else if (clip === 'hit') {
    p.lunge = -20 * (1 - k) * 2.8;
    p.head = -0.15 * D;
    p.lean = -0.08 * 45;
    p.sword = (-0.14 + 0.35) * D;
    p.ext = 0.4;
  } else if (clip === 'zanshin') {
    p.lean = 0.1 * 45;
    p.ext = 0.88;
    p.sword = -0.05 * D;
    p.lunge = 4 * 2.8;
  } else if (clip === 'fumikomi') {
    p.sword = -0.14 * D;
    p.lunge = 40 * Math.sin(Math.min(k * 2, 1) * Math.PI) * 2.8;
    p.ext = 0.7;
    p.crouch = 2;
    p.shear = 180 * Math.sin(Math.min(k * 2, 1) * Math.PI);
  } else if (clip === 'walk') {
    p.bob = 0;
    p.lean = 0.06 * 45;
    p.lunge = 3 * Math.sin(k * 6.28) * 2.8;
  } else if (clip === 'sweep_harai') {
    if (k <= 0.5) {
      p.sword = lerp(-0.14, -0.4, k * 2) * D;
      p.lean = lerp(0.06, -0.05, k * 2) * 45;
    } else {
      const kk = (k - 0.5) * 2;
      p.sword = lerp(-0.4, 0.55, easeIn(kk)) * D;
      p.lean = lerp(-0.05, 0.2, kk) * 45;
      p.lunge = 20 * Math.sin(kk * Math.PI) * 2.8;
      p.shear = 120 * Math.sin(kk * Math.PI);
    }
    p.ext = 0.85;
  } else if (clip === 'jodan_idle') {
    p.sword = -2.36 * D;
    p.lean = 0.1 * 45;
    p.ext = 0.78;
    p.crouch = 1;
    p.jodan = true;
  } else if (clip === 'katate_men') {
    p.sword = lerp(-2.36, 0.55, easeIn(k)) * D;
    p.lunge = 30 * Math.sin(k * Math.PI) * 2.8;
    p.lean = 0.2 * 45;
    p.ext = 0.95;
    p.crouch = 2;
    p.shear = 140 * Math.sin(k * Math.PI);
    p.one_hand = k;
    p.release = smoothstep(0.3, 0.8, k);
    p.jodan = true;
  } else if (clip === 'katate_kote') {
    p.sword = lerp(-2.36, 0.18, easeIn(k)) * D;
    p.lunge = 18 * Math.sin(k * Math.PI) * 2.8;
    p.lean = 0.14 * 45;
    p.ext = 0.9;
    p.crouch = 1;
    p.shear = 90 * Math.sin(k * Math.PI);
    p.one_hand = k;
    p.release = smoothstep(0.3, 0.8, k);
    p.jodan = true;
  } else if (clip === 'nitou_idle') {
    // Nitou kamae (POSES-STUDY §18): daito tay PHẢI chĩa họng đối thủ
    // (như chudan 1 tay), shoto tay TRÁI cầm thấp gần người để thủ.
    p.sword = -0.14 * D;
    p.ext = 0.62;
    p.lean = 0.06 * 45;
    p.bob = Math.sin(k * 6.28) * 3;
    p.nitou = 1;
    p.shoto = -0.5 * D;
  } else if (clip === 'nitou_windup') {
    // Daito giơ NHỎ 1 tay (không furikaburi 2 tay như men).
    const e = easeOut(k);
    p.sword = lerp(-0.14, -0.6, e) * D;
    p.lean = lerp(0.06, 0, k) * 45;
    p.ext = lerp(0.62, 0.72, k);
    p.crouch = 1 * k;
    p.nitou = 1;
    p.shoto = -0.5 * D;
  } else if (clip === 'daito_men') {
    // Daito men 1 tay phải: vung nhỏ rồi bổ thẳng đỉnh men.
    p.sword = lerp(-0.6, 0.55, easeIn(k)) * D;
    p.lunge = 22 * Math.sin(k * Math.PI) * 2.8;
    p.lean = 0.18 * 45;
    p.ext = 0.9;
    p.crouch = 2;
    p.shear = 100 * Math.sin(k * Math.PI);
    p.nitou = 1;
    p.shoto = -0.5 * D;
  } else if (clip === 'daito_do') {
    // Daito do 1 tay: chém chéo như do thường, chỉ khác 1 tay.
    p.sword = lerp(-1.3, 0.38, easeIn(k)) * D;
    p.lunge = 22 * Math.sin(k * Math.PI) * 2.8;
    p.lean = lerp(-0.08, 0.22, k) * 45;
    p.ext = 0.9;
    p.crouch = 2;
    p.shear = 100 * Math.sin(k * Math.PI);
    p.nitou = 1;
    p.shoto = -0.5 * D;
  } else if (clip === 'daito_kote') {
    // Daito kote 1 tay (art dự phòng — game dùng shoto kote cho nút
    // Kote ở nitou; clip này có trong sheet như sweep_harai).
    p.sword = lerp(-0.6, 0.18, easeIn(k)) * D;
    p.lunge = 16 * Math.sin(k * Math.PI) * 2.8;
    p.lean = 0.14 * 45;
    p.ext = 0.9;
    p.crouch = 1;
    p.shear = 80 * Math.sin(k * Math.PI);
    p.nitou = 1;
    p.shoto = -0.5 * D;
  } else if (clip === 'shoto_kote') {
    // Shoto kote tầm gần: daito giữ thế, shoto hất nhanh vào cổ tay.
    p.sword = -0.14 * D;
    p.shoto = lerp(-0.5, -0.15, easeIn(k)) * D;
    p.lunge = 14 * Math.sin(k * Math.PI) * 2.8;
    p.lean = 0.12 * 45;
    p.ext = 0.85;
    p.crouch = 1;
    p.shear = 70 * Math.sin(k * Math.PI);
    p.nitou = 1;
  } else if (clip === 'shoto_tsuki') {
    // Shoto tsuki tầm gần: đâm thẳng họng bằng shoto, daito giữ thế.
    p.sword = -0.14 * D;
    p.shoto = lerp(-0.5, -0.05, easeIn(k)) * D;
    p.lunge = 32 * Math.sin(k * Math.PI) * 2.8;
    p.lean = 0.18 * 45;
    p.ext = 0.95;
    p.crouch = 1;
    p.shear = 140 * Math.sin(k * Math.PI);
    p.nitou = 1;
  } else if (clip === 'shoto_parry') {
    // Shoto parry: SHOTO giơ lên gạt kiếm đối thủ, daito GIỮ THẾ chĩa
    // họng (không giơ daito như ittou). Grip shoto lên cao-phía trước
    // mặt (shoto_gx/shoto_gy: px nửa, +100/-210) — arm solver dài cố
    // định nên grip phải cách vai đúng tầm tay với.
    p.sword = -0.14 * D;
    p.shoto = -0.9 * D;
    p.shoto_gx = 100;
    p.shoto_gy = -210;
    p.ext = 0.65;
    p.lean = 0;
    p.nitou = 1;
  } else if (clip === 'nitou_tsuba') {
    // Tsubazeriai nitou: 2 kiếm bắt chéo — shoto DƯỚI, daito TRÊN.
    p.sword = 0.25 * D;
    p.shoto = -0.15 * D;
    p.lean = 0.22 * 45;
    p.ext = 0.95;
    p.crouch = 2;
    p.lunge = 6 * 2.8;
    p.nitou = 1;
  } else if (clip === 'sageto') {
    // Sageto: cầm CẢ 2 kiếm bằng tay trái (lễ chào nitou).
    p.sword = -0.5 * D;
    p.shoto = -0.35 * D;
    p.lean = lerp(0.06, 0.5, k) * 45;
    p.head = 0;
    p.ext = lerp(0.62, 0.4, k);
    p.crouch = 2 * k;
    p.nitou = 1;
    p.both_left = 1;
  }
  return p;
}

const CLIPS = ['idle', 'bow', 'windup', 'strike_men', 'strike_kote', 'strike_do',
  'strike_tsuki', 'recover', 'parry', 'seme', 'feint', 'hit',
  'zanshin', 'fumikomi', 'walk', 'sweep_harai',
  'jodan_idle', 'katate_men', 'katate_kote',
  'nitou_idle', 'nitou_windup', 'daito_men', 'daito_do', 'daito_kote',
  'shoto_kote', 'shoto_tsuki', 'shoto_parry', 'nitou_tsuba', 'sageto'];

/* Clip từ trạng thái match của 1 fighter. dist: khoảng cách hiện tại
   (chỉ dùng cho nitou_tsuba khi áp sát). */
function clipFor(f, timeSec, dist) {
  const kOf = (dur) => clamp(f.stateT / Math.max(0.01, dur || f.stateDur || 0.4), 0, 1);
  const nitou = f.style === 'nitou';
  switch (f.state) {
    case 'idle': {
      if (f.kamae === 'jodan') return { clip: 'jodan_idle', k: (timeSec * 0.45 + f.animSeed) % 1 };
      if (nitou) {
        if (dist !== undefined && dist < 90) return { clip: 'nitou_tsuba', k: 0.5 };
        return { clip: 'nitou_idle', k: (timeSec * 0.45 + f.animSeed) % 1 };
      }
      const moving = Math.abs(f._move || 0) > 0;
      if (moving) return { clip: 'walk', k: (timeSec * 1.4 + f.animSeed) % 1 };
      return { clip: 'idle', k: (timeSec * 0.45 + f.animSeed) % 1 };
    }
    case 'bow': return { clip: nitou ? 'sageto' : 'bow', k: clamp(f.stateT / 1.2, 0, 1) };
    case 'windup': return { clip: nitou ? 'nitou_windup' : 'windup', k: kOf() };
    case 'strike': {
      const t = f.strike ? f.strike.type : 'men';
      if (f.kamae === 'jodan' && t === 'men') return { clip: 'katate_men', k: kOf(0.22) };
      if (f.kamae === 'jodan' && t === 'kote') return { clip: 'katate_kote', k: kOf(0.22) };
      if (nitou) {
        if (t === 'men') return { clip: 'daito_men', k: kOf(0.22) };
        if (t === 'do') return { clip: 'daito_do', k: kOf(0.22) };
        if (t === 'kote') return { clip: 'shoto_kote', k: kOf(0.22) };
        if (t === 'tsuki') return { clip: 'shoto_tsuki', k: kOf(0.22) };
      }
      return { clip: 'strike_' + t, k: kOf(0.22) };
    }
    case 'recover': return { clip: 'recover', k: kOf() };
    case 'parry': return { clip: nitou ? 'shoto_parry' : 'parry', k: 0.5 };
    case 'seme': return { clip: 'seme', k: 0.5 };
    case 'feint': return { clip: 'feint', k: kOf() };
    case 'hit': return { clip: 'hit', k: clamp(f.stateT / 0.4, 0, 1) };
    case 'zanshin': return { clip: 'zanshin', k: 0.5 };
    default: return { clip: 'idle', k: 0 };
  }
}

/* ---------- Hằng số rig (rig2.py, đã chia 2 vì parts resize 50%) ---------- */
const S = [130, 370];    // shoulder pivot (half-base)
const H = [140, 650];    // hip pivot
const N = [150, 280];    // neck pivot
const HAND_D = 97.5;
const CFG = {
  p1: { R0: [427.5, 512.5], L0: [347.5, 557.5], cap: '#3a3a5c' },
  p2: { R0: [425, 507.5], L0: [345, 575], cap: '#ebebee' }
};
// Shinai keyed: bbox gốc (10,374)-(2720,627); grip 28% dọc lưỡi.
const SHINAI = {
  gripRel: [384.4, 250.25],   // điểm grip 28% (half coords, trên ảnh half-size)
  bboxX0: 5, bboxW: 1355, gripY: 250.25,
  scale: 1500 / 2710          // hiển thị dài ~1500px base (=750 half)
};
const PART_W = 560, PART_H = 1120, FEET_Y = 1075;

function ang(v) { return Math.atan2(v[1], v[0]) * D; }
function rotPt(p, c, deg) {
  const th = deg * Math.PI / 180;
  const x = p[0] - c[0], y = p[1] - c[1];
  return [c[0] + x * Math.cos(th) - y * Math.sin(th),
          c[1] + x * Math.sin(th) + y * Math.cos(th)];
}

/* ---------- Renderer (browser) ---------- */
function Renderer(canvas, opts) {
  this.canvas = canvas || null;
  this.ctx = canvas ? canvas.getContext('2d') : null;
  this.opts = opts || {};
  this.base = this.opts.base || '../art/';
  this.loaded = false;
  this.parts = {};   // p1/p2 -> {head,torso,legs,legs_jodan,armR,armL}
  this.shinai = null;
  this.ots = {};     // back, backWindup, backJodan, front, frontWu, frontJodan, povHands
  this.bg = {};      // ots, side (Image) — null nếu chưa có file
}

Renderer.prototype._loadImage = function (src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
};
// Resize 50% lúc load (mục tiêu >=50fps desktop).
Renderer.prototype._loadHalf = async function (src) {
  const img = await this._loadImage(src);
  if (!img) return null;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth / 2));
  c.height = Math.max(1, Math.round(img.naturalHeight / 2));
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
};

Renderer.prototype.load = async function () {
  if (typeof document === 'undefined') return false;
  const B = this.base;
  for (const key of ['p1', 'p2']) {
    const P = {};
    for (const part of ['head', 'torso', 'legs', 'legs-jodan', 'armR', 'armL']) {
      P[part.replace('-', '_')] = await this._loadHalf(B + 'parts/' + key + '-' + part + '.png');
    }
    this.parts[key] = P;
  }
  this.shinai = await this._loadHalf(B + 'shinai-keyed.png');
  const otsFiles = {
    back: 'back-keyed.png', backWindup: 'p1-back-windup-keyed.png',
    backJodan: 'p1-back-jodan-keyed.png', front: 'front-keyed.png',
    frontWu: 'front_wu-keyed.png', frontJodan: 'p2-front-jodan-keyed.png',
    povHands: 'pov-hands-keyed.png'
  };
  for (const k of Object.keys(otsFiles)) this.ots[k] = await this._loadImage(B + otsFiles[k]);
  this.bg.ots = await this._loadImage('assets/dojo-ots.png');
  this.bg.side = await this._loadImage('assets/dojo-side.png');
  this.loaded = true;
  return true;
};

/* Vẽ 1 thanh shinai ngắn (shoto) tại (x,y) — dùng cho OTS/POV nitou,
   nơi ảnh tĩnh chỉ có 1 kiếm. angleDeg: góc màn hình (0 = ngang phải,
   chiều kim đồng hồ). */
Renderer.prototype._drawShotoOverlay = function (x, y, angleDeg, lenPx) {
  const img = this.shinai;
  if (!img) return;
  const ctx = this.ctx;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const s = lenPx / (SHINAI.bboxW + 10);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleDeg * Math.PI / 180);
  ctx.drawImage(img, -(SHINAI.bboxX0 + 0.05 * SHINAI.bboxW) * s, -SHINAI.gripY * s, iw * s, ih * s);
  ctx.restore();
};

/* Vẽ 1 part full-canvas xoay quanh pivot (độ, chiều kim đồng hồ). */
Renderer.prototype._drawRotated = function (img, pivot, deg) {
  if (!img) return;
  const ctx = this.ctx;
  ctx.save();
  ctx.translate(pivot[0], pivot[1]);
  ctx.rotate(deg * Math.PI / 180);
  ctx.drawImage(img, -pivot[0], -pivot[1]);
  ctx.restore();
};

/* Compose 1 figure kiểu rig2 — ctx đã được transform về hệ
   half-base (gốc 0,0; chân y=FEET_Y). facing: 1 phải, -1 trái
   (đã flip bằng transform ngoài). */
Renderer.prototype.drawFigure = function (key, pose) {
  const ctx = this.ctx;
  const parts = this.parts[key];
  const cfg = CFG[key];
  if (!parts || !parts.head) return;
  const phi = pose.sword;
  const ext = pose.ext !== undefined ? pose.ext : 0.55;
  const lean = pose.lean || 0;
  const dx = pose.lunge || 0; // pose_params đã trả px nửa (parts 50%)
  const dy = (pose.crouch || 0) + (pose.bob || 0);
  const Sp = rotPt(S, H, lean);
  const Np = rotPt(N, H, lean);

  // legs (crouch squash + shear; jodan dùng legs_jodan)
  ctx.save();
  ctx.translate(dx, 0);
  const legs = pose.jodan && parts.legs_jodan ? parts.legs_jodan : parts.legs;
  if (legs) {
    if (pose.crouch) {
      const f = 1 - pose.crouch * 0.012;
      const nh = 500 * f;
      ctx.drawImage(legs, 0, 575, PART_W, 500, 0, FEET_Y - nh, PART_W, nh);
    } else if (pose.shear) {
      const s = pose.shear / 1000;
      ctx.transform(1, 0, s, 1, -FEET_Y * s, 0);
      ctx.drawImage(legs, 0, 0);
    } else {
      ctx.drawImage(legs, 0, 0);
    }
  }
  ctx.restore();

  // torso (lean quanh hông)
  ctx.save();
  ctx.translate(dx, dy);
  if (lean) this._drawRotated(parts.torso, H, lean);
  else ctx.drawImage(parts.torso, 0, 0);
  // shoulder cap
  ctx.fillStyle = cfg.cap;
  ctx.beginPath();
  ctx.arc(Sp[0], Sp[1], 31, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // arms solver — cả 2 tay phải nằm trên chuôi
  const oh = pose.one_hand || 0;
  const phiRad = phi * Math.PI / 180;
  const Rrest = [240, 625];
  let G, Lt, Rt, thR, thL, shotoGrip = null;
  if (pose.nitou) {
    // NITOU (A6): daito 1 tay PHẢI (grip 1 tay), shoto tay TRÁI cầm thấp
    // gần người (grip = Sp + (-40, +110) half px, ngay hông trái).
    // shoto_parry nâng grip lên ngang ngực (pose.shoto_gx/shoto_gy).
    // Sageto (both_left): cả 2 kiếm ở tay trái, tay phải buông.
    shotoGrip = [Sp[0] - 40 + (pose.shoto_gx || 0), Sp[1] + 110 + (pose.shoto_gy || 0)];
    if (pose.both_left) {
      G = shotoGrip; Lt = shotoGrip; Rt = Rrest;
    } else {
      const aRad2 = (phi + 34) * Math.PI / 180;
      const Lone = 230 + 110 * ext;
      G = [Sp[0] + Lone * Math.cos(aRad2), Sp[1] + Lone * Math.sin(aRad2)];
      Lt = shotoGrip;
      Rt = G;
    }
    thR = ang([Rt[0] - Sp[0], Rt[1] - Sp[1]]) - ang([cfg.R0[0] - S[0], cfg.R0[1] - S[1]]);
    thL = ang([Lt[0] - Sp[0], Lt[1] - Sp[1]]) - ang([cfg.L0[0] - S[0], cfg.L0[1] - S[1]]);
  } else {
    const alpha = phi + 34;
    const aRad = alpha * Math.PI / 180;
    const Ltwo = 280 + 110 * ext;
    const Lone = 230 + 110 * ext;
    const Gtwo = [Sp[0] + Ltwo * Math.cos(aRad), Sp[1] + Ltwo * Math.sin(aRad)];
    const Gone = [Sp[0] + Lone * Math.cos(aRad), Sp[1] + Lone * Math.sin(aRad)];
    G = [lerp(Gtwo[0], Gone[0], oh), lerp(Gtwo[1], Gone[1], oh)];
    Lt = [G[0] - HAND_D * (1 - oh) * Math.cos(phiRad),
          G[1] - HAND_D * (1 - oh) * Math.sin(phiRad)];
    const rel = pose.release !== undefined ? pose.release : oh;
    Rt = [lerp(G[0], Rrest[0], rel), lerp(G[1], Rrest[1], rel)];
    thR = ang([Rt[0] - Sp[0], Rt[1] - Sp[1]]) - ang([cfg.R0[0] - S[0], cfg.R0[1] - S[1]]);
    thL = ang([Lt[0] - Sp[0], Lt[1] - Sp[1]]) - ang([cfg.L0[0] - S[0], cfg.L0[1] - S[1]]);
  }

  ctx.save();
  ctx.translate(dx, dy);
  if (parts.armL) this._drawRotated(parts.armL, Sp, thL);
  // shoto (nitou): ngắn 62/120 — vẽ TRƯỚC daito (ở sau, gần người hơn)
  if (pose.nitou && this.shinai && shotoGrip) {
    const sgx = (SHINAI.bboxX0 + 0.05 * SHINAI.bboxW);
    const sgy = SHINAI.gripY;
    const shotoAng = pose.shoto !== undefined ? pose.shoto : -0.5 * D;
    ctx.save();
    ctx.translate(shotoGrip[0], shotoGrip[1]);
    ctx.rotate(shotoAng * Math.PI / 180);
    ctx.scale(SHINAI.scale * (62 / 120), SHINAI.scale * (62 / 120));
    ctx.drawImage(this.shinai, -sgx, -sgy);
    ctx.restore();
  }
  // shinai (grip tại G, góc phi) — giữa 2 tay
  if (this.shinai) {
    const gx = (SHINAI.bboxX0 + lerp(0.28, 0.05, pose.nitou ? 1 : oh) * SHINAI.bboxW);
    const gy = SHINAI.gripY;
    ctx.save();
    ctx.translate(G[0], G[1]);
    ctx.rotate(phiRad);
    ctx.scale(SHINAI.scale, SHINAI.scale);
    ctx.drawImage(this.shinai, -gx, -gy);
    ctx.restore();
  }
  if (parts.armR) this._drawRotated(parts.armR, Sp, thR);
  // head: 2 bước — theo lean quanh hông, rồi giữ góc tuyệt đối
  const headAbs = pose.head || 0;
  if (parts.head) {
    ctx.save();
    ctx.translate(H[0], H[1]);
    ctx.rotate(lean * Math.PI / 180);
    ctx.translate(-H[0], -H[1]);
    ctx.translate(Np[0], Np[1]);
    ctx.rotate((headAbs - lean) * Math.PI / 180);
    ctx.translate(-Np[0], -Np[1]);
    ctx.drawImage(parts.head, 0, 0);
    ctx.restore();
  }
  ctx.restore();
};

/* Nền tạm (khi chưa có file ảnh nền): giống backdrop() của rig2. */
Renderer.prototype._drawBackdrop = function (W, H, side) {
  const ctx = this.ctx;
  if (side && this.bg.side) { ctx.drawImage(this.bg.side, 0, 0, W, H); return; }
  if (!side && this.bg.ots) { ctx.drawImage(this.bg.ots, 0, 0, W, H); return; }
  ctx.fillStyle = '#3a2c1e'; ctx.fillRect(0, 0, W, H * 0.45);
  ctx.fillStyle = '#e8dec8'; ctx.fillRect(0, 0, W, H * 0.45);
  ctx.fillStyle = '#7a5430'; ctx.fillRect(0, H * 0.45 - 4, W, 6);
  ctx.fillStyle = '#a9804f'; ctx.fillRect(0, H * 0.52, W, H * 0.48);
  ctx.strokeStyle = 'rgba(125,90,51,0.8)'; ctx.lineWidth = 2;
  for (let i = 1; i < 6; i++) {
    const y = H * 0.52 + i * (H * 0.48 / 6);
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  // Vạch biên sân (phối cảnh dọc) + 2 vạch xuất phát ngắn
  ctx.strokeStyle = 'rgba(255,253,246,0.85)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(W * 0.18, H * 0.52); ctx.lineTo(W * 0.08, H); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W * 0.82, H * 0.52); ctx.lineTo(W * 0.92, H); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W * 0.18, H * 0.52); ctx.lineTo(W * 0.82, H * 0.52); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W * 0.42, H * 0.66); ctx.lineTo(W * 0.47, H * 0.66); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W * 0.53, H * 0.74); ctx.lineTo(W * 0.58, H * 0.74); ctx.stroke();
};

/* Vị trí 2 người trên màn hình theo view — dùng chung cho vẽ +
   map floater/particles. */
Renderer.prototype.layout = function (view, match, strafe) {
  const W = this.canvas.width, H = this.canvas.height;
  const d = match.dist();
  const st = strafe || 0;
  if (view === 'side') {
    const groundY = H * 0.84;
    const h = H * 0.62;
    const x1 = 90 + ((match.p1.x - 70) / 820) * (W - 180);
    const x2 = 90 + ((match.p2.x - 70) / 820) * (W - 180);
    return { p1: { x: x1, y: groundY, h }, p2: { x: x2, y: groundY, h }, groundY };
  }
  if (view === 'pov') {
    const p2h = H * 1.25;
    const p2y = H * 1.02;
    return { p1: { x: W / 2, y: H, h: H * 0.46 }, p2: { x: W / 2 + st * 20, y: p2y, h: p2h }, groundY: H };
  }
  // OTS: P1 cố định đáy màn hình ~330px/720; P2 scale + y theo dist
  const p1h = H * 0.46;
  let p2h = 520 - d * 0.85;
  const p2 = match.p2;
  if (p2.state === 'strike') p2h *= 1.15;
  else if (p2.state === 'windup') p2h *= 1 + 0.15 * clamp(p2.stateT / Math.max(0.01, p2.stateDur), 0, 1);
  if (match.p1.state === 'strike') p2h *= 1.12;
  p2h = clamp(p2h, 90, H * 0.95);
  const p2feet = H * 0.55 + ((460 - d) / 405) * H * 0.25;
  return {
    p1: { x: W / 2 + st * 26, y: H + 8, h: p1h },
    p2: { x: W / 2 + st * 20, y: p2feet, h: p2h },
    groundY: p2feet
  };
};

Renderer.prototype.draw = function (view, match, fx) {
  const ctx = this.ctx;
  const W = this.canvas.width, H = this.canvas.height;
  if (!ctx) return;
  fx = fx || {};
  const L = this.layout(view, match, fx.strafe || 0);
  ctx.clearRect(0, 0, W, H);
  this._drawBackdrop(W, H, view === 'side');

  if (view === 'side') {
    // Rig cutout đầy đủ — dùng cho replay ippon + menu
    for (const [key, f, facing] of [['p1', match.p1, 1], ['p2', match.p2, -1]]) {
      const pos = L[key];
      const c = clipFor(f, match.timeSec, match.dist());
      const pose = poseParams(c.clip, c.k);
      // Nitou: shoto luôn hiện — clip chung (recover/seme/...) không có
      // sẵn cờ nitou thì bù góc thủ (-0.5 rad).
      if (f.style === 'nitou' && !pose.nitou) { pose.nitou = 1; pose.shoto = -0.5 * D; }
      ctx.save();
      ctx.translate(pos.x, pos.y);
      const s = pos.h / PART_H;
      ctx.scale(facing * s, s);
      ctx.translate(-PART_W / 2, -FEET_Y);
      this.drawFigure(key, pose);
      ctx.restore();
      if (f.hitFlash > 0) {
        ctx.fillStyle = 'rgba(255,255,220,' + (f.hitFlash * 1.2) + ')';
        ctx.beginPath(); ctx.arc(pos.x, pos.y - pos.h * 0.55, pos.h * 0.22, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (view === 'pov') {
    const p2 = match.p2;
    const img = (p2.state === 'windup' || p2.state === 'strike')
      ? (this.ots.frontWu || this.ots.front)
      : (p2.kamae === 'jodan' ? (this.ots.frontJodan || this.ots.front) : this.ots.front);
    if (img) {
      const w = L.p2.h * (img.naturalWidth / img.naturalHeight);
      ctx.drawImage(img, L.p2.x - w / 2, L.p2.y - L.p2.h, w, L.p2.h);
    }
    if (this.ots.povHands) {
      const hw = W * 0.62;
      const hh = hw * (this.ots.povHands.naturalHeight / this.ots.povHands.naturalWidth);
      ctx.drawImage(this.ots.povHands, (W - hw) / 2, H - hh * 0.92, hw, hh);
    }
    // Nitou POV: tay trái cầm shoto — grip sát găng tay trái của ảnh
    // povHands (0.34W, 0.82H), lưỡi chĩa lên hơi trái về phía đối thủ.
    if (match.p1.style === 'nitou') this._drawShotoOverlay(W * 0.34, H * 0.82, -100, W * 0.28);
  } else {
    // OTS — pose-swap ảnh back/front
    const p1 = match.p1, p2 = match.p2;
    let w2 = 0;
    const img2 = (p2.state === 'windup' || p2.state === 'strike')
      ? (this.ots.frontWu || this.ots.front)
      : (p2.kamae === 'jodan' ? (this.ots.frontJodan || this.ots.front) : this.ots.front);
    if (img2) {
      w2 = L.p2.h * (img2.naturalWidth / img2.naturalHeight);
      ctx.drawImage(img2, L.p2.x - w2 / 2, L.p2.y - L.p2.h, w2, L.p2.h);
    }
    let w1 = 0;
    const img1 = (p1.state === 'windup' || p1.state === 'strike')
      ? (this.ots.backWindup || this.ots.back)
      : (p1.kamae === 'jodan' ? (this.ots.backJodan || this.ots.back) : this.ots.back);
    if (img1) {
      w1 = L.p1.h * (img1.naturalWidth / img1.naturalHeight);
      ctx.drawImage(img1, L.p1.x - w1 / 2, L.p1.y - L.p1.h, w1, L.p1.h);
    }
    // Nitou: ảnh tĩnh chỉ có 1 kiếm — vẽ thêm shoto ở tay trái
    // (tay trái của cả 2 đều ở phía phải màn hình).
    if (p2.style === 'nitou' && w2) this._drawShotoOverlay(L.p2.x + w2 * 0.22, L.p2.y - L.p2.h * 0.42, 55, L.p2.h * 0.30);
    if (p1.style === 'nitou' && w1) this._drawShotoOverlay(L.p1.x + w1 * 0.20, L.p1.y - L.p1.h * 0.38, -80, L.p1.h * 0.30);
    // Speed lines khi lao (P1 fumikomi / strike)
    if (fx.speedLines || p1.state === 'strike' || p1.dashT > 0) this.drawSpeedLines(0.7);
    if (p2.state === 'strike') this.drawSpeedLines(0.4);
  }

  // Sao đỏ khi block (từ fx.blockAt {x,y} — tọa độ màn hình)
  if (fx.blockAt) this.drawBlockStar(fx.blockAt.x, fx.blockAt.y);
  // Chữ to giữa màn hình (fx.bigText {text, sub, color})
  if (fx.bigText) this.drawBigText(fx.bigText.text, fx.bigText.sub, fx.bigText.color);
  // Replay label
  if (fx.replayLabel) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 22px sans-serif';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(fx.replayLabel, W / 2, H - 18);
    ctx.fillStyle = '#a67c00';
    ctx.fillText(fx.replayLabel, W / 2, H - 18);
  }
  this.drawFloaters(match, L, view);
  this.drawParticles(match, L, view);
};

/* Map 1 điểm match-x sang màn hình (cho floater/particles). */
Renderer.prototype.anchorFor = function (match, mx, L, view) {
  const d1 = Math.abs(mx - match.p1.x), d2 = Math.abs(mx - match.p2.x);
  const pos = d1 <= d2 ? L.p1 : L.p2;
  const side = d1 <= d2 ? 'p1' : 'p2';
  if (view === 'side') return { x: pos.x, y: pos.y - pos.h * 0.62, side };
  if (view === 'pov') return { x: pos.x, y: this.canvas.height * 0.3, side };
  return { x: pos.x, y: pos.y - pos.h * 0.72, side };
};

Renderer.prototype.drawFloaters = function (match, L, view) {
  const ctx = this.ctx;
  ctx.textAlign = 'center';
  match.floaters.forEach(f => {
    const a = this.anchorFor(match, f.x, L, view);
    ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
    ctx.font = 'bold ' + f.size + 'px sans-serif';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText(f.text, a.x, a.y - (1.1 - f.life) * 30);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, a.x, a.y - (1.1 - f.life) * 30);
  });
  ctx.globalAlpha = 1;
};

Renderer.prototype.drawParticles = function (match, L, view) {
  const ctx = this.ctx;
  match.particles.forEach(p => {
    const a = this.anchorFor(match, p.x, L, view);
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(a.x + (p.x - (a.side === 'p1' ? match.p1.x : match.p2.x)) * 0.3 - p.size / 2,
      a.y + p.y * 0.1 - p.size / 2, p.size, p.size);
  });
  ctx.globalAlpha = 1;
};

Renderer.prototype.drawSpeedLines = function (alpha) {
  const ctx = this.ctx;
  const W = this.canvas.width, H = this.canvas.height;
  ctx.save();
  ctx.globalAlpha = alpha || 0.6;
  ctx.strokeStyle = 'rgba(255,253,246,0.85)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 7; i++) {
    const y = H * (0.15 + i * 0.11);
    const len = 60 + ((i * 37) % 90);
    ctx.beginPath(); ctx.moveTo(14, y); ctx.lineTo(14 + len, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W - 14, y + 8); ctx.lineTo(W - 14 - len, y + 8); ctx.stroke();
  }
  ctx.restore();
};

Renderer.prototype.drawBlockStar = function (x, y) {
  const ctx = this.ctx;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#c0392b';
  ctx.strokeStyle = '#a67c00'; ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + 0.3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14);
    ctx.lineTo(Math.cos(a + 0.35) * 34, Math.sin(a + 0.35) * 34);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#fffdf6';
  ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
};

Renderer.prototype.drawBigText = function (text, sub, color) {
  const ctx = this.ctx;
  const W = this.canvas.width, H = this.canvas.height;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '900 ' + Math.round(H * 0.11) + 'px sans-serif';
  ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.strokeText(text, W / 2, H * 0.42);
  ctx.fillStyle = color || '#fffdf6';
  ctx.fillText(text, W / 2, H * 0.42);
  if (sub) {
    ctx.font = 'bold ' + Math.round(H * 0.05) + 'px sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeText(sub, W / 2, H * 0.42 + H * 0.07);
    ctx.fillStyle = '#a67c00';
    ctx.fillText(sub, W / 2, H * 0.42 + H * 0.07);
  }
  ctx.restore();
};

return {
  poseParams, clipFor, CLIPS, Renderer,
  CFG, SHINAI, PART_W, PART_H
};
});

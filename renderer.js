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
// Tỉ lệ ảnh: Image có naturalWidth, canvas (half-size A7) chỉ có width.
const imgAspect = img => (img.naturalWidth || img.width) / (img.naturalHeight || img.height);
const easeOut = x => 1 - Math.pow(1 - x, 3);
const easeIn = x => x * x;
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/* ---------- A7: TÔ MÀU TRANG PHỤC RUNTIME ----------
   Art gốc vẽ 1 bộ chàm navy duy nhất. Tủ đồ tô lại bằng HSL remap:
   giữ nguyên độ sáng tương đối của từng pixel (nếp gấp vẫn tối,
   highlight vẫn sáng), chỉ đổi hue/saturation sang màu đích:
     new_l = clamp(cur_l + (target_l - base_l), 0.02, 0.98).
   base_* là màu gốc của từng loại vật liệu trong art (đo bằng PIL).
   Mọi part đều là full-canvas 560x1120 cùng hệ tọa độ figure
   (vẽ legs -> torso -> armL -> shinai -> armR -> head).
   Vùng đo (tọa độ half, đã soi bằng mắt + PIL):
   - torso: keikogi y<440, do y440-550, tare y555-680
   - head: men y73-300; dây himo x<106, y130-295; tenugui x88-114, y95-190
   - legs: tare là panel x135-315, y574-690; zekken (248,568),(312,575),
     (300,610),(240,600); còn lại là hakama
   - armL: tay áo keikogi, do y440-545, tare x240-315 y545-650, găng kote
   - armR: tay áo keikogi, găng kote, viền do đen y440-545
   - back (OTS): men/keikogi/hakama theo y-band từng ảnh; dây himo
     x225-300 từ đáy men tới đáy keikogi; lưỡi tre shinai y<400
   - povHands: tay áo 2 góc dưới, găng trắng giữa, tsuba tròn (430,228)
     rx70 ry35, tsuka x400-580 y220-400
   - shinai: tsuka x<0.22, tsuba x0.22-0.27, tre x0.27-0.96, sakigawa x>0.96
   legs_jodan: chỉ tô hakama (tư thế khác, panel zekken không hiện rõ). */
function hexToRgb(hex) {
  let h = hex.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; // #c22 -> #cc2222
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return [h, s, l];
}
function hslToRgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r, g, b;
  if (h < 60) { r = c; g = x; b = 0; }
  else if (h < 120) { r = x; g = c; b = 0; }
  else if (h < 180) { r = 0; g = c; b = x; }
  else if (h < 240) { r = 0; g = x; b = c; }
  else if (h < 300) { r = x; g = 0; b = c; }
  else { r = c; g = 0; b = x; }
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
function hexToHsl(hex) { const c = hexToRgb(hex); return rgbToHsl(c[0], c[1], c[2]); }
function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, max === 0 ? 0 : d / max, max];
}
// Phân loại vật liệu 1 pixel (đo bằng PIL trên art gốc):
// cloth = vải chàm (h~232, s~0.6, v 0.3-0.6); armor = đen/tối (v<0.3
// hoặc gần như không màu v<0.2); glove = trắng (s<0.12, v>0.8);
// bamboo = tre vàng (h 30-55, v>0.65); leather = da/nâu (h 8-45,
// v 0.18-0.75); skin = da người (s thấp hơn, v>0.6).
function classifyPixel(r, g, b, a) {
  if (a < 8) return 'none';
  const hsv = rgbToHsv(r, g, b);
  const h = hsv[0], s = hsv[1], v = hsv[2];
  if (s < 0.12 && v > 0.8) return 'glove';
  if (v < 0.18) return 'armor'; // rất tối = giáp đen / viền / dây (kể cả #16161d s=0.24)
  if (s < 0.12 && v < 0.2) return 'armor';
  if (h >= 210 && h <= 250 && s > 0.35) return v < 0.3 ? 'armor' : 'cloth';
  if (h >= 30 && h <= 55 && s > 0.25 && v > 0.82) return 'bamboo'; // tre sáng (v~0.9); thêu vàng v<=0.8 không lọt
  if (h >= 12 && h <= 40 && s > 0.15 && s <= 0.45 && v > 0.6) return 'skin';
  if (h >= 8 && h <= 45 && s > 0.25 && v >= 0.18 && v <= 0.75) return 'leather';
  return 'other';
}
// Màu gốc của từng loại vật liệu trong art (đo bằng PIL).
const TINT_BASE = {
  cloth: '#2b3a8f', armor: '#16161d', glove: '#f2ede4',
  bamboo: '#e8c88f', leather: '#6e4a38'
};
// Nền sáng cho 1 pixel 'armor' khi chuyển lightness (A7FIX).
// Pixel chàm đậm (h 210-250, s>0.35, v>=0.18) là VẢI chàm tối
// (lưới men, nếp tare, nếp hakama), không phải giáp đen: dùng nền
// cloth (l 0.36) thay vì armor (l 0.09). Dùng nền armor cho chúng
// thì khi tô sang chàm bị nâng +0.27 thành xanh sáng chói
// (55,74,181) và mất tương phản — gốc lỗi khối xanh ở góc ngang.
// Giáp đen thật (v<0.18 hoặc không màu) vẫn dùng nền armor.
function tintBase(r, g, b, cls) {
  if (cls === 'glove') return TINT_BASE.glove;
  if (cls === 'armor') {
    const hsv = rgbToHsv(r, g, b);
    if (hsv[0] >= 210 && hsv[0] <= 250 && hsv[1] > 0.35 && hsv[2] >= 0.18) return TINT_BASE.cloth;
    return TINT_BASE.armor;
  }
  return TINT_BASE.cloth;
}
function remapColor(r, g, b, targetHex, baseHex) {
  const t = hexToHsl(targetHex), b0 = hexToHsl(baseHex);
  const cur = rgbToHsl(r, g, b);
  const l = clamp(cur[2] + (t[2] - b0[2]), 0.02, 0.98);
  return hslToRgb(t[0], t[1], l);
}
function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}
const ZEKKEN_POLY = [[248, 568], [312, 575], [300, 610], [240, 600]];
const TARE_POLY = [[135, 574], [315, 574], [310, 690], [135, 690]];
const TARE_POLY_ARML = [[240, 555], [315, 555], [310, 650], [240, 650]];
const TENUGUI_BOX = { x0: 88, y0: 95, x1: 114, y1: 190 };
const HIMO_BAND_HEAD = { x: 106, y0: 130, y1: 295 };
const HIMO_BAND_TORSO = { x0: 90, x1: 170, y0: 269, y1: 440 };
const BACK_ZONES = {
  back: { men: [120, 320], keikogi: [320, 555], hakama: [555, 1080] },
  backWindup: { men: [240, 360], keikogi: [360, 575], hakama: [575, 1025] },
  backJodan: { men: [275, 400], keikogi: [400, 565], hakama: [565, 1041] }
};
const POV_TSUBA = { cx: 430, cy: 228, rx: 70, ry: 35 }; // đĩa tsuba (đo bằng mắt + PIL)
const POV_TSUKA = { x0: 400, y0: 220, x1: 580, y1: 400 };

// Tô 1 ImageData theo part + màu loadout đã resolve (items.js).
// data: ImageData (browser) hoặc {data:Uint8ClampedArray,width,height} (node test).
// Trả về số pixel đã đổi màu.
function tintImageData(imgData, w, h, part, colors) {
  const d = imgData.data;
  let changed = 0;
  const isZekkenPart = (part === 'legs' || part === 'armL');
  // --- Tenugui (head): tô TRƯỚC, dùng mask trắng gốc để không lan ---
  if (part === 'head' && colors.tenugui && colors.tenugui !== 'blue') {
    const B = TENUGUI_BOX;
    const pat = colors.tenugui === 'red' ? '#c22' : '#f2ede4';
    const white = new Uint8Array((B.x1 - B.x0 + 1) * (B.y1 - B.y0 + 1));
    for (let y = B.y0; y <= B.y1; y++) {
      for (let x = B.x0; x <= B.x1; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] > 8) {
          const hsv = rgbToHsv(d[i], d[i + 1], d[i + 2]);
          if (hsv[1] < 0.22 && hsv[2] > 0.78) white[(y - B.y0) * (B.x1 - B.x0 + 1) + (x - B.x0)] = 1;
        }
      }
    }
    for (let y = B.y0; y <= B.y1; y++) {
      for (let x = B.x0; x <= B.x1; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] <= 8) continue;
        const cls = classifyPixel(d[i], d[i + 1], d[i + 2], d[i + 3]);
        const idx = (y - B.y0) * (B.x1 - B.x0 + 1) + (x - B.x0);
        if (white[idx]) {
          const c = hexToRgb('#f2ede4');
          d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; changed++;
        } else if (cls === 'cloth') {
          // họa tiết chàm trong khăn: chỉ tô khi kề pixel trắng gốc
          let nearWhite = false;
          for (let dy = -1; dy <= 1 && !nearWhite; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const nx = x + dx, ny = y + dy;
              if (nx < B.x0 || nx > B.x1 || ny < B.y0 || ny > B.y1) continue;
              if (white[(ny - B.y0) * (B.x1 - B.x0 + 1) + (nx - B.x0)]) { nearWhite = true; break; }
            }
          }
          if (nearWhite) {
            const c = hexToRgb(pat);
            d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; changed++;
          }
        }
      }
    }
  }
  // --- Vòng chính ---
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = d[i + 3];
      if (a <= 8) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const cls = classifyPixel(r, g, b, a);
      if (cls === 'none' || cls === 'other' || cls === 'skin') continue;
      let target = null, base = null;
      if (isZekkenPart && colors.zekken && pointInPoly(x, y, ZEKKEN_POLY)) {
        // panel zekken: vải chàm (cloth) + chàm đậm (armor) + chữ trắng cũ
        // (glove) đều -> màu nền (xóa chữ cũ, giữ nếp gấp tương đối)
        target = colors.zekken.bg;
        base = cls === 'glove' ? TINT_BASE.glove : (cls === 'armor' ? TINT_BASE.armor : TINT_BASE.cloth);
        if (cls !== 'cloth' && cls !== 'glove' && cls !== 'armor') continue;
      } else if (part === 'torso') {
        if (cls === 'armor' && x >= HIMO_BAND_TORSO.x0 && x <= HIMO_BAND_TORSO.x1 &&
            y >= HIMO_BAND_TORSO.y0 && y <= HIMO_BAND_TORSO.y1) {
          target = colors.himo; base = tintBase(r, g, b, cls); // dây himo trước ngực
        } else if (y < 440) { target = colors.keikogi; base = tintBase(r, g, b, cls); }
        else if (y < 550) { target = colors.do; base = tintBase(r, g, b, cls); }
        else { target = colors.tare; base = tintBase(r, g, b, cls); }
        if (cls !== 'cloth' && cls !== 'armor') continue;
      } else if (part === 'head') {
        if (cls === 'armor' && x < HIMO_BAND_HEAD.x && y >= HIMO_BAND_HEAD.y0 && y <= HIMO_BAND_HEAD.y1) {
          target = colors.himo; base = tintBase(r, g, b, cls); // dây himo
        } else { target = colors.men; base = tintBase(r, g, b, cls); }
        if (cls !== 'cloth' && cls !== 'armor') continue;
      } else if (part === 'legs') {
        if (pointInPoly(x, y, TARE_POLY)) { target = colors.tare; base = tintBase(r, g, b, cls); }
        else { target = colors.hakama; base = tintBase(r, g, b, cls); }
        if (cls !== 'cloth' && cls !== 'armor') continue;
      } else if (part === 'legs_jodan') {
        target = colors.hakama; base = tintBase(r, g, b, cls);
        if (cls !== 'cloth' && cls !== 'armor') continue;
      } else if (part === 'armL') {
        if (pointInPoly(x, y, TARE_POLY_ARML)) { target = colors.tare; base = tintBase(r, g, b, cls); }
        else if (cls === 'glove') { target = colors.kote; base = TINT_BASE.glove; }
        else if (cls === 'armor') { target = colors.do; base = tintBase(r, g, b, cls); }
        else if (cls === 'cloth') { target = colors.keikogi; base = TINT_BASE.cloth; }
        else continue;
      } else if (part === 'armR') {
        if (cls === 'glove') { target = colors.kote; base = TINT_BASE.glove; }
        else if (cls === 'armor') { target = colors.do; base = tintBase(r, g, b, cls); }
        else if (cls === 'cloth') { target = colors.keikogi; base = TINT_BASE.cloth; }
        else continue;
      } else if (part === 'back' || part === 'backWindup' || part === 'backJodan') {
        const z = BACK_ZONES[part];
        if (cls === 'bamboo') { target = colors.bamboo; base = TINT_BASE.bamboo; }
        else if (cls === 'armor' && x >= 225 && x <= 300 && y >= z.men[1] && y < z.keikogi[1]) {
          target = colors.himo; base = tintBase(r, g, b, cls); // dây himo sau lưng
        } else if (y < z.men[1]) { target = colors.men; base = tintBase(r, g, b, cls); }
        else if (y < z.keikogi[1]) { target = colors.keikogi; base = tintBase(r, g, b, cls); }
        else { target = colors.hakama; base = tintBase(r, g, b, cls); }
        if (cls !== 'cloth' && cls !== 'armor' && cls !== 'bamboo') continue;
      } else if (part === 'povHands') {
        const inTsuba = ((x - POV_TSUBA.cx) / POV_TSUBA.rx) * ((x - POV_TSUBA.cx) / POV_TSUBA.rx) +
          ((y - POV_TSUBA.cy) / POV_TSUBA.ry) * ((y - POV_TSUBA.cy) / POV_TSUBA.ry) <= 1;
        // Đĩa tsuba: tô đỏ, TRỪ găng tay/da người đè lên đĩa.
        if (inTsuba && colors.tsuba && cls !== 'glove' && cls !== 'skin') { target = colors.tsuba; base = '#b08d3e'; }
        else if (x >= POV_TSUKA.x0 && x <= POV_TSUKA.x1 && y >= POV_TSUKA.y0 && y <= POV_TSUKA.y1 && cls === 'leather' && colors.tsuka) {
          target = colors.tsuka; base = TINT_BASE.leather;
        } else if (cls === 'cloth') { target = colors.keikogi; base = TINT_BASE.cloth; }
        else if (cls === 'glove') { target = colors.kote; base = TINT_BASE.glove; }
        else if (cls === 'bamboo') { target = colors.bamboo; base = TINT_BASE.bamboo; }
        else continue;
      } else if (part === 'shinai') {
        const fx = x / w;
        if (fx < 0.22) {
          if (cls === 'leather' && colors.tsuka) { target = colors.tsuka; base = TINT_BASE.leather; }
          else continue;
        } else if (fx < 0.27) {
          if (colors.tsuba) { target = colors.tsuba; base = '#3a2a1a'; }
          else continue;
        } else if (fx > 0.96) {
          if (colors.sakigawa) { target = colors.sakigawa; base = TINT_BASE.bamboo; }
          else continue;
        } else {
          if (cls === 'bamboo') { target = colors.bamboo; base = TINT_BASE.bamboo; }
          else continue;
        }
      } else continue;
      if (!target) continue;
      const c = remapColor(r, g, b, target, base);
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2];
      changed++;
    }
  }
  return changed;
}
// Vẽ chữ tên + đạo trường lên panel zekken (canvas 2D, sau khi tô).
// ctx: context của canvas part legs/armL (hệ half 560x1120).
function paintZekkenText(ctx, colors) {
  if (!colors.zekken) return;
  const z = colors.zekken;
  ctx.save();
  if (z.border) {
    ctx.strokeStyle = z.border; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(248, 568); ctx.lineTo(312, 575); ctx.lineTo(300, 610); ctx.lineTo(240, 600);
    ctx.closePath(); ctx.stroke();
  }
  ctx.translate(275, 588);
  ctx.rotate(6 * Math.PI / 180);
  ctx.textAlign = 'center';
  ctx.fillStyle = z.text;
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(colors.playerName || 'Bạn', 0, -1);
  ctx.font = '8px sans-serif';
  ctx.fillText(colors.club || 'Kendo Fight', 0, 11);
  ctx.restore();
}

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
  this.base = this.opts.base || null; // tự dò trong load(): 'art/' rồi '../art/'
  this.loaded = false;
  this.lift = 0; // A8: nâng mặt đất (px canvas) trên màn ngang điện thoại — chân không bị cụm nút che; 0 = desktop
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

// Clone 1 canvas (bản làm việc để tô, bản gốc giữ nguyên để tô lại).
Renderer.prototype._cloneCanvas = function (c) {
  if (!c) return null;
  const n = document.createElement('canvas');
  n.width = c.width; n.height = c.height;
  n.getContext('2d').drawImage(c, 0, 0);
  return n;
};

Renderer.prototype.load = async function () {
  if (typeof document === 'undefined') return false;
  // Đường dẫn art theo layout — KHÔNG dò bằng request (mọi request 404
  // đều ghi lỗi console): suy từ vị trí trang.
  // - Bản deploy (Pages project site /kendo-fight/, user site, mọi subpath):
  //   art/ CẠNH index.html -> 'art/'.
  // - Layout dev cũ: trang ở .../game/index.html, art/ ở '../art/'.
  // (Gốc lỗi live: '../art/' từ trang ở subpath /kendo-fight/ trỏ ra khỏi
  //  subpath -> /art/... 404, trong khi nền 'assets/...' không có '..'
  //  nên vẫn hiện — nhân vật mất, mọi thứ khác chạy.)
  if (!this.base) {
    const inGameDir = /(^|\/)game\/[^/]*$/.test(window.location.pathname);
    this.base = inGameDir ? '../art/' : 'art/';
  }
  const B = this.base;
  // A7: giữ bản gốc pristine (partsOrig/otsOrig/shinaiOrig) để tô lại
  // mỗi lần đổi đồ; bản làm việc (parts/ots/shinai) là clone để tô.
  // OTS/POV cũng về half-size như parts (vẫn >2x kích thước vẽ).
  this.partsOrig = {}; this.otsOrig = {};
  for (const key of ['p1', 'p2']) {
    const P = {};
    for (const part of ['head', 'torso', 'legs', 'legs-jodan', 'armR', 'armL']) {
      P[part.replace('-', '_')] = await this._loadHalf(B + 'parts/' + key + '-' + part + '.png');
    }
    this.partsOrig[key] = P;
    const W = {};
    for (const part of Object.keys(P)) W[part] = this._cloneCanvas(P[part]);
    this.parts[key] = W;
  }
  this.shinaiOrig = await this._loadHalf(B + 'shinai-keyed.png');
  this.shinai = this._cloneCanvas(this.shinaiOrig);
  const otsFiles = {
    back: 'back-keyed.png', backWindup: 'p1-back-windup-keyed.png',
    backJodan: 'p1-back-jodan-keyed.png', front: 'front-keyed.png',
    frontWu: 'front_wu-keyed.png', frontJodan: 'p2-front-jodan-keyed.png',
    povHands: 'pov-hands-keyed.png'
  };
  for (const k of Object.keys(otsFiles)) {
    this.otsOrig[k] = await this._loadHalf(B + otsFiles[k]);
    this.ots[k] = this._cloneCanvas(this.otsOrig[k]);
  }
  this.bg.ots = await this._loadImage('assets/dojo-ots.png');
  this.bg.side = await this._loadImage('assets/dojo-side.png');
  this.loaded = true;
  return true;
};

// A7: tô loadout lên bản làm việc (chỉ P1; P2 giữ art gốc).
// colors: kết quả items.js resolveColors(loadout). Trả về tổng số
// pixel đã đổi (0 nếu chưa load / không có document).
Renderer.prototype.applyLoadout = function (loadout, colors) {
  if (typeof document === 'undefined' || !this.loaded || !this.partsOrig || !colors) return 0;
  this.loadout = loadout || null;
  let total = 0;
  const tintCanvas = (orig, work, part) => {
    if (!orig || !work) return;
    const ctx = work.getContext('2d');
    ctx.drawImage(orig, 0, 0);
    const img = ctx.getImageData(0, 0, work.width, work.height);
    total += tintImageData(img, work.width, work.height, part, colors);
    ctx.putImageData(img, 0, 0);
    if (part === 'legs' || part === 'armL') paintZekkenText(ctx, colors);
  };
  const P = this.partsOrig.p1, W = this.parts.p1;
  for (const part of ['head', 'torso', 'legs', 'legs_jodan', 'armL', 'armR']) {
    tintCanvas(P[part], W[part], part);
  }
  tintCanvas(this.shinaiOrig, this.shinai, 'shinai');
  tintCanvas(this.otsOrig.back, this.ots.back, 'back');
  tintCanvas(this.otsOrig.backWindup, this.ots.backWindup, 'backWindup');
  tintCanvas(this.otsOrig.backJodan, this.ots.backJodan, 'backJodan');
  tintCanvas(this.otsOrig.povHands, this.ots.povHands, 'povHands');
  return total;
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
  const lift = this.lift || 0; // A8: chỉ nâng P1 (OTS/POV) + mặt đất side một chút — P2 xa không cần nâng (nâng nữa thì đầu chui vào HUD)
  if (view === 'side') {
    const groundY = H * 0.84 - lift * 0.2;
    const h = H * 0.62;
    const x1 = 90 + ((match.p1.x - 70) / 820) * (W - 180);
    const x2 = 90 + ((match.p2.x - 70) / 820) * (W - 180);
    return { p1: { x: x1, y: groundY, h }, p2: { x: x2, y: groundY, h }, groundY };
  }
  if (view === 'pov') {
    const p2h = H * 1.25;
    const p2y = H * 1.02;
    return { p1: { x: W / 2, y: H - lift, h: H * 0.46 }, p2: { x: W / 2 + st * 20, y: p2y, h: p2h }, groundY: H };
  }
  // OTS (A9 — sửa tỉ lệ, Tiến chê 08/12 "nhìn kích thước lệch thế"):
  // quy tắc A0 cũ (P1 0.46H ≈ 330px/720, P2 = 520 − 0.85d) cho P2 TO HƠN
  // P1 ở cự ly bắt đầu (d=260: P2 299 > P1 248 canvas) — ngược phối cảnh.
  // Sửa lần 1 (P1 0.70H, P2 = 429 − 0.844d) vẫn chưa đủ: đo trên ảnh thật
  // thấy THÂN người (men→chân) mới là cái mắt so, không phải chiều cao ảnh
  // vẽ — ảnh back có shinai chìa trên đầu nên thân chỉ ≈0.847×cao ảnh,
  // ảnh front thân ≈0.958×cao ảnh → ở chika (d=100) thân 2 người bằng nhau.
  // Mới: P1 0.80H desktop (thân ≈404px trên khung 720); P2 = 390 − 0.58d
  // kẹp [150, p1h−12] — thân P1/P2 ≈ 1.60 / 1.31 / 1.15 ở d=260/170/100,
  // đầu P2 vẫn thấy phía trên đầu P1 ở mọi cự ly kể cả xa nhất (d=460).
  // Màn ngang điện thoại (compact): P1 0.71H + lift 100 để vừa khung 390px
  // mà chân không bị cụm nút che (xem game.js updateMobileLift).
  const p1h = H * (this.compact ? 0.71 : 0.80);
  let p2h = 390 - d * 0.58;
  const p2 = match.p2;
  if (p2.state === 'strike') p2h *= 1.15;
  else if (p2.state === 'windup') p2h *= 1 + 0.15 * clamp(p2.stateT / Math.max(0.01, p2.stateDur), 0, 1);
  if (match.p1.state === 'strike') p2h *= 1.12;
  p2h = clamp(p2h, 150, p1h - 12); // P2 không bao giờ to hơn P1, kể cả lúc vung
  const p2feet = clamp(H * (0.60 + (260 - d) * 0.00125), H * 0.56, H * 0.82);
  return {
    p1: { x: W / 2 + st * 26, y: H + 8 - lift, h: p1h },
    p2: { x: W / 2 + st * 20, y: p2feet, h: p2h },
    groundY: p2feet
  };
};

Renderer.prototype.draw = function (view, match, fx) {
  const ctx = this.ctx;
  const W = this.canvas.width, H = this.canvas.height;
  if (!ctx) return;
  fx = fx || {};
  const lift = this.lift || 0; // A8: xem layout() — nâng mặt đất trên màn ngang điện thoại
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
      const w = L.p2.h * imgAspect(img);
      ctx.drawImage(img, L.p2.x - w / 2, L.p2.y - L.p2.h, w, L.p2.h);
    }
    if (this.ots.povHands) {
      const hw = W * 0.62;
      const hh = hw * (1 / imgAspect(this.ots.povHands));
      ctx.drawImage(this.ots.povHands, (W - hw) / 2, H - hh * 0.92 - lift, hw, hh);
    }
    // Nitou POV: tay trái cầm shoto — grip sát găng tay trái của ảnh
    // povHands (0.38W, 0.78H), lưỡi chĩa lên hơi trái về phía đối thủ.
    // Dài chỉ 0.16W: kiếm chĩa dọc hướng nhìn nên bị foreshorten mạnh
    // (0.28W trông như cột dọc cắm đất).
    if (match.p1.style === 'nitou') this._drawShotoOverlay(W * 0.38, H * 0.78 - lift, -100, W * 0.16);
  } else {
    // OTS — pose-swap ảnh back/front
    const p1 = match.p1, p2 = match.p2;
    let w2 = 0;
    const img2 = (p2.state === 'windup' || p2.state === 'strike')
      ? (this.ots.frontWu || this.ots.front)
      : (p2.kamae === 'jodan' ? (this.ots.frontJodan || this.ots.front) : this.ots.front);
    if (img2) {
      w2 = L.p2.h * imgAspect(img2);
      ctx.drawImage(img2, L.p2.x - w2 / 2, L.p2.y - L.p2.h, w2, L.p2.h);
    }
    let w1 = 0;
    const img1 = (p1.state === 'windup' || p1.state === 'strike')
      ? (this.ots.backWindup || this.ots.back)
      : (p1.kamae === 'jodan' ? (this.ots.backJodan || this.ots.back) : this.ots.back);
    if (img1) {
      w1 = L.p1.h * imgAspect(img1);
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
  // Replay label (A8: nâng theo lift để không bị cụm nút cảm ứng che)
  if (fx.replayLabel) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 22px sans-serif';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(fx.replayLabel, W / 2, H - 18 - lift);
    ctx.fillStyle = '#a67c00';
    ctx.fillText(fx.replayLabel, W / 2, H - 18 - lift);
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
  CFG, SHINAI, PART_W, PART_H,
  tint: {
    hexToHsl, hexToRgb, rgbToHsl, rgbToHsv, hslToRgb, classifyPixel, remapColor, tintBase,
    tintImageData, paintZekkenText, pointInPoly, ZEKKEN_POLY, TARE_POLY, TINT_BASE
  }
};
});

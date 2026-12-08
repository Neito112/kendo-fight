'use strict';
/* KENDO FIGHT v2 — items.js
   Dữ liệu đồ đạc (§9 + §10). Trang phục + phụ kiện CHỈ trang trí,
   KHÔNG chỉ số. NGOẠI LỆ DUY NHẤT: 5 LOẠI KIẾM CÓ CHỈ SỐ
   (tốc độ = hệ số thời gian vung/hồi chiêu; chính xác = hệ số
   cửa sổ PERFECT). Không tiền tệ trong game — tầng free mở khóa
   bằng hạng + danh hiệu/huy hiệu; tầng trả phí mua qua Xsolla
   Web Shop, quyền sở hữu xác minh server-side (§12 — làm ở
   A7 + online, không code shop trong vòng này). Màn Tủ đồ UI làm
   ở A7; ở A4 chỉ cần dữ liệu + getEquippedSword() để match.js dùng. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.KFItems = factory();
})(typeof self !== 'undefined' ? self : this, function () {

const LOADOUT_KEY = 'kf-loadout';

// rankIdx theo thang points.js (0 = 9 Kyu … 11 = 3 Dan)
const SWORDS = [
  { id: 'bamboo', name: 'Tre thường', kanji: '真竹', weight: '~470 g', length: '120 cm (size 39)',
    speed: 5, accuracy: 5, timeMult: 1.00, perfectMult: 1.00, bamboo: '#e8c88f',
    desc: 'Madake chuẩn — cân bằng, làm chuẩn so sánh.', unlock: { type: 'default' } },
  { id: 'carbon', name: 'Carbon', kanji: 'カーボン', weight: '~400 g', length: '120 cm (size 39)',
    speed: 8, accuracy: 4, timeMult: 0.85, perfectMult: 0.80, bamboo: '#e8e6df',
    desc: 'Nhanh nhất (0,85× thời gian) nhưng khó căn nhất (0,80× cửa sổ).', unlock: { type: 'rank', rankIdx: 4 } },
  { id: 'dobari', name: 'Dobari', kanji: '胴張り', weight: '~510 g', length: '120 cm (size 39)',
    speed: 4, accuracy: 8, timeMult: 1.15, perfectMult: 1.30, bamboo: '#d9b878',
    desc: 'Chuôi dày, cân bằng dồn về tsuka — chậm nhất (1,15×) nhưng chính xác nhất (1,30×).', unlock: { type: 'rank', rankIdx: 6 } },
  { id: 'koto', name: 'Koto', kanji: '古刀', weight: '~500 g', length: '120 cm (size 39)',
    speed: 4, accuracy: 6, timeMult: 1.10, perfectMult: 1.15, bamboo: '#8a4a30',
    desc: 'Đầu nặng (1,10× thời gian / 1,15× cửa sổ).', unlock: { type: 'rank', rankIdx: 5 } },
  { id: 'smoked', name: 'Tre hun khói', kanji: '燻竹', weight: '~480 g', length: '120 cm (size 39)',
    speed: 6, accuracy: 6, timeMult: 0.95, perfectMult: 1.10, bamboo: '#5a3a28',
    desc: 'Nhanh hơn chuẩn một chút, dễ căn hơn chuẩn một chút.', unlock: { type: 'badge', badge: 'sword1' } }
];
// Nitou: shoto cố định (nhẹ ~290 g).
const SHOTO = { id: 'shoto', name: 'Shoto', weight: '~290 g', length: '≤62 cm',
  speed: 7, accuracy: 7, timeMult: 0.85, perfectMult: 0.85 };

const CLOTHING = {
  keikogi: [
    { id: 'keikogi-navy', name: 'Keikogi chàm navy', color: '#2b3a8f', unlock: { type: 'default' } },
    { id: 'keikogi-white', name: 'Keikogi trắng', color: '#f2ede4', unlock: { type: 'default' } },
    { id: 'keikogi-black', name: 'Keikogi đen', color: '#1c1c22', unlock: { type: 'rank', rankIdx: 2 } },
    { id: 'keikogi-grey', name: 'Keikogi xám', color: '#6a6a72', unlock: { type: 'rank', rankIdx: 4 } },
    { id: 'keikogi-red', name: 'Keikogi đỏ son', color: '#a93226', unlock: { type: 'paid' } }
  ],
  hakama: [
    { id: 'hakama-navy', name: 'Hakama chàm navy', color: '#232c66', unlock: { type: 'default' } },
    { id: 'hakama-black', name: 'Hakama đen', color: '#171722', unlock: { type: 'default' } },
    { id: 'hakama-white', name: 'Hakama trắng', color: '#f2ede4', unlock: { type: 'rank', rankIdx: 3 } },
    { id: 'hakama-grey', name: 'Hakama xám', color: '#5a5a62', unlock: { type: 'rank', rankIdx: 5 } },
    { id: 'hakama-red', name: 'Hakama đỏ son', color: '#a93226', unlock: { type: 'paid' } }
  ],
  men: [
    { id: 'men-navy', name: 'Men chàm navy', color: '#2b3a8f', unlock: { type: 'default' } },
    { id: 'men-black', name: 'Men đen', color: '#16161d', unlock: { type: 'rank', rankIdx: 2 } },
    { id: 'men-white', name: 'Men trắng', color: '#e8e2d2', unlock: { type: 'rank', rankIdx: 4 } },
    { id: 'men-red', name: 'Men đỏ son', color: '#a93226', unlock: { type: 'paid' } }
  ],
  menHimo: [
    { id: 'himo-navy', name: 'Men-himo chàm', color: '#2b3a8f', unlock: { type: 'default' } },
    { id: 'himo-white', name: 'Men-himo trắng', color: '#f2ede4', unlock: { type: 'default' } },
    { id: 'himo-red', name: 'Men-himo đỏ', color: '#c22', unlock: { type: 'rank', rankIdx: 3 } },
    { id: 'himo-gold', name: 'Men-himo vàng gold', color: '#b08d3e', unlock: { type: 'paid' } }
  ],
  kote: [
    { id: 'kote-white', name: 'Kote trắng', color: '#f2ede4', unlock: { type: 'default' } },
    { id: 'kote-navy', name: 'Kote chàm', color: '#2b3a8f', unlock: { type: 'rank', rankIdx: 2 } },
    { id: 'kote-black', name: 'Kote đen', color: '#1c1c22', unlock: { type: 'rank', rankIdx: 5 } },
    { id: 'kote-red', name: 'Kote đỏ son', color: '#a93226', unlock: { type: 'paid' } }
  ],
  do: [
    { id: 'do-black', name: 'Do đen', color: '#16161d', unlock: { type: 'default' } },
    { id: 'do-redbrown', name: 'Do nâu đỏ', color: '#6e2f24', unlock: { type: 'rank', rankIdx: 3 } },
    { id: 'do-navy', name: 'Do chàm', color: '#2b3a8f', unlock: { type: 'rank', rankIdx: 6 } },
    { id: 'do-gold', name: 'Do vàng gold', color: '#b08d3e', unlock: { type: 'paid' } }
  ],
  tare: [
    { id: 'tare-navy', name: 'Tare chàm', color: '#2b3a8f', unlock: { type: 'default' } },
    { id: 'tare-black', name: 'Tare đen', color: '#1c1c26', unlock: { type: 'default' } },
    { id: 'tare-white', name: 'Tare trắng', color: '#f2ede4', unlock: { type: 'rank', rankIdx: 4 } },
    { id: 'tare-red', name: 'Tare đỏ son', color: '#a93226', unlock: { type: 'paid' } }
  ]
};
// Phụ kiện: tối đa 3 món, mỗi món 1 ô riêng.
const ACCESSORIES = {
  sword: [ // Ô KIẾM
    { id: 'acc-tsuba-red', name: 'Tsuba đỏ', unlock: { type: 'default' } },
    { id: 'acc-tsuba-brass', name: 'Tsuba vàng đồng', unlock: { type: 'rank', rankIdx: 3 } },
    { id: 'acc-tsuka-red', name: 'Tsuka đỏ', unlock: { type: 'rank', rankIdx: 2 } },
    { id: 'acc-sakigawa-white', name: 'Sakigawa trắng', unlock: { type: 'default' } },
    { id: 'acc-tsuba-black', name: 'Tsuba đen bóng', unlock: { type: 'paid' } }
  ],
  men: [ // Ô MEN
    { id: 'acc-tenugui-blue', name: 'Tenugui hoa văn xanh', unlock: { type: 'default' } },
    { id: 'acc-tenugui-white', name: 'Tenugui trắng', unlock: { type: 'default' } },
    { id: 'acc-himo-red', name: 'Men-himo đỏ', unlock: { type: 'rank', rankIdx: 3 } },
    { id: 'acc-tenugui-red', name: 'Tenugui hoa văn đỏ', unlock: { type: 'paid' } }
  ],
  zekken: [ // Ô THẺ TÊN (zekken trên tare)
    { id: 'acc-zekken-std', name: 'Zekken nền trắng chữ đen (chuẩn)', unlock: { type: 'default' } },
    { id: 'acc-zekken-navy', name: 'Zekken nền chàm chữ trắng', unlock: { type: 'rank', rankIdx: 2 } },
    { id: 'acc-zekken-black', name: 'Zekken nền đen chữ vàng + viền', unlock: { type: 'badge', badge: 'sword2' } },
    { id: 'acc-zekken-gold', name: 'Zekken nền vàng chữ đỏ', unlock: { type: 'paid' } }
  ]
};

function defaultLoadout() {
  return {
    sword: 'bamboo', daito: 'bamboo', style: 'ittou',
    keikogi: 'keikogi-navy', hakama: 'hakama-navy', men: 'men-navy',
    menHimo: 'himo-navy', kote: 'kote-white', do: 'do-black', tare: 'tare-navy',
    accessories: { sword: null, men: null, zekken: 'acc-zekken-std' },
    playerName: 'Bạn', club: 'Kendo Fight'
  };
}

function storage() {
  try { if (typeof localStorage !== 'undefined') return localStorage; } catch (e) {}
  return null;
}

function loadLoadout(store) {
  const st = store || storage();
  if (!st) return defaultLoadout();
  try {
    const raw = st.getItem(LOADOUT_KEY);
    if (!raw) return defaultLoadout();
    return Object.assign(defaultLoadout(), JSON.parse(raw));
  } catch (e) { return defaultLoadout(); }
}

function saveLoadout(loadout, store) {
  const st = store || storage();
  if (!st) return false;
  try { st.setItem(LOADOUT_KEY, JSON.stringify(loadout)); return true; } catch (e) { return false; }
}

function getSwordById(id) {
  return SWORDS.find(s => s.id === id) || SWORDS[0];
}

function isUnlocked(item, profile) {
  if (!item || !item.unlock) return true;
  const u = item.unlock;
  if (u.type === 'default') return true;
  if (!profile) return false;
  const rankIdx = profile.rankIndex !== undefined ? profile.rankIndex
    : Math.min(11, Math.floor(((profile.points && profile.points.total) || 0) / 100));
  if (u.type === 'rank') return rankIdx >= u.rankIdx;
  if (u.type === 'badge') return (profile.badges || []).some(b => b.id === u.badge);
  // TRẢ PHÍ (§12): quyền sở hữu chỉ tin server — profile.paidOwned chỉ
  // được set từ entitlements server ở giai đoạn online, KHÔNG bao giờ
  // đọc từ localStorage. Offline / chưa có entitlements = khóa.
  if (u.type === 'paid') return (profile.paidOwned || []).includes(item.id);
  return false;
}

// Kiếm đang trang bị -> hệ số cho match.js. Nitou: daito dùng chỉ số
// cây daito đã trang bị, shoto cố định 0.85x/0.85x.
function getEquippedSword(loadout) {
  const lo = loadout || defaultLoadout();
  const s = getSwordById(lo.style === 'nitou' ? (lo.daito || lo.sword) : lo.sword);
  return { id: s.id, name: s.name, timeMult: s.timeMult, perfectMult: s.perfectMult };
}
function getEquippedSwords(loadout) {
  const lo = loadout || defaultLoadout();
  if (lo.style === 'nitou') {
    return { daito: getEquippedSword(lo), shoto: Object.assign({}, SHOTO) };
  }
  return { daito: getEquippedSword(lo), shoto: null };
}

function findClothing(slot, id) {
  return (CLOTHING[slot] || []).find(c => c.id === id) || null;
}
function findAccessory(slot, id) {
  return (ACCESSORIES[slot] || []).find(a => a.id === id) || null;
}

// Trang bị 1 món trang phục. Trả { ok, reason } — reason là mã ngắn
// ('locked-rank' | 'locked-badge' | 'locked-paid' | 'unknown'), UI tự
// dịch ra câu ngắn. Himo đồng bộ 2 chiều với phụ kiện men-himo đỏ.
function equipClothing(loadout, slot, id, profile) {
  const lo = loadout || defaultLoadout();
  const item = findClothing(slot, id);
  if (!item) return { ok: false, reason: 'unknown' };
  if (!isUnlocked(item, profile)) return { ok: false, reason: 'locked-' + item.unlock.type };
  lo[slot] = id;
  if (slot === 'menHimo') {
    if (id === 'himo-red') lo.accessories.men = 'acc-himo-red';
    else if (lo.accessories.men === 'acc-himo-red') lo.accessories.men = null;
  }
  return { ok: true };
}
// Trang bị/tháo 1 phụ kiện (id null = tháo). Mỗi ô chỉ 1 món.
function equipAccessory(loadout, slot, id, profile) {
  const lo = loadout || defaultLoadout();
  if (!lo.accessories) lo.accessories = { sword: null, men: null, zekken: null };
  if (id === null) {
    if (slot === 'men' && lo.accessories.men === 'acc-himo-red' && lo.menHimo === 'himo-red') lo.menHimo = 'himo-navy';
    lo.accessories[slot] = null;
    return { ok: true };
  }
  const item = findAccessory(slot, id);
  if (!item) return { ok: false, reason: 'unknown' };
  if (!isUnlocked(item, profile)) return { ok: false, reason: 'locked-' + item.unlock.type };
  lo.accessories[slot] = id;
  if (slot === 'men') {
    if (id === 'acc-himo-red') lo.menHimo = 'himo-red';
    else if (lo.menHimo === 'himo-red') lo.menHimo = 'himo-navy';
  }
  return { ok: true };
}
// Đổi kiếm: 1 bộ sưu tập kiếm duy nhất — daito (nitou) là cùng cây kiếm.
function equipSword(loadout, id, profile) {
  const lo = loadout || defaultLoadout();
  const item = getSwordById(id);
  if (!item || item.id !== id) return { ok: false, reason: 'unknown' };
  if (!isUnlocked(item, profile)) return { ok: false, reason: 'locked-' + item.unlock.type };
  lo.sword = id; lo.daito = id;
  return { ok: true };
}

// Gom màu/thuộc tính hiệu dụng của loadout để renderer tô.
// tsuba/tsuka/sakigawa: null = giữ nguyên art gốc.
// tenugui: 'blue' = giữ hoa văn xanh gốc | 'white' = trắng trơn | 'red' = hoa văn đỏ.
// zekken: null = giữ nguyên art gốc (chàm đậm + chữ trắng).
const ZEKKEN_STYLES = {
  'acc-zekken-std':   { bg: '#f2ede4', text: '#2b2620', border: null },
  'acc-zekken-navy':  { bg: '#2b3a8f', text: '#f2ede4', border: null },
  'acc-zekken-black': { bg: '#16161d', text: '#d4a017', border: '#d4a017' },
  'acc-zekken-gold':  { bg: '#b08d3e', text: '#a93226', border: '#a93226' }
};
function resolveColors(loadout) {
  const lo = loadout || defaultLoadout();
  const acc = lo.accessories || {};
  const cloth = slot => { const it = findClothing(slot, lo[slot]); return it ? it.color : null; };
  let tsuba = null, tsuka = null, sakigawa = null, tenugui = 'blue';
  if (acc.sword === 'acc-tsuba-red') tsuba = '#c22';
  else if (acc.sword === 'acc-tsuba-brass') tsuba = '#b08d3e';
  else if (acc.sword === 'acc-tsuba-black') tsuba = '#1c1c22';
  if (acc.sword === 'acc-tsuka-red') tsuka = '#c22';
  if (acc.sword === 'acc-sakigawa-white') sakigawa = '#f2ede4';
  if (acc.men === 'acc-tenugui-white') tenugui = 'white';
  else if (acc.men === 'acc-tenugui-red') tenugui = 'red';
  return {
    keikogi: cloth('keikogi') || '#2b3a8f',
    hakama: cloth('hakama') || '#232c66',
    men: cloth('men') || '#2b3a8f',
    himo: acc.men === 'acc-himo-red' ? '#c22' : (cloth('menHimo') || '#2b3a8f'),
    kote: cloth('kote') || '#f2ede4',
    do: cloth('do') || '#16161d',
    tare: cloth('tare') || '#2b3a8f',
    bamboo: getSwordById(lo.style === 'nitou' ? (lo.daito || lo.sword) : lo.sword).bamboo || '#e8c88f',
    tsuba, tsuka, sakigawa, tenugui,
    zekken: ZEKKEN_STYLES[acc.zekken] || null,
    playerName: lo.playerName || 'Bạn',
    club: lo.club || 'Kendo Fight'
  };
}

// Đồng bộ loadout lên server — STUB cho giai đoạn online.
// Vòng A7 chỉ lưu localStorage (saveLoadout). Online: thay bằng PUT thật;
// quyền sở hữu món trả phí được server xác minh, không tin client.
function syncLoadoutToServer(loadout) {
  return Promise.resolve({ ok: false, reason: 'offline' });
}
// Entitlements món trả phí — STUB: online lấy từ server lúc đăng nhập
// rồi gán vào profile.paidOwned. Offline: [] (mọi món paid đều khóa).
function getEntitlements() { return []; }

return {
  LOADOUT_KEY, SWORDS, SHOTO, CLOTHING, ACCESSORIES, ZEKKEN_STYLES,
  defaultLoadout, loadLoadout, saveLoadout,
  getSwordById, isUnlocked, getEquippedSword, getEquippedSwords,
  findClothing, findAccessory, equipClothing, equipAccessory, equipSword,
  resolveColors, syncLoadoutToServer, getEntitlements
};
});

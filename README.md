# KENDO FIGHT — Đấu kiếm Nhật

Game đấu kiếm Nhật (kendo) chạy trực tiếp trên trình duyệt — không cần cài đặt.
Lấy cảm hứng từ game "KENDO CHAMPIONSHIP" (kendoippon.com), nhưng nhiều nút hơn,
luật kĩ hơn, và có nút **Seme 攻め** làm trung tâm.

Chơi ngay: https://neito112.github.io/kendo-fight/

## Cách chơi

- **Mục tiêu:** ghi 2 ippon trước thì thắng (**sanbon-shobu 三本勝負**).
  Hết 3 phút mà một bên có 1 ippon thì bên đó thắng. Hòa → **encho 延長**
  (hiệp phụ sudden-death). Hết encho vẫn hòa → **hantei 判定** (trọng tài xử
  thắng theo thế trận: thể lực + thế thủ + seme).
- **Đòn hợp lệ (yuko-datotsu 有効打突):** chỉ 4 mục tiêu — Men 面 (đầu),
  Kote 小手 (cổ tay), Do 胴 (hông), Tsuki 突き (đâm họng). Đòn phải đúng tầm
  (maai), đúng tư thế, có kiai, và có zanshin sau đòn.
- **Maai 間合い:** Toma 遠間 (xa — đánh hụt), Issoku-itto-no-maai 一足一刀の間合い
  (một bước là tới — tầm đánh chuẩn), Chika-ma 近間 (sát nhau).
- **Hansoku 反則 — jogai 場外:** bước ra ngoài biên sân = 1 lỗi, lỗi lần 2 =
  đối thủ được 1 ippon.

## Nút bấm

| Nút | Phím | Tác dụng |
|---|---|---|
| ◀ Tiến / Lùi ▶ | A / D hoặc ← / → | Quản lý maai. Nhấn đúp tiến = fumikomi 踏み込み (lao tới). |
| Men 面 | J | Đánh đầu. Đòn cơ bản, tỉ lệ ippon cao nhất. |
| Kote 小手 | K | Đánh cổ tay. Nhanh, mở đòn cho nidan-waza. |
| Do 胴 | L | Đánh hông. Chậm hơn nhưng mạnh. |
| Tsuki 突き | U | Đâm họng. Chỉ hiệu quả ở tầm gần, rủi ro cao. |
| Parry (Đỡ/Gạt) | Space | Đỡ đúng thời điểm → mở cửa sổ phản đòn 0.8s (kaeshi/suriage). |
| **Seme 攻め (GIỮ)** | **S / Shift (giữ)** | **Ép.** Giữ để dồn khí thế, bào mòn thế thủ đối thủ → Kuzushi 崩し (mất thế) 1.5s: đòn tiếp theo trúng sạch là ippon. Giữ quá 2.5s thì chính mình lộ sơ hở (suki 隙). |
| **Feint (đòn giả)** | **Seme + Men/Kote/Do** | Lay kiếm (lắc đầu kiếm) giả đánh vào mục tiêu đó — dụ đối thủ đỡ nhầm chỗ, rồi đánh thật ngay (nidan-waza, ví dụ: giả Men → Kote thật). |
| Kamae 構え | C | Đổi Chudan 中段 ↔ Jodan 上段. Jodan: Men mạnh hơn, nhưng hở Kote/Do. |
| Kiai 気合 | H | Hét: hồi thế thủ, gây áp lực nhỏ lên đối thủ. |
| Tạm dừng / Tiếng | Esc / M | Tạm dừng / bật-tắt tiếng. |

## Chế độ

- **Friendly — leo hạng:** đấu với AI, 5 hạng: 9 Kyu → 5 Kyu → 1 Kyu → 1 Dan → 3 Dan.
  Thắng thì thăng hạng. AI biết giữ maai, dùng seme, feint ở hạng cao, parry theo
  thời gian phản ứng từng hạng, và trừng phạt đòn hụt.
- **Training:** tập với hình nộm — tập đòn, tập feint, tập seme → kuzushi.
- **2P local (chỉ bàn phím):** P1: A/D di chuyển · S Seme · F Men · G Kote · H Do ·
  T Tsuki · V Parry · R Kamae · Y Kiai. P2: ←/→ di chuyển · L Seme · I Men ·
  O Kote · P Do · U Tsuki · Enter Parry · K Kamae · J Kiai.

## Thời cơ đánh (Datotsu no kikai 打突の機会)

- **Debana 出鼻:** đánh ngay khi đối thủ vừa khởi đòn = ippon đặc biệt.
- **Kaeshi 返し:** đỡ rồi phản đòn ngay trong cửa sổ 0.8s.
- **Nidan-waza 二段技:** đòn giả rồi đòn thật (ví dụ: Kote → Men).

## Luật tham khảo

FIK — Regulations of Kendo Shiai and Shinpan (sửa đổi 26/07/2023).
Khái niệm seme / maai / kuzushi / zanshin theo truyền thống kendo và bài viết
của Alexander Bennett, "The First Strike is Worth a Thousand" (Budo Books).

## Chạy local

```sh
python3 -m http.server 8000
# mở http://localhost:8000
```

Không cần build, không dependency — chỉ `index.html`, `style.css`, `game.js`.

---

# KENDO FIGHT — Japanese Kendo Fighting Game (English)

A browser kendo fighting game — no install needed. Inspired by "KENDO CHAMPIONSHIP"
(kendoippon.com), with more buttons, deeper rules, and **Seme 攻め** as the core mechanic.

Play: https://neito112.github.io/kendo-fight/

## Rules

- **Sanbon-shobu:** first to 2 ippon wins. At 3:00, one ippon wins. Tie → **encho**
  (sudden-death overtime). Still tied → **hantei** (judges decide by stamina +
  composure + seme).
- **Valid targets (yuko-datotsu):** Men (head), Kote (wrist), Do (torso), Tsuki (throat thrust).
- **Maai:** Toma (too far — whiff), Issoku-itto-no-maai (one-step distance — ideal),
  Chika-ma (close, tsuba-zeriai).
- **Hansoku — jogai:** stepping out of bounds = 1 fault; 2nd fault = opponent ippon.

## Controls

Move A/D or ←/→ (double-tap forward = fumikomi lunge) · Men J · Kote K · Do L ·
Tsuki U · Parry Space (timed parry opens a 0.8s counter window) · **Seme (hold S/Shift)** —
build pressure, break opponent Composure → Kuzushi window · **Feint (Seme + Men/Kote/Do)** —
sword-shake fake attack that baits the AI into guarding the wrong target, then strike
for real (nidan-waza) · Kamae C (Chudan/Jodan) · Kiai H.

## Modes

- **Friendly (rank ladder):** vs AI, 5 ranks: 9 Kyu → 5 Kyu → 1 Kyu → 1 Dan → 3 Dan.
- **Training:** practice on a dummy.
- **2P local (keyboard only):** P1: A/D, S seme, F/G/H/T strikes, V parry, R kamae, Y kiai.
  P2: ←/→, L seme, I/O/P/U strikes, Enter parry, K kamae, J kiai.

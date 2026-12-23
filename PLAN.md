# Kế hoạch: Cờ tướng 3D anime

## 1. Phạm vi

**Bản đầu tiên có:**
- Người đấu máy (4 mức, cầm Đỏ hoặc Đen) và hai người chơi chung một máy
- Đủ luật cờ tướng, đi lại, ván mới, lịch sử nước đi
- Bàn cờ và 7 loại quân dựng 3D bằng code
- 7 hoạt ảnh ăn quân, cảnh "Chiếu!" và cảnh thắng thua
- Âm thanh, chạy được trên điện thoại

**Chưa làm:** chơi online, tài khoản, bảng xếp hạng, cửa hàng skin.

**Các lựa chọn mặc định (đổi trước khi bắt đầu nếu muốn):**

| Việc | Chọn | Lý do |
|---|---|---|
| Dáng quân | Tượng chạm đứng trên đế tròn; chữ Hán hiện khi nhìn từ trên | Đẹp như bộ cờ thật, vẫn có góc nhìn quen cho người chơi cờ |
| Màu | Vật liệu thật: ngà, sơn son, vàng đối ngọc, men lam, bạc | Khung truyện anime khi ăn quân nổi hơn trên nền thật |
| Model | Script nặn tượng và script Blender, ánh sáng cảnh nền tính sẵn | Vẫn sinh từ code, đẹp gần như ảnh dựng mà máy yếu vẽ được |
| Hoạt ảnh | Theo quân tấn công (7), ghép với phản ứng của quân thua (4) | Có 28 tổ hợp mà không phải làm từng cặp |

## 2. Cấu trúc thư mục

```
src/
  engine/
    types.ts        Kiểu dữ liệu, mã quân, toạ độ
    board.ts        Trạng thái bàn cờ, FEN, đi và hoàn nước
    moves.ts        Sinh nước đi, kiểm tra chiếu
    rules.ts        Kết thúc ván, lặp nước
    notation.ts     Ký hiệu Việt: "Pháo 2 bình 5"
    ai.ts           Tìm nước đi
    ai.worker.ts    Chạy ai.ts trong Web Worker
  view/
    scene.ts        Renderer, đèn, vòng lặp vẽ
    camera.ts       Góc máy, rung, cắt cảnh
    boardMesh.ts    Bàn cờ 3D
    pieces/         Mỗi loại quân một file, cùng một interface
    materials.ts    Texture chữ Hán và ký hiệu cảm xúc
    input.ts        Chạm, chuột, chọn quân
  fx/
    timeline.ts     Bộ chạy hoạt ảnh nhỏ
    attacks/        7 hoạt ảnh tấn công
    reactions.ts    4 phản ứng của quân thua
    particles.ts    Pool hạt: khói, sao, mảnh vỡ
    comicText.ts    Chữ hiệu ứng: "BÙM!", "CỐP!"
    audio.ts        Âm thanh tổng hợp bằng WebAudio
  ui/               Thanh trạng thái, nút bấm, bảng kết quả
  game.ts           Nối engine, view, fx và ui
```

## 3. Luật cờ

**Toạ độ:** cột 0 đến 8, hàng 0 đến 9. Đen ở hàng 0, Đỏ ở hàng 9. Đỏ đi trước.

**Thế cờ đầu:**
```
rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1
```

| Quân | Đỏ / Đen | Cách đi | Dễ sai ở |
|---|---|---|---|
| Tướng | 帥 / 將 | 1 ô ngang dọc, trong cung | Hai Tướng không được đối mặt trên cột trống |
| Sĩ | 仕 / 士 | 1 ô chéo, trong cung | |
| Tượng | 相 / 象 | 2 ô chéo, không qua sông | Bị chặn nếu có quân ở giữa đường chéo |
| Mã | 傌 / 馬 | 1 ô thẳng rồi 1 ô chéo | Bị cản nếu có quân ở ô thẳng đầu tiên |
| Xe | 俥 / 車 | Ngang dọc tuỳ ý | |
| Pháo | 炮 / 砲 | Đi như Xe | Ăn quân phải nhảy qua đúng một quân |
| Tốt | 兵 / 卒 | Tiến 1 ô | Qua sông mới được đi ngang, không bao giờ lùi |

**Kết thúc ván:**
- Bị chiếu bí thì thua.
- Hết nước đi cũng **thua**, không hoà như cờ vua.
- Thế cờ lặp lại 3 lần: nếu chỉ một bên chiếu liên tục trong chuỗi lặp thì bên đó thua, còn lại thì hoà.
- 120 nước đơn liên tiếp không ăn quân thì hoà.

Phần lặp nước là bản rút gọn, chưa xét luật đuổi quân dai của giải đấu.

## 4. Máy đấu

- Negamax có cắt tỉa alpha-beta, tìm sâu dần, bảng ghi nhớ thế cờ (Zobrist), tìm tiếp khi đang ăn quân.
- Điểm quân khởi đầu: Xe 900, Pháo 450, Mã 400, Sĩ 200, Tượng 200, Tốt 100 (qua sông 200), cộng điểm vị trí.

| Mức | Giới hạn | Cách chơi |
|---|---|---|
| Mới chơi | Sâu 1 | Chọn trong các nước kém tối đa 150 điểm, 25% số nước quên giữ quân, không để ý chiếu bí |
| Tập sự | Sâu 2 | Chọn ngẫu nhiên trong các nước gần tốt nhất |
| Kỳ thủ | Tối đa 0,8 giây | Nước tốt nhất tìm được |
| Cao thủ | Tối đa 2,5 giây | Nước tốt nhất tìm được |

## 5. Hình ảnh 3D

### Bàn cờ
- Mặt gỗ dày, cạnh bo. Lưới 9x10 giao điểm, quân đứng trên **giao điểm**, không đứng trong ô.
- Sông ở giữa trũng xuống, có nước chảy nhẹ và chữ 楚河 / 漢界.
- Hai cung có đường chéo và nền hơi khác màu.
- Xung quanh là đảo nhỏ trên mây, bên Đỏ và bên Đen có cờ trại riêng.

### Quân cờ
Mỗi quân gồm đế tròn và tượng bên trên. Chữ Hán nằm trên mặt đế, chỉ hiện khi nhìn từ trên. Mỗi loại phải nhận ra được chỉ bằng **bóng dáng**.

| Quân | Tạo hình | Nét hài |
|---|---|---|
| Tướng | Bụng tròn, mũ cao, áo choàng | Ngồi ghế, vuốt râu, hoảng khi bị chiếu |
| Sĩ | Gầy, mũ quan, cầm quạt | Lúc nào cũng nheo mắt |
| Tượng | Voi con mập, tai to | Hay ngủ gật |
| Mã | Ngựa chồm, bờm tết | Nhún nhảy không yên |
| Xe | Chiến xa hai bánh có mặt | Rung như đang nổ máy |
| Pháo | Khẩu pháo lùn, mắt trên nòng | Tự giật mình khi bắn |
| Tốt | Lính nhỏ, nón rộng, giáo ngắn | Run nhưng vẫn cố hăng |

- **Phân biệt phe:** không chỉ bằng màu. Đỏ là ngà và sơn son. Đen là ngọc và men lam. Chữ Hán hai bên cũng khác nhau.
- **Chất liệu:** PBR, chi tiết chạm khắc nướng vào ảnh pháp tuyến và ảnh hốc tối.
- **Biểu cảm:** mắt miệng là texture vẽ bằng canvas, đổi được: thường, hăng, hoảng, choáng (mắt xoáy), đắc ý.
- **Chữ Hán:** vẽ bằng canvas, font chỉ chứa 14 chữ quân cờ và 4 chữ trên sông.

Interface chung để sau này đổi sang file GLB mà không phải sửa chỗ khác:

```ts
interface PieceActor {
  root: THREE.Group;
  parts: Record<string, THREE.Object3D>; // body, head, weapon...
  setFace(face: 'normal' | 'fierce' | 'panic' | 'dizzy' | 'smug'): void;
  idle(time: number): void;
  reset(): void;
}
```

## 6. Hoạt ảnh ăn quân

**Nhịp chung, tối đa 2 giây:**

| Đoạn | Thời gian | Nội dung |
|---|---|---|
| Lấy đà | 0 – 0,4s | Máy quay hạ xuống, quân tấn công mặt hăng, quân kia hoảng |
| Lao tới | 0,4 – 0,9s | Nền vạch tốc độ, thân co giãn |
| Va chạm | 0,9 – 1,0s | Đứng hình 80ms, chớp sáng, rung máy, chữ to |
| Phản ứng | 1,0 – 1,6s | Quân thua bay, bẹp hoặc choáng |
| Trở về | 1,6 – 2,0s | Quân thắng đắc ý, máy quay về chỗ cũ |

**Theo quân tấn công:**

| Quân | Hoạt ảnh | Chữ |
|---|---|---|
| Tốt | Nhắm mắt chạy tới đâm bừa, mở mắt ra ngạc nhiên vì trúng | "HÂY!" |
| Pháo | Đạn vồng qua đầu quân làm ngòi, quân đó cúi xuống né | "BÙM!" |
| Xe | Rồ máy, phóng tới, phanh cháy khói | "RẦM!" |
| Mã | Nhảy theo hình chữ L, xoay người đá hậu | "BỐP!" |
| Tượng | Nhảy lên cao, bóng đen to dần, ngồi bẹp | "BẸP!" |
| Sĩ | Vụt qua, đứng quay lưng, gấp quạt, một nhịp sau quân kia mới đổ | "XOẸT!" |
| Tướng | Tát bằng tay áo rất nhẹ, quân kia bay rất xa | "BỐP CHÁT!" |

**Phản ứng của quân thua:** bay thành ngôi sao lấp lánh, bẹp như tờ giấy rồi bay theo gió, choáng mắt xoáy lăn khỏi bàn, giơ cờ trắng chạy mất.

**Cách ghép:** Tượng luôn làm bẹp, Tướng luôn đánh bay thành sao. Các quân khác chọn ngẫu nhiên, không lặp lại phản ứng vừa dùng.

**Để không bị chán:**
- Cảnh đầy đủ dành cho: ăn Xe, Pháo, Mã, và lần đầu mỗi loại quân ăn quân trong ván. Còn lại dùng bản ngắn 0,7 giây, không đổi góc máy.
- Chạm màn hình để bỏ qua.
- Cài đặt có ba lựa chọn: Đầy đủ, Ngắn, Tắt.

**Cảnh đặc biệt:**
- Chiếu: dải chữ "CHIẾU!" chạy ngang, Tướng bị chiếu toát mồ hôi. Tối đa 0,8 giây.
- Chiếu bí: Tướng thua rơi mũ, ngồi phịch. Bên thắng nhảy múa.

## 7. Điều khiển và giao diện

- Chạm quân để chọn, chạm điểm đích để đi. Vùng chạm rộng hơn hình quân.
- Hiện chấm ở điểm đi được, vòng tròn quanh quân ăn được, dấu ở nước vừa đi.
- Chọn quân bị ghim hoặc nước sai: quân lắc đầu, có dòng chữ ngắn nói lý do.
- Nút: Ván mới, Đi lại, Gợi ý, Từ trên, Cài đặt (âm thanh; cảnh ăn quân Đầy đủ, Ngắn, Tắt; xoay bàn). Nút **Từ trên** đưa máy quay thẳng xuống để dễ tính nước.
- Đấu với máy: Đi lại sẽ lùi hai nước đơn.
- Tôn trọng `prefers-reduced-motion`: tắt rung, chớp và đổi góc máy.
- Chớp sáng không quá 3 lần mỗi giây.

- Chạm vào thân tượng là chọn quân đó (`src/view/picking.ts`), không quy về ô phía sau.
- Bàn phím: mũi tên dời ô, Enter chọn hoặc đi, Esc bỏ chọn, U đi lại, G gợi ý, T nhìn từ trên.
- Mở màn hình chào thì ván dừng hẳn. Ván dở được lưu trong `localStorage` sau mỗi nước.

## 8. Các giai đoạn

### Giai đoạn 1: Luật cờ
Dựng dự án và toàn bộ `src/engine`, trừ máy đấu.

**Đạt khi:**
- Số nước đi từ thế cờ đầu (perft) khớp: độ sâu 1 = 44, 2 = 1.920, 3 = 79.666, 4 = 3.290.240.
- Có test riêng cho: cản chân Mã, chặn Tượng, ngòi Pháo, Tướng đối mặt, Tốt qua sông, hết nước đi là thua, lặp nước.
- Đi rồi hoàn nước trả về đúng thế cờ cũ.

### Giai đoạn 2: Chơi được bằng hình đơn giản
Bàn cờ 3D, quân tạm là đĩa tròn có chữ Hán, chọn và đi quân, hai người chơi, đi lại, góc nhìn từ trên.

**Đạt khi:** chơi trọn một ván trên điện thoại và máy tính, không đi được nước sai luật.

### Giai đoạn 3: Máy đấu
Máy tìm nước trong Web Worker, 4 mức.

**Đạt khi:**
- Tìm ra chiếu bí trong 1 nước ở ít nhất 5 thế cờ test, trong 2 nước ở ít nhất 3 thế.
- Hình không khựng khi máy nghĩ.
- Bấm Ván mới hoặc Đi lại khi máy đang nghĩ không làm hỏng ván.

### Giai đoạn 4: Quân cờ và cảnh nền
Làm **Tốt và Pháo trước**, dừng lại cho duyệt phong cách, rồi mới làm 5 quân còn lại và cảnh nền.

**Đạt khi:**
- Có trang `/gallery.html` xoay xem 14 quân với đủ 5 biểu cảm.
- Phân biệt được 7 loại quân ở góc chơi, trên màn hình rộng 390px.

### Giai đoạn 5: Hoạt ảnh
Làm bộ chạy hoạt ảnh và **trọn vẹn cảnh Pháo ăn quân trước**, dừng lại cho duyệt nhịp và độ hài, rồi làm 6 cảnh còn lại, cảnh chiếu và cảnh kết thúc.

**Đạt khi:**
- Trang gallery phát được từng cặp quân tấn công và phản ứng.
- Bỏ qua ở bất kỳ thời điểm nào, bàn cờ vẫn khớp với engine.

### Giai đoạn 6: Âm thanh và hoàn thiện
Âm thanh, cài đặt, bảng kết quả, tối ưu, tự lưu ván đang chơi.

**Đạt khi:**
- 60 khung hình/giây trên máy tính, từ 30 trở lên trên điện thoại tầm trung.
- Dưới 150 lệnh vẽ (draw call) ở góc chơi bình thường.
- Tải lại trang vẫn còn ván đang chơi.

## 9. Rủi ro

| Rủi ro | Cách xử lý |
|---|---|
| Quân chibi rối mắt, khó tính nước | Chữ Hán to trên đĩa, có góc nhìn từ trên, duyệt sớm ở giai đoạn 4 |
| Quân hàng trước che quân hàng sau | Quân cao không quá 1,3 lần khoảng cách hai giao điểm, máy quay nghiêng khoảng 55 độ |
| 32 nhân vật làm nặng điện thoại | Gộp các phần không cử động, dùng chung material, giới hạn pixel ratio ở 2 |
| Hoạt ảnh lệch với ván cờ | Engine là nguồn đúng duy nhất, cuối mỗi cảnh luôn đặt lại vị trí theo engine |

## 10. Câu lệnh bắt đầu

Dán vào Claude Code:

```
Đọc CLAUDE.md và PLAN.md. Làm Giai đoạn 1, viết test trước rồi mới viết code.
Xong thì chạy test, báo kết quả perft từng độ sâu và dừng lại chờ tôi duyệt.
```

Các giai đoạn sau:

```
Duyệt. Làm tiếp Giai đoạn [số] theo PLAN.md, kiểm tra đủ các mục "Đạt khi" rồi dừng.
```

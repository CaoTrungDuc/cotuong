# Cờ tướng 3D anime

Game cờ tướng 3D chạy trên web. Quân cờ là tượng chạm ngà, ngọc và sơn son đứng trên đế tròn, đặt ở sân đá nhìn ra vịnh; ăn quân có hoạt ảnh anime hài. Kế hoạch chi tiết nằm ở `PLAN.md`.

## Cách làm việc
- Làm lần lượt từng giai đoạn trong `PLAN.md`. Xong một giai đoạn thì chạy kiểm tra, đối chiếu mục "Đạt khi", báo kết quả rồi dừng chờ duyệt.
- Mỗi giai đoạn là một commit riêng.
- Giai đoạn có hình ảnh: mở game thật, chụp màn hình ở 390x844 và 1440x900, tự xem ảnh trước khi báo xong.

## Công nghệ
- Vite, TypeScript strict, Three.js (WebGLRenderer), Vitest. Giao diện dùng HTML/CSS thuần, không React.
- Không thêm thư viện khác nếu chưa hỏi.

## Lệnh
- `npm run dev`: chạy thử
- `npm test`: test luật và máy đấu
- `npm run build`: kiểm tra kiểu và build
- `BLENDER_PYTHON=<python có bpy> npm run sculpt`: nặn lại 7 tượng (lưới, UV, ảnh chi tiết), vài phút
- `<python có bpy> tools/blender/board_face.py`, `foliage.py`: vẽ lại mặt bàn, lá cây
- `<python có bpy> tools/blender/bake.py <phần>`: dựng cảnh và tính sẵn ánh sáng. Sửa `world.py` thì chạy lại phần liên quan, rồi `props` (nếu đổi đồ vật) và cuối cùng là `mesh`

## Quy tắc kiến trúc
- `src/engine` không được import Three.js, DOM hay bất cứ thứ gì trong `src/view`.
- Engine áp dụng nước đi ngay lập tức. View chỉ diễn lại sự kiện, không tự quyết định luật.
- Mọi hoạt ảnh phải bỏ qua được, và khi kết thúc (kể cả bị bỏ qua) quân cờ phải nằm đúng vị trí theo engine.
- Máy tính nước đi trong Web Worker, không chặn luồng vẽ.
- Hình khối, texture và âm thanh tạo bằng code (kể cả script Blender trong `tools/blender`, `bpy` cài từ PyPI). Không tải model hay nhạc từ ngoài.
- Dùng chung geometry và material giữa các quân. Hiệu ứng lấy từ pool, không tạo mới trong vòng lặp vẽ.

## Phong cách
- Bàn cờ, quân cờ, cảnh nền: vật liệu và ánh sáng như thật. Cảnh nền dùng ánh sáng tính sẵn, bàn và quân dùng PBR với một nguồn nắng.
- Chữ Hán trên quân chỉ hiện khi nhìn từ trên; góc thường không gắn thẻ chữ vào quân.
- Cảnh ăn quân giữ nét truyện tranh, tương phản với phần còn lại.
- Thiết kế nhân vật, màu sắc và hiệu ứng phải là của riêng game này. Không sao chép game cờ vua trong video tham khảo hay nhân vật anime có sẵn.
- Hài hước, không máu me: quân thua bị choáng, bay đi, bẹp dí, không chết.
- Chữ trong giao diện là tiếng Việt có dấu.

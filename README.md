# 60 Giây KTX: Noel Đóng Băng

**[▶ Chơi ngay trên trình duyệt](https://60-giay-ktx-noel-dong-bang.vercel.app)** (cần máy tính có bàn phím, nên bật tiếng)

Đêm 24/12, siêu bão băng ập xuống. Loa KTX hú còi: 60 giây nữa cắt cầu dao tổng, cửa chống băng ở khu sinh hoạt chung đóng sập. Nam, Minh và Chân phải vơ đồ chạy về phòng, rồi sống bằng những gì vơ được. Còn đồ án thì có sóng lại là phải nộp ngay.

Game web 2D chơi một mình, tiếng Việt, lấy cảm hứng từ "60 Seconds!". Toàn bộ hình là nét mực vẽ bằng code trên Canvas.

![Màn tiêu đề: logo đồng hồ 60 giây, menu, và ba sinh viên quanh ngọn nến trong phòng KTX](docs/man-dau.jpg)

## Cách chơi

**Chọn người chạy.** Nam cân bằng, Minh nhanh mà ít tay, Chân ôm nhiều mà chậm. Chơi quen rồi thì bật thêm Thử thách: tối om từ giây 0, chỉ còn 35 giây, hoặc bão lạnh hơn 80%.

![Màn chọn người chạy: đang chọn Minh, bật thử thách Tối om từ giây 0](docs/chon-nguoi-chay.jpg)

**Phase 1, vơ đồ trong 60 giây.** Cầm đèn pin mò trong bóng tối, ôm càng nhiều chạy càng chậm. Đồ mang về tới thảm PHÒNG KTX mới tính. Hết giờ mà chưa đứng ở cửa phòng là kẹt ngoài, thua luôn.

![Phase 1: Chân ôm loa kẹo kéo với laptop, đèn pin rọi trúng con gấu bông](docs/vo-do.jpg)

**Phase 2, sống qua từng ngày.** Mọi việc nằm trong cuốn sổ tay: đọc nhật ký, chọn cách xử lý sự kiện, rồi chia mì, nước, pin và phân việc cho từng người.

- Pin vừa để sưởi vừa để làm đồ án, nên đêm nào cũng phải chọn.
- Không có laptop thì không làm đồ án được.
- Cử một người ra ngoài kiếm đồ, mang theo được một món. Món đó giúp chuyến đi nhưng có thể hỏng hoặc mất. Vừa về thì phải ở phòng một đêm mới đi tiếp được.
- Để lạnh quá hoặc dầm tuyết là ốm. Người ốm chỉ nằm nghỉ, phải có túi sưởi hoặc thuốc mới khỏi.
- Thắng là được đoàn cứu hộ đón đủ ba người. Nộp đồ án xong vẫn còn kẹt trong bão, nhưng tin kêu cứu gửi kèm sẽ gọi được xe tới. Còn ba đường khác không cần đồ án.
- Làm đồ án liên tục hoặc bị nhốt lâu thì dễ ngáo: cho nghỉ, có bộ bài Uno hay gấu bông thì mau tỉnh hơn.
- Càng để lâu trời càng lạnh và đồ càng khó kiếm.

![Phase 2: đàn anh khóa trên sang "mượn" kho, mỗi lựa chọn có nhãn giá](docs/so-tay.jpg)

Căn phòng thay đổi theo ván chơi: vỏ mì, chai rỗng và đồ hỏng cứ dồn lại dưới sàn.

![Phòng KTX ngày 9: laptop bốc khói, áo mưa rách, vỏ mì và chai rỗng](docs/phong.jpg)

Có 110 sự kiện và 23 ending, ending chưa mở có gợi ý trong Bộ sưu tập. Ván đang chơi tự lưu trong trình duyệt từ Phase 2.

![Màn kết: thắng với ending "Đoàn xe phá băng tới cổng", có ghi thử thách đã bật](docs/man-ket.jpg)

| Phím | Tác dụng |
|---|---|
| WASD hoặc phím mũi tên | Chạy |
| Chuột | Rọi đèn pin |
| Space hoặc E | Nhặt đồ |
| Tab | Mở sổ tay (Phase 2) |
| Esc | Cài đặt, tạm dừng, đóng sổ |

Phase 1 cần bàn phím nên chưa chơi được trên điện thoại.

## Các phiên bản

| Phiên bản | Có gì mới | Sự kiện | Ending |
|---|---|---|---|
| **V1.2.1** (hiện tại) | Màn tiêu đề toàn màn hình có menu, màn chọn người chạy riêng | 110 | 23 |
| **V1.2.0** | Chọn Nam, Minh hoặc Chân để chạy 60 giây; 3 thử thách bật tắt ở màn đầu; tích nhiều đồ thì bị đột kích | 110 | 23 |
| **V1.1.0** | Thắng là phải được cứu khỏi bão, có 4 đường cứu hộ; trạng thái ngáo; điểm mạnh, điểm yếu riêng từng người; tiếng gõ cửa | 104 | 23 |
| **V1.0.0** | Bản đầy đủ đầu tiên: vơ đồ trong 60 giây, sống từng ngày bằng sổ tay, bệnh, ra ngoài kiếm đồ, làm và nộp đồ án, Bộ sưu tập ending | 80 | 19 |

Chi tiết từng bản nằm trong [CHANGELOG.md](CHANGELOG.md).

## Chạy trên máy

Cần Node.js 22.18 trở lên (đang phát triển trên bản 24).

```bash
git clone https://github.com/namduong-dev1809/frozen-dorm-60s.git
cd frozen-dorm-60s
npm install
npm run dev
```

Mở địa chỉ Vite in ra. Thêm `?seed=1` vào URL để chơi lại đúng một ván.

| Lệnh | Việc |
|---|---|
| `npm test` | Chạy unit test của luật chơi, content và bản lưu |
| `npm run validate:content` | Kiểm tra các file JSON trong `content/` |
| `npm run build` | Kiểm tra content, kiểm tra kiểu rồi build ra `dist/` |

## Thêm nội dung

Sự kiện, đồ vật, ending và mọi hằng số cân bằng nằm trong `content/*.json`, phần lớn thay đổi không cần đụng tới code. Sửa xong chạy `npm run validate:content` để bắt lỗi. Luật chơi, định dạng dữ liệu, số liệu cân bằng và cấu trúc thư mục ghi trong [SPEC.md](SPEC.md).

Viết bằng TypeScript, Canvas 2D và DOM, build bằng Vite, không dùng game engine.

## Nguồn âm thanh

- Hiệu ứng trong `public/sfx/`: CC0 từ OpenGameArt, tác giả StarNinjas, Kenney, CleytonKauffman và rubberduck.
- Nhạc nền: CC0 từ OpenGameArt, "[Countdown to Myocardial Infarction](https://opengameart.org/content/countdown-to-myocardial-infarction)" của Peter Gresser và "[Wintery Loop](https://opengameart.org/content/wintery-loop)" của Emma_MA.
- Font Patrick Hand, giấy phép SIL OFL.

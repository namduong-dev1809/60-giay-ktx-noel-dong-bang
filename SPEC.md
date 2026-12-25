# Noel Cúp Điện: SPEC (Vertical Slice)

Ba sinh viên Nam, Minh, Chân kẹt trong phòng trọ vì bão lạnh và cúp điện, còn 5 ngày là tới deadline đồ án. Người chơi có 60 giây gom đồ, sau đó sống bằng những gì gom được. Điểm riêng so với "60 Seconds!": **pin vừa để sưởi vừa để làm đồ án**.

**Stack:** TypeScript + Canvas 2D (Phase 1) + DOM (Phase 2), build bằng Vite. Không dùng Phaser: va chạm chỉ có hình chữ nhật, còn Phase 2 gần như toàn chữ và nút bấm.

**Nguồn sự thật:** số liệu nằm trong `content/*.json`, kiểu dữ liệu nằm trong `src/types.ts`. Số trong file này là bản chụp để đọc; nếu lệch thì tin JSON.

## 1. Game loop

```
Phase 1 (60s) --resources, items--> [Ngày: Event -> Kế hoạch -> Qua đêm] x5 --> Ending
```

### Phase 1: Scavenge
- Nhặt đồ, mang về cửa để cất. Tay chứa 4 slot mỗi lượt. Không đủ slot thì không nhặt được.
- Hết 60 giây: đồ đã cất được giữ, đồ còn trên tay mất. Nhân vật luôn vào được chỗ trú, không thua ở phase này.
- Người chơi điều khiển nhân vật đầu tiên trong `balance.characters` (Nam).
- Tổng đồ trong phòng là 27 slot, tức ít nhất 7 lượt. Mốc cân bằng là 4 lượt. Bot chạy trên bản đồ hiện tại gom đủ 16 slot cần cho ending tốt nhất ở giây 44-54, tuỳ độ trễ 0,1-0,8 giây mỗi lần nhặt. Người thật chưa đo.

| Item | Slot | Số lượng | Tác dụng |
|---|---|---|---|
| Mì gói | 1 | 6 | +1 food |
| Bình nước | 1 | 10 | +1 water |
| Sạc dự phòng | 1 | 6 | +1 power |
| Chăn bông | 2 | 1 | Warmth mất mỗi đêm giảm 7 |
| Laptop | 2 | 1 | Bắt buộc để làm đồ án |
| Áo mưa | 1 | 1 | Warmth mất khi đi expedition giảm 15 |

**Va chạm (bắt buộc):**
- Sprite 32x32, hitbox 16x10 đặt ở chân. Vật cản là AABB.
- Wall-sliding: di chuyển và xử lý va chạm trục X trước, rồi tới trục Y. Bị chặn một trục thì trục kia vẫn đi tiếp. Chuẩn hoá vector khi đi chéo.
- `dt` tối đa 1/30 giây. Tốc độ 130 px/s nên mỗi bước không quá 5 px; vật cản mỏng nhất là 16 px để không bị xuyên.
- Lối đi hẹp nhất là 28 px. Nhặt đồ theo bán kính 28 px tính từ chân, không cần chạm đúng sprite.

### Phase 2: Journal, mỗi ngày
1. **Event** (tối đa 1): event hẹn trước đã tới ngày được ưu tiên. Nếu không có, bốc ngẫu nhiên theo `weight` trong các event đủ điều kiện và chưa gặp. Không còn event nào thì là ngày yên tĩnh.
2. **Kế hoạch:** mỗi người ăn hay không, uống hay không, và một việc: nghỉ, làm đồ án hoặc expedition (tối đa 1 người đi mỗi ngày). Cả phòng chọn sưởi hay không.
3. **Qua đêm:** engine tính theo mục 2, ghi nhật ký, kiểm tra kết thúc.

UI phải chặn kế hoạch vượt quá kho.

## 2. Công thức mỗi ngày

Chỉ số mỗi người nằm trong 0..100. Bắt đầu: satiety 70, hydration 70, warmth 80. Tính đúng thứ tự sau, chỉ cho người chưa gục:

```
1. Trừ kho
   food  -= số người ăn
   water -= số người uống
   power -= (sưởi ? 1 : 0) + (có ít nhất 1 người làm đồ án ? 1 : 0)
2. Hồi (chặn trên ở 100)
   ăn:   satiety   += 40
   uống: hydration += 50
   sưởi: warmth    += 20 cho mỗi người
3. Làm đồ án (cần laptop), mỗi người làm:
   progress += floor(10 * (min(satiety, hydration, warmth) < 30 ? 0.5 : 1))
   warmth   -= 5
4. Expedition: warmth -= 25 (có áo mưa: 10), rồi bốc 1 kết quả theo weight
5. Hao hụt đêm
   satiety   -= 20
   hydration -= 30
   warmth    -= 15 (có chăn: 8)
6. Chặn mọi chỉ số về 0..100. Chỉ số nào bằng 0 thì người đó gục tới hết game.
```

Kho không bao giờ âm. Cả nhóm cùng làm vẫn chỉ tốn 1 power. Ở bước 2-4 chỉ số có thể tạm âm; chỉ xét gục ở bước 6. Effect của event được chặn về 0..100 và xét gục ngay sau khi áp dụng.

**Ngưỡng cân bằng** (duyệt hết mọi kế hoạch, không tính event và expedition):

| Mục tiêu | food | water | power | Slot cần mang |
|---|---|---|---|---|
| Cả ba sống qua ngày 5 | 3 | 6 | 0 | 9 |
| Thêm progress 100, không chăn | 3 | 6 | 5 | 16 (gồm laptop) |
| Thêm progress 100, có chăn | 3 | 6 | 4 | 17 (gồm laptop, chăn) |

Mỗi người đạt tối đa 50 progress. Người bị bỏ mặc (không ăn uống) góp khoảng 25 rồi gục cuối ngày 3. Bỏ mặc một người vẫn nộp được bài nhưng chỉ ra ending "Nộp bài thiếu người", đúng chủ ý.

## 3. Thắng / thua

Game kết thúc khi mọi người đều gục, hoặc sau bước Qua đêm của ngày 5. Xét ending theo `priority` từ cao xuống, lấy cái đầu tiên đạt:

| Ending | Kết quả | Điều kiện |
|---|---|---|
| Phòng tối | Thua | Không còn ai |
| Noel trọn vẹn | Thắng | Cả 3 còn trụ, progress = 100 |
| Nộp bài thiếu người | Một phần | Progress = 100, còn 1-2 người |
| Hẹn kỳ sau | Một phần | Còn người trụ, progress < 100 |

## 4. Quy tắc cho người viết content

- Chỉ sửa `content/*.json`, không sửa `src/`. Chỉ dùng `Condition` và `Effect` có trong `types.ts`.
- Id viết kebab-case không dấu, không trùng. Mọi id được tham chiếu (item, event, nhân vật) phải tồn tại.
- Flag nào được đọc thì phải có chỗ bật. Event `scheduled` phải có chỗ gọi `scheduleEvent`.
- Mỗi event có 2-4 choice, ít nhất một choice có `conditions` rỗng.
- Ending có `priority` thấp nhất, và chỉ ending đó, có `conditions` rỗng.
- `target: "actor"` chỉ dùng trong kết quả expedition.
- Biên độ một effect theo `balance.effectLimits`: resource tối đa ±2, stat ±20, progress ±20.
- Item mới dùng một emoji làm `sprite`. Tăng `spawnCount` thì phải đủ điểm trong `room.spawns`.

Sau mỗi lần sửa content, chạy `npm run validate:content`. Lệnh báo lỗi kèm vị trí và thoát mã 1 nếu có lỗi. `npm run build` và game lúc load cũng dùng chung bộ kiểm tra này (`src/validate.ts`).

## 5. Cấu trúc thư mục

```
noel-cup-dien/
  content/             items, events, endings, balance, room (JSON)
  scripts/
    validate-content.ts  CLI của npm run validate:content
  src/
    types.ts           hợp đồng dữ liệu
    rules.ts           luật Phase 2, hàm trả state mới
    scavengeSim.ts     luật Phase 1: va chạm, nhặt, cất
    validate.ts        kiểm tra content
    content.ts         load JSON
    scavenge.ts        Phase 1: bàn phím, Canvas
    journal.ts         Phase 2: sổ tay bằng DOM
    main.ts, dom.ts, style.css
  test/                chạy bằng node --test
```

`rules.ts`, `scavengeSim.ts` và `validate.ts` không đụng tới DOM, nhờ vậy test được bằng Node. Mọi hằng số cân bằng nằm trong `balance.json`.

Lệnh: `npm run dev`, `npm test`, `npm run validate:content`, `npm run build`. Thêm `?seed=1` vào URL để chơi lại đúng một ván.

## 6. Chưa làm trong slice

Trait riêng cho nhân vật, expedition nhiều ngày, save/load, âm thanh, đa ngôn ngữ, mobile.

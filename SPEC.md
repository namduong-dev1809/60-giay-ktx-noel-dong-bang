# Noel Cúp Điện: SPEC (Vertical Slice)

Ba sinh viên Nam, Minh, Chân kẹt trong phòng trọ vì bão lạnh và cúp điện, còn 5 ngày là tới deadline đồ án. Người chơi có 60 giây gom đồ, sau đó sống bằng những gì gom được. Điểm riêng so với "60 Seconds!": **pin vừa để sưởi vừa để làm đồ án**.

**Stack:** TypeScript + Canvas 2D (Phase 1) + DOM (Phase 2), build bằng Vite. Không dùng Phaser: va chạm chỉ có hình chữ nhật, còn Phase 2 gần như toàn chữ và nút bấm.

**Nguồn sự thật:** số liệu nằm trong `content/*.json`, kiểu dữ liệu nằm trong `src/types.ts`. Số trong file này là bản chụp để đọc; nếu lệch thì tin JSON.

## 1. Game loop

```
Phase 1 (điện chớp tắt 3s -> 60s) --resources, items--> [Ngày: Event -> Kế hoạch -> Qua đêm] x5 --> Ending
```

### Phase 1: Scavenge
- Nhặt đồ, mang về cửa để cất. Tay chứa 4 slot mỗi lượt. Không đủ slot thì không nhặt được.
- Mở màn: điện sáng hai lần trong `blackoutSeconds` rồi sập, sau đó đồng hồ mới chạy. Trong lúc này chưa di chuyển được.
- Bóng tối: chỉ thấy đồ trong nón đèn pin, quầng nhỏ quanh người và quầng ở thảm cất đồ (`lightAt` trong `scavengeSim.ts`). Ngoài vùng sáng chỉ còn viền mờ của nội thất. Nhặt đồ vẫn chỉ tính theo khoảng cách; bán kính nhặt nằm gọn trong quầng quanh người.
- Đèn pin rọi theo hướng chạy; di chuột thì theo con trỏ trong `mouseAimSeconds`.
- Trọng lượng: mỗi slot trên tay giảm `encumbrance` (7%) tốc độ, đầy tay còn 72%.
- Từ `rushSeconds` (20s) cuối đồng hồ đỏ và rung nhẹ. Từ `panicSeconds` (10s) cuối đồng hồ và viền đỏ đập theo nhịp, rung mạnh hơn. Cả hai chỉ là hình, không có tiếng đếm ngược.
- Hết 60 giây: đồ đã cất được giữ, đồ còn trên tay mất. Nhân vật luôn vào được chỗ trú, không thua ở phase này.
- Người chơi điều khiển nhân vật đầu tiên trong `balance.characters` (Nam).
- Tổng đồ thường trong phòng là 27 slot, tức ít nhất 7 lượt. Mỗi ván có thêm 3 món đồ lạ, mỗi món 1 slot. Mốc cân bằng là 4 lượt. Bot chỉ biết món đã rọi đèn tới (16 seed, tốc độ 145, `encumbrance` 0,07) luôn kịp 4 lượt, gom đủ 16 slot cần cho ending tốt nhất ở giây 48-55. Bot nhặt chậm 0,7 giây mỗi món chỉ đủ 16 slot ở 69% số ván. Người thật chưa đo.

| Item | Slot | Số lượng | Tác dụng |
|---|---|---|---|
| Mì gói | 1 | 6 | +1 food |
| Bình nước | 1 | 10 | +1 water |
| Sạc dự phòng | 1 | 6 | +1 power |
| Chăn bông | 2 | 1 | Warmth mất mỗi đêm giảm 7 |
| Laptop | 2 | 1 | Bắt buộc để làm đồ án |
| Áo mưa | 1 | 1 | Warmth mất khi đi expedition giảm 15 |

**Đồ lạ** (`"oddity": true` trong `items.json`): mỗi ván bốc ngẫu nhiên `scavenge.oddities` (3) món khác nhau trong 8 món, tức 56 bộ. Chúng nằm lẫn với đồ thường, dùng đúng 3 điểm spawn còn dư. Cùng seed thì vị trí đồ thường không đổi. Món nào cũng 1 slot, mỗi ván tối đa 1 cái.

| Đồ lạ | id | Tác dụng thường trực |
|---|---|---|
| Loa kẹo kéo | `loa-keo-keo` | Không |
| Bộ bài Uno | `bo-bai-uno` | Không |
| Nồi lẩu mini | `noi-lau-mini` | Không |
| Bùa qua môn | `bua-qua-mon` | Không |
| Mũ ông già Noel | `mu-noel` | Warmth mất khi đi expedition giảm 5 |
| Gấu bông | `gau-bong` | Warmth mất mỗi đêm giảm 2 |
| Cuộn băng keo | `cuon-bang-keo` | Không |
| Hộp cà phê gói | `ca-phe-goi` | Không |

Lấy đồ lạ là đánh đổi: bot lấy cả đồ lạ chỉ còn gom đủ 16 slot sống còn ở 9-72% số ván (32 seed), so với 78-100% khi bỏ qua.

**Va chạm (bắt buộc):**
- Sprite 32x32, hitbox 16x10 đặt ở chân. Vật cản là AABB.
- Wall-sliding: di chuyển và xử lý va chạm trục X trước, rồi tới trục Y. Bị chặn một trục thì trục kia vẫn đi tiếp. Chuẩn hoá vector khi đi chéo.
- `dt` tối đa 1/30 giây. Tốc độ 145 px/s nên mỗi bước không quá 5 px; vật cản mỏng nhất là 16 px để không bị xuyên.
- Lối đi hẹp nhất là 28 px. Nhặt đồ theo bán kính 28 px tính từ chân, không cần chạm đúng sprite.

### Phase 2: Journal, mỗi ngày
1. **Event** (tối đa 1): event hẹn trước đã tới ngày được ưu tiên. Kế đó là event thù dai (`grudge`) đủ điều kiện, mỗi ngày có `grudgeChance` (60%) xảy ra. Còn lại bốc ngẫu nhiên theo `weight` trong các event `random` đủ điều kiện và chưa gặp. Không còn event nào thì là ngày yên tĩnh.
2. **Kế hoạch:** mỗi người ăn hay không, uống hay không, và một việc: nghỉ, làm đồ án hoặc expedition (tối đa 1 người đi mỗi ngày). Cả phòng chọn sưởi hay không.
3. **Qua đêm:** engine tính theo mục 2, ghi nhật ký, kiểm tra kết thúc.

UI phải chặn kế hoạch vượt quá kho.

Giao diện: phòng chiếm toàn màn hình, sổ tay nằm ở biểu tượng góc dưới phải. Bấm vào hoặc nhấn Tab để mở; Esc, nút Đóng hoặc bấm ra ngoài để đóng. Khi sổ mở, Tab vẫn chuyển giữa các ô như bình thường để chơi được bằng bàn phím. Sổ có ba trang: Nhật ký, Sự kiện, Kế hoạch. Còn sự kiện chưa giải quyết thì chưa qua ngày được. Qua ngày xong sổ tự gập.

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
| Cả dãy trọ ăn lẩu | Thắng | Cả 3 còn trụ, progress = 100, flag `da-mo-tiec-lau`, còn giữ nồi lẩu |
| Đêm nhạc xóm trọ | Thắng | Cả 3 còn trụ, progress = 100, flag `dem-nhac-xom-tro`, còn giữ loa |
| Qua môn nhờ bùa | Thắng | Cả 3 còn trụ, progress = 100, flag `qua-mon-nho-bua`, còn giữ bùa |
| Đồ án bốn tác giả | Thắng | Cả 3 còn trụ, progress = 100, flag `meo-o-lai` |
| Chiến thần deadline | Thắng | Cả 3 còn trụ, progress = 100, flag `chay-kpi-qua-da` |
| Khách VIP xóm trọ | Thắng | Cả 3 còn trụ, progress = 100, flag `chu-tro-quy-men` |
| Huyền thoại xóm trọ | Thắng | Cả 3 còn trụ, progress = 100, flag `du-tiec-xom-tro` |
| Noel trọn vẹn | Thắng | Cả 3 còn trụ, progress = 100 |
| Nộp bài thiếu người | Một phần | Progress = 100, còn 1-2 người |
| Hiệp ước gói mì | Một phần | Còn người trụ, progress < 100, flag `hoi-nhin-doi-noi-day` |
| Hẹn kỳ sau | Một phần | Còn người trụ, progress < 100 |

Ending đã đạt được ghi vào Bộ sưu tập (nút ở màn đầu và màn kết), nhớ theo `id` trong localStorage của từng trình duyệt. Đổi `id` của ending là người chơi mất ô đã mở. Ending mới tự hiện thành ô "???".

## 4. Quy tắc cho người viết content

- Chỉ sửa `content/*.json`, không sửa `src/`. Chỉ dùng `Condition` và `Effect` có trong `types.ts`.
- Id viết kebab-case không dấu, không trùng. Mọi id được tham chiếu (item, event, nhân vật) phải tồn tại.
- Flag nào được đọc thì phải có chỗ bật. Event `scheduled` phải có chỗ gọi `scheduleEvent`. Event `grudge` phải có điều kiện `streak` ở tầng ngoài cùng của `conditions`.
- Mỗi event có 2-4 choice, ít nhất một choice có `conditions` rỗng. Mỗi choice có ít nhất một outcome không có `conditions`.
- Ending có `priority` thấp nhất, và chỉ ending đó, có `conditions` rỗng.
- `target: "actor"` chỉ dùng trong kết quả expedition.
- Biên độ một effect theo `balance.effectLimits`: resource tối đa ±2, stat ±20, progress ±20.
- Item mới dùng một emoji làm `sprite`; chưa có tranh riêng trong `src/icons.ts` thì game vẽ thành gói giấy in emoji đó. Chỗ đặt trong phòng Phase 2 nằm ở `PLACES` của `src/scene.ts`. Tăng `spawnCount` thì phải đủ điểm trong `room.spawns` (đã dùng hết 28 điểm, tính cả 3 món đồ lạ).

### Người đã gục: `alive`

`{ "alive": "chan" }` đúng khi Chân chưa gục. Câu chữ nhắc tên ai thì chỗ đó phải có `alive` của người ấy. Đặt ở đâu tuỳ tên nằm ở đâu:

- Tên nằm trong `title` hoặc `text` của event: đặt ở `conditions` của event.
- Tên nằm trong `text` của choice: đặt ở `conditions` của choice.
- Tên nằm trong `text` của outcome: đặt ở `conditions` của outcome.
- Choice hoặc outcome dự phòng (loại phải để trống điều kiện) mà có nhắc tên: viết lại câu cho khỏi nhắc tên, hoặc đặt `alive` ở cấp trên.
- Câu có "cả ba", "ba đứa": dùng `{ "var": "aliveCount", "op": ">=", "value": 3 }`.

Ưu tiên viết lại câu hơn là khoá cả event. Khoá quá nhiều thì khi có người gục, phòng chỉ còn toàn ngày yên tĩnh. `streak` đã bao gồm `alive` của người đó.

### Kết quả theo hoàn cảnh: `conditions` trong outcome

Khi người chơi bấm một choice, engine bỏ các outcome không đạt điều kiện rồi bốc theo `weight` trong phần còn lại. Điều kiện xét trước khi áp dụng effect của choice đó. Outcome có điều kiện không tự thắng: muốn nó hay ra thì cho `weight` lớn hơn tổng các outcome thường, ví dụ 6 so với 3 là 67%.

```json
{ "weight": 6, "text": "Con mèo mướp phóng thẳng vào mặt kẻ trộm.",
  "conditions": [{ "flag": "meo-o-lai" }],
  "effects": [{ "type": "resource", "resource": "power", "delta": 1 }] }
```

- Mỗi outcome chỉ nên có một điều kiện hoàn cảnh, không tính `alive`.
- Phần lớn nên dùng điều kiện hay gặp: `hasItem`, `res.*`, `min.*`, `day`, `streak`. Flag do event khác bật thì rất hiếm gặp vì một ván chỉ có khoảng 5 event; để dành cho vài màn bất ngờ.

### Thù dai: `streak` và trigger `grudge`

`{ "streak": "hungry", "who": "minh", "days": 2 }` đúng khi Minh chưa gục và tính tới hôm qua đã chịu ít nhất 2 ngày liền. `days` từ 1 tới 4.

| `streak` | Cộng một ngày khi | Về 0 khi |
|---|---|---|
| `hungry` | Nhịn ăn trong khi có người khác ăn | Được ăn, hoặc hôm đó không ai ăn |
| `work` | Làm đồ án | Làm việc khác |

`streak` dùng được ở mọi chỗ nhận điều kiện. Event dùng `"trigger": { "type": "grudge", "weight": 1 }` thì được chen trước event random; `weight` chỉ so giữa các event thù dai với nhau.

- Event thù dai trừ đồ thì nên trả lại thứ khác tương xứng. Khoảng một nửa nên vô hại hoặc có lợi, vì người bị nhịn đã chịu thiệt chỉ số rồi.
- Mẫu để chép: `tieng-nhai-trong-dem` (hungry), `bon-muoi-trang-chu-j` (work), `ke-trom-mo-cua` (alive và outcome theo flag).

### Đồ lạ: viết chỗ dùng

Ai nhặt đồ lạ là đã bỏ lại một gói mì, bình nước hoặc cục sạc, nên món đó phải trả lại được ít nhất chừng ấy. Mỗi món cần ít nhất 2 chỗ dùng; thiếu thì `validate:content` cảnh báo. Một chỗ dùng là một điều kiện `{ "hasItem": "<id>" }` ở event, choice, outcome, expedition hoặc ending. Điều kiện nằm trong `not` không tính.

- **Mỗi món có một event riêng**, đặt `hasItem` ở `conditions` của event và `weight` khoảng 10. Với mức này, 57% số ván có món đó gặp được event. Mẫu: `tiec-lau-chui`.
- **Thêm lựa chọn hoặc kết quả vào event sẵn có.** Cách này chỉ gặp ở khoảng 9% số ván có món đó, nên là phần thêm chứ không thay được event riêng. Mẫu: `gio-lua-cua-so` / `dan-bang-keo`. Mỗi event tối đa 4 choice.
- Effect `removeItem` làm món đó biến khỏi phòng, hợp với chuyện cho mượn, làm hỏng, đem đổi.
- Loa kẹo kéo của phòng mình (`loa-keo-keo`) khác với event `loa-keo-hang-xom` (loa của phòng cuối dãy).

### Kiểm tra

Sau mỗi lần sửa content, chạy `npm run validate:content`. Lệnh báo lỗi kèm vị trí và thoát mã 1 nếu có lỗi. Câu nhắc tên nhân vật mà thiếu `alive` thì chỉ cảnh báo, không chặn build; các câu "cả ba", "ba đứa" phải tự rà. `npm run build` và game lúc load cũng dùng chung bộ kiểm tra này (`src/validate.ts`).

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
    scavenge.ts        Phase 1: bàn phím, ánh sáng, HUD (Canvas)
    scene.ts           Phase 2: phòng trú ẩn toàn màn hình (Canvas)
    journal.ts         Phase 2: sổ tay bung ra, ba trang (DOM, <dialog>)
    sketch.ts          bộ cọ mực dùng chung
    furniture.ts       tranh nội thất, tra theo phần đầu của label trong room.json
    icons.ts           tranh item, tra theo id
    audio.ts           hiệu ứng và nhạc nền (Web Audio)
    collection.ts      bộ sưu tập ending, nhớ trong localStorage
    main.ts, dom.ts, style.css
  test/                chạy bằng node --test
  public/assets/       ảnh tuỳ chọn
```

`rules.ts`, `scavengeSim.ts` và `validate.ts` không đụng tới DOM, nhờ vậy test được bằng Node. Mọi hằng số cân bằng nằm trong `balance.json`.

Lệnh: `npm run dev`, `npm test`, `npm run validate:content`, `npm run build`. Thêm `?seed=1` vào URL để chơi lại đúng một ván.

## 6. Hình và tiếng

- Phong cách: nét mực đậm nhạt không đều. Phase 1 lúc có điện màu ấm, lúc mất điện gần như đen; bóng đổ cứng về phía dưới bên phải. Phase 2 tông xám bẩn, ánh nến giữa phòng, bốn góc chìm vào tối. Vẽ hình mới bằng `Pen` trong `sketch.ts`.
- Phần cao của đồ nội thất chỉ là hình vẽ. Va chạm vẫn dùng đúng rect trong `room.json`.
- Biểu cảm nhân vật suy từ chỉ số: dưới `work.tiredBelow` là kiệt sức (kèm bong bóng nhu cầu), dưới nửa `statMax` là mệt. Không có chỉ số mood riêng.
- Ba chỗ ngồi trong `scene.ts` (`SEATS`) dùng lần lượt theo thứ tự nhân vật: gù lưng ôm laptop, cuộn trong chăn, tựa tường. Có chăn bông thì người thứ hai quấn chăn vá dày thay cho tấm ga mỏng.
- Mì, nước, pin xếp đống dưới sàn đúng theo kho, vẽ tối đa 8-10 món mỗi loại. Phòng không có nhãn cố định: rê chuột vào người, đồ vật hoặc đống đồ mới hiện tên và số lượng, còn lại xem trong sổ.
- Ảnh nền phòng trú ẩn: đặt file `public/assets/shelter-bg.png`, tỉ lệ 16:9 (ví dụ 1920x1080), màn khác tỉ lệ sẽ bị cắt mép. Đống đồ, nhân vật, nến và lớp ánh sáng vẫn vẽ đè lên. Không có file thì dùng nền vẽ tay.
- Hệ điều hành bật giảm chuyển động thì game bỏ rung, nháy và hiệu ứng chuyển trang.
- Sổ tay không bao giờ có thanh cuộn: khung giấy cao cố định, nội dung dài hơn thì thu nhỏ cho vừa (`shrink` trong `journal.ts`). Riêng danh sách nhật ký vẫn lăn chuột được để xem ngày cũ.
- Cài đặt (`settings.ts`): nút góc màn hình hoặc Esc. Mở ra là đồng hồ Phase 1 và nhạc dừng và phòng bị che kín để không ngắm đồ lúc tạm dừng. Có âm lượng hiệu ứng, âm lượng nhạc nền và tắt hết tiếng, nhớ trong localStorage. Khi sổ đang mở, Esc đóng sổ trước.
- Âm thanh (`audio.ts`), file nằm trong `public/sfx/`:
  - Hiệu ứng: `page-flip,pickup,drop,power-out`. Thiếu file thì dùng tiếng tổng hợp. Tiếng "tay đầy" (`sfx.full`) chỉ có bản tổng hợp, chủ ý. Mức to nhỏ từng file nằm ở `LEVEL`.
  - Nhạc nền: `bgm-scavenge.mp3` từ lúc điện sập tới hết giờ, `bgm-shelter.mp3` lặp suốt Phase 2. Thiếu file thì im. Muốn thay nhạc chỉ cần chép đè file cùng tên. Sau đó chỉnh `LEVEL` cho vừa tai. Hai file hiện tại là nhạc tạm có bản quyền (nhạc game "60 Seconds!"): thay trước khi đăng công khai repo hoặc bản build. Mở Cài đặt thì nhạc dừng, đóng lại thì phát tiếp đúng chỗ.
  - Nguồn hiệu ứng (đều CC0, OpenGameArt): StarNinjas, Kenney, CleytonKauffman. Trang duyệt: `/sfx-review/index.html` khi chạy dev (thêm `?cu` cho các âm đợt trước), không vào bản build.

## 7. Chưa làm trong slice

Trait riêng cho nhân vật, expedition nhiều ngày, save/load, nhạc nền, đa ngôn ngữ, mobile.

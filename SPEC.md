# 60 Giây KTX: Noel Đóng Băng. SPEC (Vertical Slice)

Đêm 24/12, siêu bão băng kỳ dị đóng băng cả thành phố vô thời hạn. Loa KTX hú còi báo còn 60 giây trước khi cắt cầu dao tổng và đóng sập cửa chống băng ở khu sinh hoạt chung. Ba sinh viên Nam, Minh, Chân phải vơ đồ chạy về phòng KTX, còn đồ án thì có sóng lại là phải nộp ngay. Người chơi có 60 giây gom đồ, sau đó sống bằng những gì gom được. Điểm riêng so với "60 Seconds!": **pin vừa để sưởi vừa để làm đồ án**.

**Stack:** TypeScript + Canvas 2D (Phase 1) + DOM (Phase 2), build bằng Vite. Không dùng Phaser: va chạm chỉ có hình chữ nhật, còn Phase 2 gần như toàn chữ và nút bấm.

**Nguồn sự thật:** số liệu nằm trong `content/*.json`, kiểu dữ liệu nằm trong `src/types.ts`. Số trong file này là bản chụp để đọc; nếu lệch thì tin JSON.

## 1. Game loop

```
Phase 1 (điện chớp tắt 3s -> 60s) --resources, items--> [Ngày: Event -> Kế hoạch -> Qua đêm] lặp tới khi nộp bài hoặc cả ba gục --> Ending
```

### Phase 1: Scavenge
- Nhặt đồ, mang về cửa để cất. Tay chứa 4 slot mỗi lượt. Không đủ slot thì không nhặt được.
- Mở màn: điện sáng hai lần trong `blackoutSeconds` rồi sập, sau đó đồng hồ mới chạy. Trong lúc này chưa di chuyển được.
- Bóng tối: chỉ thấy đồ trong nón đèn pin, quầng nhỏ quanh người và quầng ở thảm cất đồ (`lightAt` trong `scavengeSim.ts`). Ngoài vùng sáng chỉ còn viền mờ của nội thất. Vách ngăn chắn cả đèn lẫn tầm với (`sees`), đồ nội thất thì không. Nhặt đồ tính theo khoảng cách; bán kính nhặt nằm gọn trong quầng quanh người.
- Đèn pin rọi theo hướng chạy; di chuột thì theo con trỏ trong `mouseAimSeconds`.
- Bản đồ chia bốn khu bằng vách: khu cửa và để xe, khu ngủ, gác lửng (chỉ có một lối cầu thang), bếp. Cùng một màn hình. Trong `room.json`, vật cản có `label` bắt đầu bằng "Vách" là vách; `floors` là các mảng sàn chỉ để vẽ.
- Món từ 2 slot trở lên có nhãn tròn ghi số slot ngay trên món, vẽ trên lớp tối.
- Trọng lượng: mỗi slot trên tay giảm `encumbrance` (12%) tốc độ, đầy tay còn 52%.
- Từ `rushSeconds` (20s) cuối đồng hồ đỏ và rung nhẹ. Từ `panicSeconds` (10s) cuối đồng hồ và viền đỏ đập theo nhịp, rung mạnh hơn. Cả hai chỉ là hình, không có tiếng đếm ngược.
- Hết 60 giây: đồ đã cất được giữ, đồ còn trên tay mất. Nhân vật luôn về được phòng, không thua ở phase này.
- Người chơi điều khiển nhân vật đầu tiên trong `balance.characters` (Nam).
- Tổng đồ thường trong phòng là 27 slot, tức ít nhất 7 lượt. Mỗi ván có thêm 3 món đồ lạ, mỗi món 1-3 slot. Mốc cân bằng là 4 lượt. Bot chỉ biết món đã rọi đèn tới, nhặt chậm 0,7 giây mỗi món, bỏ qua đồ lạ (120 seed mỗi dòng, riêng dòng cuối 80). Người thật chơi thử 2 ván ở tốc độ 160: 5 lượt, 19-20 slot, sát với bot vơ cả đồ lạ (19,3). Ở mức đang dùng, bot đó cất 14,1 slot.

| Bản đồ | `moveSpeed` / `encumbrance` | Slot cất được (trung bình) | Cất từ 16 slot | Tìm được laptop |
|---|---|---|---|---|
| Cũ, một phòng trống | 145 / 0,07 | 16,4 | 93% | 88% |
| Chia phòng | 145 / 0,07 | 16,4 | 93% | 70% |
| Chia phòng | 160 / 0,07 | 17,4 | 99% | 74% |
| Chia phòng, laptop không lên gác | 160 / 0,07 | 17,5 | 99% | 85% |
| **Như trên, siết nhịp (đang dùng)** | **120 / 0,12** | **13,1** | **0%** | **79%** |

| Item | Slot | Số lượng | Tác dụng |
|---|---|---|---|
| Mì gói | 1 | 6 | +1 food |
| Bình nước | 1 | 10 | +1 water |
| Sạc dự phòng | 1 | 6 | +1 power |
| Chăn bông | 2 | 1 | Warmth mất mỗi đêm giảm 3 |
| Laptop | 2 | 1 | Bắt buộc để làm đồ án |
| Áo mưa | 1 | 1 | Mang theo khi ra ngoài: đỡ mất 10 warmth, 15% bị hỏng |

**Đồ lạ** (`"oddity": true` trong `items.json`): mỗi ván bốc ngẫu nhiên `scavenge.oddities` (3) món khác nhau trong 8 món, tức 56 bộ. Chúng nằm lẫn với đồ thường, dùng đúng 3 điểm spawn còn dư. Cùng seed thì vị trí đồ thường không đổi. Mỗi ván mỗi món tối đa 1 cái.

| Đồ lạ | id | Slot | Tác dụng thường trực |
|---|---|---|---|
| Loa kẹo kéo | `loa-keo-keo` | 3 | Không |
| Bộ bài Uno | `bo-bai-uno` | 1 | Không |
| Nồi lẩu mini | `noi-lau-mini` | 2 | Không |
| Bùa qua môn | `bua-qua-mon` | 1 | Không |
| Mũ ông già Noel | `mu-noel` | 1 | Mang theo được, xem bảng dưới |
| Gấu bông | `gau-bong` | 2 | Warmth mất mỗi đêm giảm 1 |
| Cuộn băng keo | `cuon-bang-keo` | 1 | Không |
| Hộp cà phê gói | `ca-phe-goi` | 1 | Không |

Lấy đồ lạ là đánh đổi, đo ở tốc độ 160: bot lấy cả đồ lạ chỉ còn gom đủ 16 slot sống còn (laptop, chăn, 4 mì, 6 nước, 2 pin) ở 13% số ván, so với 28% khi bỏ qua (120 seed).

**Va chạm (bắt buộc):**
- Sprite 32x32, hitbox 16x10 đặt ở chân. Vật cản là AABB.
- Wall-sliding: di chuyển và xử lý va chạm trục X trước, rồi tới trục Y. Bị chặn một trục thì trục kia vẫn đi tiếp. Chuẩn hoá vector khi đi chéo.
- `dt` tối đa 1/30 giây. Tốc độ 120 px/s nên mỗi bước không quá 4 px; vật cản mỏng nhất là 16 px để không bị xuyên.
- Lối đi hẹp nhất là 28 px. Nhặt đồ theo bán kính 28 px tính từ chân, không cần chạm đúng sprite.

### Phase 2: Journal, mỗi ngày
1. **Event** (tối đa 1): event hẹn trước đã tới ngày được ưu tiên. Nếu không có, `quietChance` (35%) là ngày yên bình. Còn lại, event thù dai (`grudge`) đủ điều kiện có `grudgeChance` (60%) xảy ra, rồi mới tới event `random` bốc theo `weight`. Event đã gặp thì sau `eventCooldown` (25) ngày mới gặp lại; event hẹn trước không bị giới hạn này. Ngày yên bình ghi một câu ngắn lấy từ `quiet.json`.
2. **Kế hoạch:** mỗi người ăn hay không, uống hay không, và một việc: nghỉ, làm đồ án hoặc expedition (tối đa `maxAway` = 1 người vắng phòng cùng lúc). Cả phòng chọn sưởi hay không.
3. **Qua đêm:** engine tính theo mục 2, ghi nhật ký, kiểm tra kết thúc.

UI phải chặn kế hoạch vượt quá kho.

Giao diện: phòng chiếm toàn màn hình, sổ tay nằm ở biểu tượng góc dưới phải. Bấm vào hoặc nhấn Tab để mở; Esc, nút Đóng hoặc bấm ra ngoài để đóng. Khi sổ mở, Tab vẫn chuyển giữa các ô như bình thường để chơi được bằng bàn phím. Sổ có ba trang: Nhật ký, Sự kiện, Kế hoạch. Còn sự kiện chưa giải quyết thì chưa qua ngày được. Qua ngày xong sổ tự gập.

Qua ngày nhanh: mẩu giấy góc trên trái hiện chuyện đêm qua, kế hoạch điền sẵn (`suggestPlan`) và nút "Qua ngày", nên ngày yên bình chỉ cần một lần bấm (hoặc Enter). Kế hoạch điền sẵn cho ăn, uống, sưởi khi chỉ số sắp xuống dưới `work.tiredBelow` và giữ việc làm đồ án của hôm trước; không tự cho ai ra ngoài. Kế hoạch làm có người gục thì không có nút này, phải mở sổ. Giữ phím Enter không lướt qua nhiều ngày.

## 2. Công thức mỗi ngày

Chỉ số mỗi người nằm trong 0..100. Bắt đầu: satiety 70, hydration 70, warmth 80. Tính đúng thứ tự sau, chỉ cho người chưa gục:

```
1. Trừ kho
   food  -= số người ăn
   water -= số người uống
   power -= (sưởi ? 1 : 0) + (có ít nhất 1 người làm đồ án ? 1 : 0)
2. Hồi (chặn trên ở 100)
   ăn:   satiety   += 40
   uống: hydration += 45
   sưởi: warmth    += 30 cho mỗi người
3. Làm đồ án (cần laptop), mỗi người làm:
   progress += floor(10 * (min(satiety, hydration, warmth) < 30 ? 0.5 : 1))
   warmth   -= 2
4. Người lên đường: warmth -= 15 (mang áo mưa: 5), chuyến dài ngẫu nhiên 2-4 ngày
5. Hao hụt đêm, người ở phòng
   satiety   -= 8
   hydration -= 12
   warmth    -= 9 + min(9, floor(ngày / 15)) (có chăn: bớt 3)
6. Người đi vắng: mỗi chỉ số -= nửa mức hao cơ bản. Hết chuyến thì về (xem dưới)
7. Chặn mọi chỉ số về 0..100. Chỉ số nào bằng 0 thì người đó gục tới hết game.
```

Kho không bao giờ âm. Cả nhóm cùng làm vẫn chỉ tốn 1 power. Ở bước 3-5 chỉ số có thể tạm âm; chỉ xét gục ở bước 7. Effect của event được chặn về 0..100 và xét gục ngay sau khi áp dụng.

**Expedition.** Người đi vắng không ăn uống, không làm đồ án, không dính event. Tính cả đêm lên đường, chuyến 2 ngày chỉ vắng mặt một ngày. Chuyện trên đường và lúc về không kéo chỉ số xuống dưới `roadFloor` (10), nên không ai gục giữa đường. Lúc về bốc một outcome theo `weight`, rồi cộng thêm `số ngày đi x loot.perDay` (1,05) món chia theo `loot.weights`, trừ outcome có `"noLoot": true`. Nhãn trong Nhật ký ghi tổng số món mang về, gồm cả phần của outcome.

**Khó dần.** Từ ngày 15 (`loot.fadeFrom`), đồ kiếm thêm giảm 1% mỗi ngày, thấp nhất còn 40%. Mỗi 15 ngày, mỗi đêm mất thêm 1 warmth, tối đa 9. Bỏ phần này thì bot khéo gần như bất tử (95% ván qua ngày 100).

**Phòng trống.** Mọi người ở phòng đều gục mà còn một người ngoài đường thì các ngày tự trôi tới khi người đó về.

**Ngưỡng cân bằng** (bot chạy trên `rules.ts`, chọn event ngẫu nhiên, có sẵn laptop và 14 slot đồ, 200 ván mỗi dòng, vừa làm đồ án vừa cố trụ, không nộp; bot không phải người thật). "Mang đồ" là có thêm 3 slot: áo mưa, mũ, băng keo. `perDay` 1,05, `work.progress` 10; cột trong ngoặc là khi `work.progress` còn 5.

| Cách chơi | Ngày kết thúc (p25 / trung vị / p75) | Tới ngày 50 | Đồ án chạm 100% | Ngày xong đồ án (trung vị các ván xong) |
|---|---|---|---|---|
| Mới chơi, tay không | 21 / 28 / 35 | 4% | 14% (0%) | 19 (không có) |
| Mới chơi, mang đồ | 27 / 35 / 45 | 19% | 47% (8%) | 18 (36) |
| Khá, tay không | 43 / 58 / 78 | 64% | 53% (13%) | 22 (35) |
| Khá, mang đồ | 54 / 67 / 86 | 80% | 79% (48%) | 18 (31) |

## 3. Thắng / thua

Không có giới hạn ngày. Game kết thúc khi mọi người đều gục, hoặc khi người chơi bấm nộp bài (không còn event chờ, progress từ `submitFrom` = 50 trở lên). Người đang đi vắng lúc nộp vẫn được tính là còn trụ. Xét ending theo `priority` từ cao xuống, lấy cái đầu tiên đạt:

| Ending | Kết quả | Điều kiện |
|---|---|---|
| Phòng tối | Thua | Không còn ai |
| Cả dãy KTX ăn lẩu | Thắng | Cả 3 còn trụ, progress = 100, flag `da-mo-tiec-lau`, còn giữ nồi lẩu |
| Đêm nhạc khu KTX | Thắng | Cả 3 còn trụ, progress = 100, flag `dem-nhac-xom-tro`, còn giữ loa |
| Qua môn nhờ bùa | Thắng | Cả 3 còn trụ, progress = 100, flag `qua-mon-nho-bua`, còn giữ bùa |
| Đồ án bốn tác giả | Thắng | Cả 3 còn trụ, progress = 100, flag `meo-o-lai`, còn từ 6 mì |
| Chiến thần deadline | Thắng | Cả 3 còn trụ, progress = 100, flag `chay-kpi-qua-da`, nộp trước hết ngày 18 |
| Khách VIP khu KTX | Thắng | Cả 3 còn trụ, progress = 100, flag `chu-tro-quy-men` và `da-giup-hang-xom` |
| Huyền thoại khu KTX | Thắng | Cả 3 còn trụ, progress = 100, flag `du-tiec-xom-tro`, nộp từ ngày 30 |
| Noel trọn vẹn | Thắng | Cả 3 còn trụ, progress = 100 |
| Nộp bài thiếu người | Một phần | Progress = 100, còn 1-2 người |
| Hiệp ước gói mì | Một phần | Nộp dở (progress 50-99), flag `hoi-nhin-doi-noi-day` |
| Hẹn kỳ sau | Một phần | Nộp dở (progress 50-99) |

Ending đã đạt được ghi vào Bộ sưu tập (nút ở màn đầu và màn kết), nhớ theo `id` trong localStorage của từng trình duyệt. Đổi `id` của ending là người chơi mất ô đã mở. Ending mới tự hiện thành ô "???".

**Tự lưu.** Một ô duy nhất trong localStorage (`save.ts`), ghi lúc vào Phase 2, mỗi khi sang ngày và ngay sau khi chọn event. Phase 1 không lưu. Có bản lưu thì màn đầu hiện "Chơi tiếp (Ngày N)"; bấm "Chơi mới" hai lần hoặc hết ván thì bản lưu bị xoá. Bản lưu nhắc tới event, item hay nhân vật không còn trong content thì bị bỏ qua, nên gỡ hoặc đổi `id` của chúng là mất ván đang dở của người chơi.

## 4. Quy tắc cho người viết content

- Chỉ sửa `content/*.json`, không sửa `src/`. Chỉ dùng `Condition` và `Effect` có trong `types.ts`.
- Id viết kebab-case không dấu, không trùng. Mọi id được tham chiếu (item, event, nhân vật) phải tồn tại.
- Flag nào được đọc thì phải có chỗ bật. Event `scheduled` phải có chỗ gọi `scheduleEvent`. Event `grudge` phải có điều kiện `streak` ở tầng ngoài cùng của `conditions`.
- Mỗi event có 2-4 choice, ít nhất một choice có `conditions` rỗng. Mỗi choice có ít nhất một outcome không có `conditions`.
- Ending có `priority` thấp nhất, và chỉ ending đó, có `conditions` rỗng.
- `target: "actor"` chỉ dùng trong kết quả expedition.
- Biên độ một effect theo `balance.effectLimits`: resource tối đa ±2, stat ±20, progress ±10.
- Item mới dùng một emoji làm `sprite`; chưa có tranh riêng trong `src/icons.ts` thì game vẽ thành gói giấy in emoji đó. Chỗ đặt trong phòng Phase 2 nằm ở `PLACES` của `src/scene.ts`. Tăng `spawnCount` thì phải đủ điểm trong `room.spawns` (đã dùng hết 28 điểm, tính cả 3 món đồ lạ).

- Ván trung bình 15-30 ngày, có ván qua ngày 100: event `random` có thể lặp lại sau 25 ngày, nên lời dẫn phải đọc được cả ở lần thứ hai. Tránh "lần đầu", "còn mấy ngày", mốc ngày cố định. Chuyện chỉ xảy ra một lần thì khoá bằng flag, như `meo-hoang-xin-vao`.
- Không dùng điều kiện `day <=` nhỏ cho event: event đó gần như không bao giờ gặp.
- Outcome expedition kể một chuyện trong chuyến đi nhiều ngày; số món cộng thêm đã có engine ghi.

### Ngày yên bình: `quiet.json`

Mỗi câu là `{ "text": "...", "conditions": [...] }`, một tới hai câu ngắn, không có effect. `conditions` bỏ trống được; phải có ít nhất một câu không điều kiện. Câu nhắc tên cần `alive` như ở dưới.

### Mở đầu ngày 1: `opening.json`

`story` là cốt truyện, luôn hiện. `remarks` là các nhóm câu nhận xét đồ vừa gom: mỗi nhóm góp câu đầu tiên đạt điều kiện, câu cuối nhóm không có `conditions`. Sổ tự mở ở trang Nhật ký khi vào ngày 1.

### Đường kiếm lại laptop

Quên laptop ở Phase 1 thì có event `phong-ben-du-laptop` (chỉ ra khi thiếu laptop, `weight` 15 bot gặp trong 7 ngày đầu ở khoảng một nửa số ván): đổi 2 mì, đổi 1 pin, hoặc trả công bằng 12 ấm và 12 nước mỗi người. Chuyến expedition cũng có thể nhặt được laptop. Lựa chọn trả công không có điều kiện, nên phòng hết đồ vẫn mượn được.

### Mang đồ khi ra ngoài: `trip`

Tool có `trip` trong `items.json` thì chọn mang theo được, mỗi người tối đa một món. Món đó rời phòng tới khi người về, nên event cần nó sẽ không dùng được trong lúc ấy; để ở phòng thì không có tác dụng gì cho người đi.

| Món | Đỡ lạnh | Thêm đồ | Về tay không còn | Hỏng | Rơi mất |
|---|---|---|---|---|---|
| Áo mưa | 10 | | | 15% | |
| Mũ ông già Noel | 3 | +1 | | | 12% |
| Bùa qua môn | | +0,5 | x0,2 | | 10% |
| Cuộn băng keo | | +1 | x0,4 | 30% | |
| Bộ bài Uno | | +1 | | | 20% |
| Hộp cà phê gói | 6 | +0,5 | | 35% | |

Outcome expedition có `"gear": "ao-mua"` thì chỉ bốc được khi người đi mang món đó. `sendOut` cũng nhận `gear`.

### Đẩy người ra ngoài: `sendOut`

`{ "type": "sendOut", "who": "minh", "days": 1 }` cho Minh rời phòng ngay, `days` là 1 hoặc 2. Hao hụt, ấm mất lúc đi và số đồ mang về theo ngày giống expedition, nhưng lúc về không bốc outcome expedition, vì lời dẫn của event đã kể lý do.

- Bắt buộc có `aliveCount >= 2` và `alive` của người đó ở event, choice hoặc outcome. Engine cũng không bao giờ đẩy người cuối cùng ở phòng.
- Mỗi outcome tối đa một `sendOut`. Event có thể làm hai người vắng cùng lúc, vượt `maxAway`; `maxAway` chỉ chặn kế hoạch của người chơi.
- Mẫu: `bao-ve-reo-ten-chan`, `minh-chuon-xuong-cang-tin`, `moi-phong-mot-nguoi`.

### Người ở phòng: `alive`

`{ "alive": "chan" }` đúng khi Chân đang ở phòng: chưa gục và không đi expedition. `aliveCount`, `min.*` và target `all` cũng chỉ tính người đang ở phòng. Câu chữ nhắc tên ai thì chỗ đó phải có `alive` của người ấy. Đặt ở đâu tuỳ tên nằm ở đâu:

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
- Phần lớn nên dùng điều kiện hay gặp: `hasItem`, `res.*`, `min.*`, `day`, `streak`. Flag do event khác bật thì rất hiếm gặp hơn các điều kiện trên; để dành cho vài màn bất ngờ.

### Thù dai: `streak` và trigger `grudge`

`{ "streak": "hungry", "who": "minh", "days": 2 }` đúng khi Minh đang ở phòng và tính tới hôm qua đã chịu ít nhất 2 ngày. Bình thường 3-5 ngày mới cần ăn một lần, nên đặt `hungry` từ 2, `work` từ 3.

| `streak` | Cộng một ngày khi | Về 0 khi |
|---|---|---|
| `hungry` | Nhịn ăn trong khi có người khác ăn | Được ăn. Hôm không ai ăn thì giữ nguyên |
| `work` | Làm đồ án | Làm việc khác |

`streak` dùng được ở mọi chỗ nhận điều kiện. Event dùng `"trigger": { "type": "grudge", "weight": 1 }` thì được chen trước event random; `weight` chỉ so giữa các event thù dai với nhau.

- Event thù dai trừ đồ thì nên trả lại thứ khác tương xứng. Khoảng một nửa nên vô hại hoặc có lợi, vì người bị nhịn đã chịu thiệt chỉ số rồi.
- Mẫu để chép: `tieng-nhai-trong-dem` (hungry), `bon-muoi-trang-chu-j` (work), `ke-trom-mo-cua` (alive và outcome theo flag).

### Đồ lạ: viết chỗ dùng

Ai nhặt đồ lạ là đã bỏ lại một gói mì, bình nước hoặc cục sạc, nên món đó phải trả lại được ít nhất chừng ấy. Mỗi món cần ít nhất 2 chỗ dùng; thiếu thì `validate:content` cảnh báo. Một chỗ dùng là một điều kiện `{ "hasItem": "<id>" }` ở event, choice, outcome, expedition hoặc ending. Điều kiện nằm trong `not` không tính.

- **Mỗi món có một event riêng**, đặt `hasItem` ở `conditions` của event và `weight` khoảng 10. Với mức này, bot mang món đó gặp được event của nó ở khoảng 73-92% số ván. Mẫu: `tiec-lau-chui`.
- **Thêm lựa chọn hoặc kết quả vào event sẵn có.** Cách này khó gặp hơn hẳn, nên là phần thêm chứ không thay được event riêng. Mẫu: `gio-lua-cua-so` / `dan-bang-keo`. Mỗi event tối đa 4 choice.
- Effect `removeItem` làm món đó biến khỏi phòng, hợp với chuyện cho mượn, đem đổi. Món hỏng hoặc dùng hết thì thêm `"broken": true`: xác nó còn nằm lại trong phòng (`wrecks`, tranh ở `WRECK` trong `icons.ts`; chưa có tranh riêng thì vẽ hình cũ gạch rách).
- Loa kẹo kéo của phòng mình (`loa-keo-keo`) khác với event `loa-keo-hang-xom` (loa của phòng cuối dãy).

### Kiểm tra

Sau mỗi lần sửa content, chạy `npm run validate:content`. Lệnh báo lỗi kèm vị trí và thoát mã 1 nếu có lỗi. Câu nhắc tên nhân vật mà thiếu `alive` thì chỉ cảnh báo, không chặn build; các câu "cả ba", "ba đứa" phải tự rà. `npm run build` và game lúc load cũng dùng chung bộ kiểm tra này (`src/validate.ts`).

## 5. Cấu trúc thư mục

```
60-giay-ktx-noel-dong-bang/
  content/             items, events, endings, balance, room, quiet (JSON)
  scripts/
    validate-content.ts  CLI của npm run validate:content
  src/
    types.ts           hợp đồng dữ liệu
    rules.ts           luật Phase 2, hàm trả state mới
    scavengeSim.ts     luật Phase 1: va chạm, nhặt, cất
    validate.ts        kiểm tra content
    content.ts         load JSON
    scavenge.ts        Phase 1: bàn phím, ánh sáng, HUD (Canvas)
    scene.ts           Phase 2: phòng KTX toàn màn hình (Canvas)
    labels.ts          Nhãn giá lựa chọn và biến động +/- (không DOM)
    journal.ts         Phase 2: sổ tay bung ra, ba trang (DOM, <dialog>)
    sketch.ts          bộ cọ mực dùng chung
    furniture.ts       tranh nội thất, tra theo phần đầu của label trong room.json
    icons.ts           tranh item, tra theo id
    audio.ts           hiệu ứng và nhạc nền (Web Audio)
    collection.ts      bộ sưu tập ending, nhớ trong localStorage
    save.ts            bản lưu ván đang chơi, nhớ trong localStorage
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
- Ảnh nền phòng KTX: đặt file `public/assets/shelter-bg.png`, tỉ lệ 16:9 (ví dụ 1920x1080), màn khác tỉ lệ sẽ bị cắt mép. Đống đồ, nhân vật, nến và lớp ánh sáng vẫn vẽ đè lên. Không có file thì dùng nền vẽ tay.
- Hệ điều hành bật giảm chuyển động thì game bỏ rung, nháy và hiệu ứng chuyển trang.
- Cỡ chữ trong sổ cố định. Tiêu đề, kho và hàng nút đứng yên; trang dài hơn khổ giấy thì chỉ phần thân (`.body`) cuộn.
- Trang nhật ký ngày N chỉ chứa mục có `day` = N: kết quả event và chuyện đêm của ngày N-1, cộng câu yên bình của ngày N. Xem lại bằng nút "← Ngày trước". Màn kết vẫn liệt kê cả ván.
- Nhãn +/- (`changes`) tính từ kho và chỉ số thật trước và sau, nên chỉ số chạm trần thì nhãn nhỏ hơn số trong content. Nhãn giá của lựa chọn suy ra từ content (`labels.ts`), không viết tay. Trong nhãn, tên được thay bằng icon (`whatIcon`), tên đầy đủ vẫn có khi rê chuột và cho trình đọc màn hình. Riêng "Cần <món>" ghi cả tên vì món đó có thể chưa từng có trong phòng. Bốn icon No, Đủ nước, Ấm, Đồ án cũng nằm cạnh thanh chỉ số.
- Cài đặt (`settings.ts`): nút góc màn hình hoặc Esc. Mở ra là đồng hồ Phase 1 và nhạc dừng và phòng bị che kín để không ngắm đồ lúc tạm dừng. Có âm lượng hiệu ứng, âm lượng nhạc nền và tắt hết tiếng, nhớ trong localStorage. Khi sổ đang mở, Esc đóng sổ trước.
- Âm thanh (`audio.ts`), file nằm trong `public/sfx/`:
  - Hiệu ứng: `page-flip,pickup,drop,power-out`. Thiếu file thì dùng tiếng tổng hợp. Tiếng "tay đầy" (`sfx.full`) chỉ có bản tổng hợp, chủ ý. Mức to nhỏ từng file nằm ở `LEVEL`.
  - Nhạc nền: `bgm-scavenge.mp3` từ lúc điện sập tới hết giờ, `bgm-shelter.mp3` lặp suốt Phase 2. Thiếu file thì im. Muốn thay nhạc chỉ cần chép đè file cùng tên. Sau đó chỉnh `LEVEL` cho vừa tai. Hai file hiện tại đều CC0 từ OpenGameArt, đã hạ sẵn còn khoảng -20 và -24 LUFS nên không cần `LEVEL`: "Countdown to Myocardial Infarction" (Peter Gresser) và "Wintery Loop" (Emma_MA). Mở Cài đặt thì nhạc dừng, đóng lại thì phát tiếp đúng chỗ.
  - Nguồn hiệu ứng (đều CC0, OpenGameArt): StarNinjas, Kenney, CleytonKauffman. Trang duyệt: `/sfx-review/index.html` khi chạy dev (thêm `?cu` cho các âm đợt trước), không vào bản build.

## 7. Chưa làm trong slice

Trait riêng cho nhân vật, nhiều ô lưu, đa ngôn ngữ, mobile.

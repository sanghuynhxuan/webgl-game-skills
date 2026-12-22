![Thị trấn đèn lồng lúc chạng vạng do một demo vẽ ra, kèm tên webgl-game-skills](assets/hero.jpg)

# webgl-game-skills

[English](README.md) · **Tiếng Việt**

Tám skill dạy trợ lý lập trình AI làm game trên trình duyệt chỉ bằng code: không mô hình có sẵn, không hình ảnh, không file âm thanh, không framework, không bước build. Dùng được trong Claude Code và mọi trợ lý khác đọc được định dạng mở *Agent Skills* (một thư mục có file `SKILL.md`).

## Cài đặt

Trong Claude Code:

```
/plugin marketplace add sanghuynhxuan/webgl-game-skills
/plugin install webgl-game-skills@webgl-game-skills
/reload-plugins
```

Chỉ cần một skill, hoặc dùng trợ lý khác: chép một thư mục trong `skills/` vào `~/.claude/skills/`, vào `.claude/skills/` của dự án, hoặc vào thư mục skill của trợ lý đó.

Sau đó cứ hỏi điều bạn cần, trợ lý sẽ tự mở đúng skill:

> *Cảnh WebGL của tôi phẳng và xám quá, thiếu gì?* · *Làm vụ nổ cho game thủ thành, nhìn rõ cả trên nền cỏ.* · *Cần tiếng nhặt xu cao dần theo combo.* · *Mọi màn trong game giải đố của tôi có giải được không?* · *Cú nhảy cứ lơ lửng.* · *Thêm tiếng Việt, tiếng Nhật và tiếng Đức.* · *Sửa xong game còn chạy đúng không?*

## Mỗi skill có gì

Tất cả được viết ra trong lúc làm game thật, và trình bày theo cách bọn mình từng mong tìm thấy:

- **ý chính trong mười dòng**, để hiểu mình đang làm gì trước khi chép
- **những con số dùng được**, và chuyện gì xảy ra khi vượt khỏi chúng
- **các bẫy**: triệu chứng → nguyên nhân → cách sửa, cái nào cũng gặp thật
- **script chạy được ngay**: ngắn, có chú thích, không cần thư viện, có trang demo
- **bằng chứng**: `node check.mjs` chạy tất cả

Nội dung skill viết bằng tiếng Anh để trợ lý nào cũng dùng được. Bạn cứ hỏi bằng tiếng Việt.

## Tám skill

| | Skill | Bạn được gì |
|---|---|---|
| 1 | [webgl2-game-engine](#1--webgl2-game-engine) | bộ dựng hình 150 dòng trông hiện đại, và cách phát triển nó lên |
| 2 | [layered-vfx](#2--layered-vfx) | vụ nổ, nhát chém, cổng dịch chuyển, tia sét ghép từ các lớp theo thời gian |
| 3 | [procedural-audio](#3--procedural-audio) | 54 tiếng động, 8 nhạc cụ, nhạc nền chạy theo nhịp trận đấu |
| 4 | [level-generation-and-solvers](#4--level-generation-and-solvers) | màn chơi chắc chắn qua được, độ khó công bằng, đối thủ biết mắc lỗi |
| 5 | [typeface-by-code](#5--typeface-by-code) | kiểu chữ tiêu đề của riêng bạn, 10 KB, đủ dấu tiếng Việt |
| 6 | [game-feel](#6--game-feel) | cú đánh có lực, cú nhảy biết tha thứ, nút bấm biết trả lời |
| 7 | [game-i18n](#7--game-i18n) | nhiều ngôn ngữ, dạng số nhiều, kiểm tra chữ bị tràn |
| 8 | [headless-game-testing](#8--headless-game-testing) | bot chơi hàng giờ game trong vài giây, không cần card đồ họa |

### 1 · webgl2-game-engine

Ánh sáng HDR tuyến tính; bầu trời là một hàm duy nhất cho nền, ánh sáng môi trường, phản chiếu và sương; bóng đổ không rung; cạnh vát thay cho ảnh bề mặt; vẽ hàng loạt; quầng sáng; ánh xạ tông màu. Kèm phần khung quanh game: bước thời gian cố định, một kiểu điều khiển chung cho phím, chạm và tay cầm, lưu game, mất ngữ cảnh đồ họa, điện thoại.

![Cùng một khung hình qua bốn bước từ trái sang phải: chỉ có màu; thêm mặt trời và bóng đổ; bầu trời làm ánh sáng, phản chiếu và sương; quầng sáng từ các điểm sáng](skills/webgl2-game-engine/assets/stages.jpg)

→ [Đọc skill](skills/webgl2-game-engine/SKILL.md)

### 2 · layered-vfx

Một hiệu ứng là bản phối ngắn cho năm bè: báo trước, lõi, rìa, mảnh vụn, dư âm. Hình tự rách ra thay vì mờ dần, mọi thứ chỉ phụ thuộc vào tuổi của nó, và một kiểu hòa màu dùng chung cho cả lửa lẫn khói.

![Một vụ nổ được tháo rời: báo trước, lõi, rìa, mảnh vụn và dư âm, từng lớp riêng rồi gộp lại](skills/layered-vfx/assets/anatomy.jpg)
![Dải khung hình của sáu hiệu ứng ở năm thời điểm](skills/layered-vfx/assets/strips.jpg)

→ [Đọc skill](skills/layered-vfx/SKILL.md)

### 3 · procedural-audio

Âm thanh là những dãy số, nên có thể tính một lần, lưu lại và kiểm tra được. Tiếng động gồm khởi âm, thân và đuôi; bài nhạc gồm hòa âm, mô-típ và các lớp mở ra hay khép lại theo độ căng của trận đấu.

![Dạng sóng và phổ của tám tiếng động: đồng xu, nhảy, nổ, kính vỡ, kiếm, chiêng, laser, ếch](skills/procedural-audio/assets/effects.jpg)
![Một bài nhạc do code soạn, hiện thành bản nhạc với các đoạn, hợp âm, giai điệu, bass và trống](skills/procedural-audio/assets/song.png)

→ [Đọc skill](skills/procedural-audio/SKILL.md)

### 4 · level-generation-and-solvers

Quyết định thứ tự sự kiện trước rồi mới dựng không gian quanh nó, sau đó để một bộ kiểm tra độc lập đi hết màn đã dựng. Câu đố được xếp hạng theo điều khó nhất mà người chơi phải nhìn ra. Đối thủ máy có giới hạn như người, và sức cờ của nó được đo.

![Một hầm ngục nhìn hai kiểu: thứ tự sự kiện và bản đồ có đường đi](skills/level-generation-and-solvers/assets/dungeon.png)
![Hai bài sudoku ở bước khó nhất, mọi bước được đếm trên thang kỹ thuật](skills/level-generation-and-solvers/assets/sudoku.png)
![Năm mức sức mạnh vẽ thành bậc thang điểm Elo](skills/level-generation-and-solvers/assets/strength.png)

→ [Đọc skill](skills/level-generation-and-solvers/SKILL.md)

### 5 · typeface-by-code

Một chữ cái là vài nét, một nét là một dãy trạm có điểm, hướng và độ dày. Từ đó ra được mọi độ đậm từ 400 đến 900, dấu tiếng Việt chồng tầng với khoảng cách được tính, giãn chữ được đo, và bộ kiểm tra tìm lỗi bằng con số.

![Chữ Rồng vẽ thành đường viền với các trạm, đường gióng và khoảng cách đã đo](skills/typeface-by-code/assets/anatomy.png)
![Bảng chữ cái bốn độ đậm, một dòng tiếng Việt và ba biến thể](skills/typeface-by-code/assets/specimen.png)

→ [Đọc skill](skills/typeface-by-code/SKILL.md)

### 6 · game-feel

Trước hết game phải làm đúng điều người chơi muốn, sau đó thế giới phải cho thấy điều đó đã xảy ra. Bộ nhớ đệm phím, thời gian châm chước, khựng hình, giật máy quay, co giãn, quay chậm, và một chiếc thang giữ cho chuyện nhỏ vẫn nhỏ.

![Hai cú búa theo từng khung hình, một bên chỉ có luật, một bên có cảm giác](skills/game-feel/assets/frames.jpg)
![Dòng thời gian của một cú đánh: búa, thời gian, chớp sáng, thùng và máy quay](skills/game-feel/assets/timeline.png)

→ [Đọc skill](skills/game-feel/SKILL.md)

### 7 · game-i18n

Câu tiếng Anh chính là khóa. Một script tìm mọi câu chữ, in ra danh sách đánh số cho người dịch, và từ chối bản dịch làm hỏng chỗ điền số. Một ngôn ngữ giả làm lộ những chỗ chữ bị cắt trước khi dịch bất cứ câu nào.

![Cùng một bảng tạm dừng bằng bảy ngôn ngữ và bằng ngôn ngữ giả](skills/game-i18n/assets/languages.jpg)
![Một nút vừa khít trong tiếng Anh nhưng bị cắt trong ngôn ngữ giả và tiếng Đức](skills/game-i18n/assets/pseudo.jpg)

→ [Đọc skill](skills/game-i18n/SKILL.md)

### 8 · headless-game-testing

Tách thời gian khỏi hình ảnh: luật chơi tiến từng bước chỉ tốn vài micro giây, còn hình chỉ vẽ khi có người xem. Một bot có sai số như người chơi trọn hàng trăm lượt và cho biết game khó tới đâu.

![Những tấm ảnh một lần kiểm thử tự chụp, kèm các dòng nó in ra](skills/headless-game-testing/assets/smoke.jpg)
![Tỉ lệ lượt chơi còn sống theo thời gian của ba tay chơi ở hai chế độ](skills/headless-game-testing/assets/balance.png)

→ [Đọc skill](skills/headless-game-testing/SKILL.md)

## Game làm theo cách này

![Hai game đã hoàn thành: Geo Swarm, bắn súng đấu trường bằng nét sáng trên tấm lưới cong, và Sky Stack, tòa tháp mọc từ góc phố lên tới mặt trăng](assets/games.jpg)

Hai game dựng bằng những phương pháp này. Mọi hình khối, chữ, tiếng động và nốt nhạc trong đó đều được tính ngay trên trình duyệt.

## Xem chạy thử

```sh
git clone https://github.com/sanghuynhxuan/webgl-game-skills && cd webgl-game-skills
python3 -m http.server 8000
```

| Demo | Địa chỉ |
|---|---|
| thị trấn đèn lồng | `http://localhost:8000/skills/webgl2-game-engine/scripts/demo.html` |
| sáu hiệu ứng trong đấu trường | `http://localhost:8000/skills/layered-vfx/scripts/demo.html` |
| mọi tiếng động, nhạc cụ, nhạc không dứt | `http://localhost:8000/skills/procedural-audio/scripts/demo.html` |
| cùng một cú đánh, hai cảm giác | `http://localhost:8000/skills/game-feel/scripts/demo.html` |
| bảng tạm dừng bảy ngôn ngữ | `http://localhost:8000/skills/game-i18n/scripts/example/index.html` |
| game nhỏ mà bộ kiểm thử chơi | `http://localhost:8000/skills/headless-game-testing/scripts/example/index.html` |

`node check.mjs` kiểm tra chữ và liên kết rồi chạy bằng chứng của mọi skill: soát màn chơi đã sinh, đo âm thanh, mở các trang, cho bot chơi, dựng và kiểm tra một kiểu chữ. Phần nào máy bạn không chạy được sẽ báo là bỏ qua.

## Những gì chưa kiểm tra được

- Hình ảnh và tốc độ được đánh giá trên bộ dựng hình phần mềm. Số lệnh vẽ, số tam giác, thời gian mỗi bước là đo thật; tốc độ khung hình trên điện thoại thật thì chưa.
- Âm thanh được đánh giá bằng phép đo và phổ, chưa phải bằng tai của người làm nhạc.
- Các con số về độ khó đến từ bot, chưa phải từ người chơi.

Nếu có gì sai trên máy bạn, hãy mở issue kèm triệu chứng, thiết bị và trình duyệt. Bẫy nào được xác nhận sẽ có một dòng trong bảng.

## Giấy phép

[MIT](LICENSE). Toàn bộ code, chữ, âm thanh và hình ảnh trong repo này được làm riêng cho nó. Các hình đều là kết quả thật của script.

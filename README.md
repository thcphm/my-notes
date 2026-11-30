# MY NOTES - Ghi chú cá nhân

Ứng dụng quản lý ghi chú cho sinh viên: ghi chú học tập theo môn và ghi chú ngoài học tập. Có bản cho máy tính (Windows, chạy trong trình duyệt) và bản cho điện thoại Android (APK). Hai bản đồng bộ với nhau qua cùng mạng Wi-Fi, không cần Internet.

Bài Assignment môn CNTT 4.0 (ITI102), FPT Polytechnic.

## Chức năng

- Ghi chú có tiêu đề, môn hoặc nhóm, tag, độ ưu tiên, tiến độ, hạn nộp, danh sách việc cần làm.
- Môn học và nhóm do người dùng tự thêm, sửa, xóa.
- Lịch và kế hoạch tuần, Phòng học (Pomodoro, nhạc nền), Thống kê.
- Chức năng AI dùng Gemini: gợi ý tiêu đề, tóm tắt, gắn tag, trích việc cần làm, tìm kiếm bằng câu hỏi, trợ lý chat theo ngữ cảnh, ghi chú bằng giọng nói, bản tin hôm nay.
- Chế độ sáng và tối.

## Bản máy tính

Cần Node.js 22 trở lên.

1. Chép `.env.example` thành `.env`, điền khóa Gemini của bạn vào `GEMINI_API_KEY`.
2. Bấm đúp `Tao-Icon-Desktop.vbs` để tạo biểu tượng MY NOTES ngoài Desktop. Từ đó bấm biểu tượng là mở app (lần đầu tự chạy `npm install`).

Hoặc chạy bằng lệnh:

```bash
npm install
npm start
```

rồi mở `http://localhost:3000`.

Ghi chú lưu trong thư mục `du-lieu/` trên máy (không đưa lên GitHub).

## Bản điện thoại (Android)

- Tải file APK ở mục **Releases** của repo, chép vào điện thoại và cài (cho phép cài ứng dụng không rõ nguồn khi Android hỏi).
- Ghi chú lưu ngay trong điện thoại, dùng được khi không có mạng.
- Chức năng AI trên điện thoại cần khóa Gemini riêng: vào **Đồng bộ và AI**, nhập khóa. Khóa chỉ lưu trong điện thoại.

Tự dựng APK: cài Android Studio, rồi bấm đúp `Dong-goi-APK.bat`. File `MY-NOTES.apk` được tạo ở thư mục gốc.

## Đồng bộ máy tính và điện thoại

1. Mở MY NOTES trên máy tính bằng biểu tượng Desktop (đồng bộ chỉ bật khi mở theo cách này).
2. Trên máy tính vào **Đồng bộ điện thoại** để xem địa chỉ và mã ghép đôi.
3. Trên điện thoại vào **Đồng bộ và AI**, nhập địa chỉ và mã, bấm **Đồng bộ ngay**.

Ghi chú sửa sau cùng được giữ; ghi chú xóa ở một bên sẽ bị xóa ở bên kia. Lần đầu, Windows có thể hỏi cho phép Node.js dùng mạng: chọn mạng riêng (Private).

## Cấu trúc mã

- `server.ts`: máy chủ Express cho bản máy tính (lưu ghi chú, API AI, API đồng bộ).
- `src/core/`: phần dùng chung cho máy tính và điện thoại (lời nhắc AI, gộp dữ liệu đồng bộ).
- `src/platform/`: phần riêng của điện thoại (lưu trong máy, gọi Gemini, nhận giọng nói).
- `src/components/`: giao diện React.
- `android/`: dự án Android (Capacitor).

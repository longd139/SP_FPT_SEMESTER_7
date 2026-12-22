# Kiểm tra RLS production

Project: `SP_FPT_SEMESTER_7` (`kktbggtksdulwgemmccp`).

## Cập nhật sau khắc phục

Migration `20261222150434_harden_owner_links_and_workflow_writes` đã được
áp dụng trực tiếp trên production theo yêu cầu người dùng:

- Thay 19 khóa ngoại giữa bảng ứng dụng bằng khóa ghép `(user_id, id)` để
  chặn liên kết khác chủ sở hữu, kể cả khi backend dùng service role.
- Giữ tên constraint/quan hệ PostgREST, hành vi CASCADE và SET NULL. SET NULL
  chỉ xóa cột liên kết, không xóa user_id.
- Thu hồi toàn bộ quyền của anon và quyền ghi của authenticated đối với
  `mcp_audit_logs`, `mcp_proposals`, `deadline_plan_drafts`. Người đăng nhập
  chỉ còn SELECT dữ liệu của mình qua RLS.
- Backend/MCP local đã chuyển ghi ba bảng này sang module workflowStore,
  cố định chủ sở hữu khi INSERT, tự thêm lọc UID khi UPDATE. Các route liên
  quan trả 503 khi thiếu khóa server; lỗi ghi không còn bị bỏ qua.
- Security Advisor ngay sau migration trả `lints: []`. Quét cuối sau kiểm thử
  không có cảnh báo RLS nhưng có một cảnh báo Auth: Leaked Password Protection
  Disabled. Chưa thay đổi cấu hình Auth ngoài phạm vi hai điểm cần sửa.

Hai tài khoản thử đã được tạo qua Auth Admin API và đăng nhập qua Auth API.
Thông tin đăng nhập nằm trong `.env.rls-test.local` (Git ignore), không có
trong báo cáo này. Kết quả kiểm thử cuối cùng xem các file JSON cùng thư mục.

Kết quả hoàn tất:

- 320/320 kiểm tra RLS qua Auth/Data API/Storage thành công, với dữ liệu thật
  của hai tài khoản thử trên đủ 18 bảng. Bao gồm kiểm tra liên kết khác chủ
  sở hữu theo cả hai chiều và tính tương thích của truy vấn join.
- 26/26 kiểm tra backend/MCP thành công: lưu/áp dụng bản nháp, idempotency,
  duyệt/từ chối, chặn truy cập chéo, audit log và cả ba công cụ tạo đề xuất.
  Backend chạy localhost nhưng dùng Supabase production.
- Build TypeScript và 10/10 unit test thành công.
- Một phép thử bị ngắt bởi lỗi mạng đã chạy tiếp và đạt; JSON lưu lại lần
  gián đoạn trong priorInterruptedChecks, không tính đó là kiểm tra thành công.
- Xác nhận cuối: đúng hai tài khoản thử, không còn policy ghi cho người dùng
  ở ba bảng workflow, không còn file Storage thử nghiệm.
- Tài khoản và dữ liệu giả được giữ lại để người dùng kiểm tra thủ công.

Cảnh báo Auth còn lại:
https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection

Các nhận xét bên dưới là ảnh chụp cấu hình **trước khi khắc phục**. DB khi đó
chưa có tài khoản/dữ liệu. Sau khắc phục đã bổ sung dữ liệu giả cho hai tài
khoản để kiểm tra thật. Backend mới cần được deploy lên Render để dùng các
luồng ghi server; kiểm thử localhost không thay thế việc xác minh bản Render.

## Đánh giá ban đầu: phạm vi và kết luận

Kiểm tra trực tiếp bằng plugin Supabase: metadata PostgreSQL, policy, quyền,
function, trigger, bucket và Security Advisor. Chỉ đọc; không thay đổi schema,
policy, tài khoản hay dữ liệu production.

Cấu hình phân quyền theo chủ sở hữu có nền tảng phù hợp. Chưa thể xác nhận
an toàn đầy đủ: khi kiểm tra, `auth.users` và toàn bộ 18 bảng ứng dụng đều
có 0 dòng. Chưa kiểm thử CRUD qua API bằng hai tài khoản thực.

## Kết quả đã xác nhận

- 18/18 bảng `public` bật RLS; các cột chủ sở hữu không cho NULL.
- Policy chỉ áp dụng cho `authenticated`, so sánh `auth.uid()` với
  `user_id` (hoặc `profiles.id`). Không thấy policy mở toàn bộ dòng.
- Các policy UPDATE/ALL có cả USING và WITH CHECK theo chủ sở hữu.
- Không có view/materialized view trong `public` tại thời điểm kiểm tra.
- Hai function trong `public` đều SECURITY INVOKER. RPC
  `start_schedule_event` kiểm tra đăng nhập và lọc theo user_id.
- Bucket `study-docs` là private. Policy giới hạn theo bucket và thư mục
  đầu tiên bằng UID người dùng; UPDATE kiểm tra cả đường dẫn trước/sau.
- Security Advisor trả `lints: []`.
- Quyền bảng của anon khá rộng, nhưng không có policy cho anon nên RLS
  hiện chặn truy cập dòng. Có thể thu hẹp grants để giảm quyền dư thừa.

## Điểm cần gia cố

### 1. Liên kết giữa bảng chưa bảo đảm cùng chủ sở hữu — trung bình

Các khóa ngoại như `notes.course_id -> courses.id`,
`deadline_tasks.deadline_id -> deadlines.id` chỉ kiểm tra ID tồn tại.
Policy bản ghi con chỉ kiểm tra user_id của chính bản ghi đó; chưa có
constraint hoặc trigger kiểm tra chủ sở hữu của bản ghi cha.

Về cấu hình, một người dùng có thể gắn bản ghi của mình vào ID bản ghi cha
của người khác nếu biết ID. Điều này chưa đồng nghĩa đọc được bản ghi cha,
nhưng làm sai quan hệ dữ liệu và có thể ảnh hưởng xử lý nghiệp vụ/cascade.
Chưa thử ghi để xác minh trên production.

Khuyến nghị: ràng buộc quan hệ bằng khóa ngoại ghép với user_id, hoặc kiểm
tra quyền sở hữu bản ghi cha ở DB. Giữ đúng hành vi ON DELETE hiện có khi sửa.

### 2. Nhật ký và trạng thái nghiệp vụ có thể do client tự ghi — trung bình

`mcp_audit_logs` cho phép người dùng INSERT dòng của mình, với các trường
actor/action/changes/created_at. Các log này không thể được coi là bằng
chứng đáng tin cậy do server tạo. Không thấy quyền UPDATE/DELETE qua policy.

`mcp_proposals` và `deadline_plan_drafts` cho phép ghi/sửa dữ liệu của chính
người dùng, gồm trạng thái. Vì vậy các trạng thái đó tự thân không chứng
minh luồng duyệt/apply trên backend đã chạy.

Khuyến nghị: nếu cần bảo đảm nguồn gốc, chuyển ghi log và chuyển trạng thái
quan trọng sang backend/RPC được giới hạn quyền, đồng thời điều chỉnh các
caller hiện dùng user-scoped client. Không chỉ xóa policy vì sẽ làm hỏng caller.

### 3. Upload chưa có giới hạn ở bucket — thấp/vận hành

`study-docs` chưa cấu hình file_size_limit hoặc allowed_mime_types.
Cần đặt theo loại tài liệu ứng dụng hỗ trợ và bổ sung quota nếu cần.

## Kiểm chứng còn thiếu

Các truy vấn SELECT trong transaction READ ONLY dưới vai trò anon và
authenticated (UID giả do DB chưa có tài khoản) đều trả 0 dòng. Kết quả này
không chứng minh cách ly đa tài khoản khi DB rỗng.

Tiếp theo cần hai tài khoản thử và dữ liệu giả: kiểm tra mỗi tài khoản đọc/
ghi được dữ liệu của mình, bị chặn khi truy cập chéo, không chuyển được
chủ sở hữu, không liên kết sai chủ sở hữu và không truy cập file của nhau.
Chưa kiểm tra toàn bộ cấu hình Auth, API exposed schemas, bundle Vercel,
Edge Functions hoặc bảo mật ứng dụng ngoài phạm vi RLS trên.

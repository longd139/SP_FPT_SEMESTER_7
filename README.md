# FPT Kỳ 7 – Kế hoạch học tập (Local)

Ứng dụng web cá nhân giúp sinh viên FPT Kỳ 7 xác định mỗi buổi cần hoàn thành đầu ra nào, lưu kết quả đã làm, theo dõi 5 môn (`EXE101`, `MMA301`, `PMG201c`, `SDN302`, `SWD392`), tính điểm theo syllabus và kết nối MCP local cho ChatGPT.

## Kiến trúc local

- **Frontend:** React + TypeScript + Vite (`http://localhost:5173`)
- **Backend + MCP:** Node.js + Express + TypeScript (`http://localhost:4000`, `GET /healthz`, `POST /mcp`)
- **Database, Auth & Private Storage:** Supabase Local chạy trên container runtime **Kiri** (`http://127.0.0.1:54321`, Studio `http://127.0.0.1:54323`, Mailpit `http://127.0.0.1:54324`)

## Lệnh chạy lại trên Windows với Kiri

### 1. Kiểm tra Kiri & khởi động Supabase local

```powershell
docker --context kiri info
$env:DOCKER_HOST = (docker context inspect kiri --format '{{.Endpoints.docker.Host}}')
Remove-Item Env:DOCKER_CONTEXT -ErrorAction SilentlyContinue
npx supabase start
npx supabase status
docker --context kiri ps
```

### 2. Cấu hình biến môi trường

Sao chép `.env.example` thành `.env` ở thư mục gốc và điền `ANON_KEY`, `SERVICE_ROLE_KEY` lấy từ `npx supabase status`.

### 3. Chạy Backend + MCP

```powershell
cd backend
npm install
npm run dev
```

### 4. Chạy Frontend

```powershell
cd frontend
npm install
npm run dev
```

### 5. Kiểm thử

```powershell
# Unit tests công thức tính điểm (backend)
cd backend
npm test

# Kiểm thử MCP server qua client local (cần backend đang chạy)
npm run mcp:test
```

## Tài khoản local mẫu (Seed)

Seed trong `supabase/seed.sql` chạy idempotent (không ghi đè chỉnh sửa của người dùng):

- **Tài khoản 1:** `student-one@example.test` / `LocalDemoOnly-2027!`
- **Tài khoản 2 (kiểm thử RLS tách biệt):** `student-two@example.test` / `LocalDemoOnly-2027!`

> Lưu ý: Dữ liệu lịch mẫu từ thiết kế Stitch được đánh dấu là `Dữ liệu mẫu minh họa` (`is_sample = true`). Kho đề trong mục **Luyện đề** khởi tạo trống để bạn tự bổ sung đề các kỳ trước.

## Triển khai từ nhánh main

1. Supabase Cloud — liên kết một project dành riêng cho ứng dụng, xem trước migration bằng `npx supabase db push --dry-run`, rồi áp dụng bằng `npx supabase db push`. Seed mẫu chỉ dành cho local. Tạo người dùng qua Supabase Auth sau khi áp dụng migration để khởi tạo năm môn và bảng điểm.
2. Render — tạo Blueprint từ `render.yaml` trên nhánh `main`. Điền `SUPABASE_URL`, `SUPABASE_ANON_KEY` (khóa publishable/anon) và `CORS_ORIGIN` là origin HTTPS của frontend. Dùng `/healthz` để kiểm tra dịch vụ.
3. Vercel — import cùng repo, chọn Root Directory là `frontend`, Production Branch là `main`. Đặt `VITE_API_URL` là URL HTTPS của Render và cấu hình `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` bằng URL và khóa publishable/anon của Supabase.
4. Trong Supabase Auth, cấu hình Site URL là URL frontend và cho phép URL chuyển hướng đặt lại mật khẩu của ứng dụng. Kiểm tra đăng nhập, tải lại một đường dẫn sâu, lưu ghi chú và lưu tệp riêng tư trên bản triển khai.

MCP local được tắt trong cấu hình Render. Kết nối từ ChatGPT web cần cấu hình xác thực riêng.

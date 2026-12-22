# Hướng dẫn Deploy (Vercel + Render + Supabase hiện tại)

Tài liệu này mô tả cấu hình triển khai cho **FPT Kỳ 7 – Kế hoạch học tập** với:
- **Frontend:** Vercel (`frontend/`, React + Vite SPA)
- **Backend:** Render (`backend/`, Node.js + Express + TypeScript)
- **Database, Auth & Storage:** Giữ nguyên project Supabase hiện tại và toàn bộ dữ liệu.

---

## Kiến trúc & Luồng kết nối

```text
Trình duyệt người dùng
  ├── (1) Tải SPA từ Vercel (https://<app>.vercel.app)
  ├── (2) Đăng nhập / đọc-ghi dữ liệu trực tiếp qua Supabase JS SDK
  │       (dùng VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY, bảo vệ bởi RLS)
  └── (3) Gọi API nghiệp vụ (/api/deadlines, /api/grades/calculate, ...)
          lên Render Backend (VITE_API_URL, gửi kèm Bearer JWT của Supabase)
            └── Render Backend dùng @supabase/supabase-js (không kết nối SQL trực tiếp)
                giao tiếp với Supabase hiện tại
```

> **Lưu ý về `VITE_API_URL`:** Chỉ điền **origin gốc** của backend (ví dụ `https://fpt-ky7-backend.onrender.com`), **không** thêm `/api` ở cuối vì các hàm gọi API trong frontend đã gắn sẵn tiền tố `/api/...`.

> **Lưu ý về Render Free & dữ liệu bền vững:**
> - Backend không lưu tệp, task hay ghi chú xuống ổ đĩa cục bộ của Render; dữ liệu nằm trên Supabase.
> - Backend không chạy cron job hay tiến trình nền. Trên gói Render Free, service sẽ tự ngủ sau khoảng thời gian không có request và mất vài chục giây để khởi động lại ở request đầu tiên.

---

## A. Deploy Backend lên Render

Repository đã có sẵn [`render.yaml`](render.yaml) (chỉ khai báo Web Service `fpt-ky7-backend`, không tạo thêm database/storage).

1. Trên Render Dashboard, chọn **New → Blueprint** (hoặc **New → Web Service**) và kết nối repository.
2. Nếu cấu hình thủ công trên Render, điền đúng các giá trị:
   - **Root Directory:** `backend`
   - **Runtime:** `Node` (Node `>= 20`)
   - **Build Command:** `npm ci --include=dev && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/healthz`
3. Điền đầy đủ biến môi trường cho Backend theo bảng bên dưới (có thể tạm để `CORS_ORIGIN=http://localhost:5173` rồi cập nhật ngay sau Bước B).
4. Kiểm tra `GET https://<render-service>.onrender.com/healthz` trả về `{"ok":true,"status":"healthy"}`.

> **Cài dependency khi build:** Giữ `--include=dev` để cài TypeScript và các gói `@types/*` trước khi biên dịch, kể cả khi `NODE_ENV=production`. Thiếu các gói kiểu của Express có thể gây lỗi `TS7006` ở `res` và `TS2339` ở `req.params` / `req.body`. Với service tạo thủ công, cập nhật Build Command trong Render Dashboard theo lệnh trên.

---

## B. Deploy Frontend lên Vercel

Repository đã có [`frontend/vercel.json`](frontend/vercel.json) cấu hình rewrite `/(.*) -> /index.html` để tải lại hoặc mở trực tiếp các route SPA (như `/mon-hoc/SDN302/lo-trinh`, `/ke-hoach-tuan`, `/ghi-chu/...`) không bị 404.

1. Trên Vercel Dashboard, chọn **Add New… → Project** và chọn repository.
2. Cấu hình Build & Output Settings:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Thêm 3 biến môi trường `VITE_*` (xem bảng bên dưới), trong đó `VITE_API_URL` trỏ tới URL Render ở Bước A (không có `/` hoặc `/api` ở cuối).
4. Bấm **Deploy** và ghi nhận URL production (ví dụ `https://fpt-ky7.vercel.app`).

---

## C. Cập nhật URL Frontend trong CORS Backend

1. Mở service `fpt-ky7-backend` trên Render → **Environment**.
2. Cập nhật `CORS_ORIGIN` thành URL production của Vercel (nếu có nhiều domain/preview, ngăn cách bằng dấu phẩy, **không** dùng `*` và **không** có dấu `/` ở cuối):
   ```text
   https://fpt-ky7.vercel.app
   ```
3. Lưu thay đổi để Render khởi động lại backend với allowlist mới.

---

## D. Cập nhật Supabase Auth (Giữ nguyên Project & Dữ liệu)

Không tạo project Supabase mới, không reset DB, không chạy `seed.sql` lên production. Chỉ cập nhật URL cho luồng xác thực (đặc biệt là luồng đặt lại mật khẩu `/dat-lai-mat-khau`):

1. Mở Supabase Dashboard của project hiện tại → **Authentication → URL Configuration**.
2. Cập nhật:
   - **Site URL:** `https://<app>.vercel.app`
   - **Redirect URLs:** thêm `https://<app>.vercel.app/**` (hoặc `https://<app>.vercel.app/dat-lai-mat-khau`).

---

## E. Redeploy sau khi đổi biến môi trường

- Các biến `VITE_*` được nhúng vào bundle tĩnh lúc build. Nếu bạn thay đổi `VITE_API_URL`, `VITE_SUPABASE_URL` hoặc `VITE_SUPABASE_ANON_KEY` trên Vercel, **bắt buộc bấm Redeploy** (không dùng build cache cũ) để frontend nhận giá trị mới.

---

## Bảng biến môi trường

| Tên biến | Nơi đặt | Bắt buộc | Public / Secret | Nơi lấy giá trị & ghi chú |
| --- | --- | --- | --- | --- |
| `VITE_API_URL` | Vercel (`frontend`) | Bắt buộc | Public | URL gốc Render backend (không kèm `/api`) |
| `VITE_SUPABASE_URL` | Vercel (`frontend`) | Bắt buộc | Public | Supabase Dashboard → Project Settings → API → Project URL |
| `VITE_SUPABASE_ANON_KEY` | Vercel (`frontend`) | Bắt buộc | Public | Supabase Dashboard → Project Settings → API (`anon` / `publishable` key) |
| `NODE_ENV` | Render (`backend`) | Bắt buộc | Public | Đặt `production` |
| `CORS_ORIGIN` | Render (`backend`) | Bắt buộc | Public | URL frontend Vercel (cách nhau dấu `,` nếu nhiều origin, không `*`) |
| `SUPABASE_URL` | Render (`backend`) | Bắt buộc | Public | Supabase Dashboard → Project Settings → API → Project URL |
| `SUPABASE_ANON_KEY` | Render (`backend`) | Bắt buộc | Public | Supabase Dashboard → Project Settings → API (`anon` / `publishable` key) |
| `SUPABASE_SERVICE_ROLE_KEY` | Render (`backend`) | Bắt buộc cho MCP và lưu/áp dụng bản nháp | **Secret** | Supabase Dashboard → Project Settings → API (`service_role` key hoặc secret key server). Chỉ đặt ở backend và `.env` local, **không** đưa lên Vercel |
| `PUBLIC_API_URL` | Render (`backend`) | Tùy chọn | Public | URL gốc Render backend (dùng hiển thị endpoint `/mcp` nếu bật MCP) |
| `TIMEZONE` | Render (`backend`) | Tùy chọn | Public | Mặc định `Asia/Ho_Chi_Minh` |
| `MCP_LOCAL_ENABLED` | Render (`backend`) | Tùy chọn | Public | Khuyến nghị `false` trên production |
| `OPENAI_API_KEY` | Render (`backend`) | Tùy chọn | **Secret** | Chỉ cần nếu bật tính năng AI lập kế hoạch trên backend |
| `OPENAI_MODEL` | Render (`backend`) | Tùy chọn | Public | Mặc định `gpt-4o-mini` |

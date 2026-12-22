# Cấu hình đăng nhập Google

Frontend đã có nút **Tiếp tục với Google** và route công khai
`/auth/callback`. Dùng Supabase JS xử lý phiên OAuth theo flow mặc định của
ứng dụng SPA hiện tại; không cần thêm Client Secret vào frontend hoặc Render.

## 1. Google Cloud

Mở https://console.cloud.google.com/auth/overview và chọn/tạo project.

1. Trong **Google Auth Platform → Branding**, khai báo tên ứng dụng, email
   hỗ trợ và email liên hệ.
2. Trong **Audience**, chọn **External** nếu muốn dùng Gmail cá nhân hoặc
   tài khoản từ nhiều tổ chức. Nếu đang **Testing**, thêm email dùng thử vào
   **Test users**. Chọn **Internal** chỉ khi bạn quản lý Google Workspace đó
   và chỉ cho thành viên tổ chức đăng nhập.
3. Trong **Data Access**, chỉ dùng các scope đăng nhập cơ bản: `openid`,
   `https://www.googleapis.com/auth/userinfo.email`,
   `https://www.googleapis.com/auth/userinfo.profile`.
4. Vào **Clients → Create client → Web application**.
5. Thêm **Authorized JavaScript origins**:

   ```text
   https://sp-fpt-semester-7.vercel.app
   http://localhost:5173
   ```

6. Thêm **Authorized redirect URIs**:

   ```text
   https://kktbggtksdulwgemmccp.supabase.co/auth/v1/callback
   ```

   Đây là callback của Supabase. Route `/auth/callback` trên Vercel thuộc
   bước redirect tiếp theo và được cấu hình trong Supabase ở mục dưới.
7. Tạo client và lưu **Client ID** cùng **Client Secret**.

## 2. Supabase production

Mở https://supabase.com/dashboard/project/kktbggtksdulwgemmccp/auth/providers
và chọn **Google**.

1. Bật **Enable Sign in with Google**.
2. Nhập **Client ID** và **Client Secret** vừa tạo; bấm Save.
3. Giữ kiểm tra nonce và xác minh email theo mặc định cho web. Không cần
   bật các tùy chọn bỏ qua kiểm tra dành cho nền tảng khác.
4. Mở **Authentication → URL Configuration**:

   **Site URL**:

   ```text
   https://sp-fpt-semester-7.vercel.app
   ```

   Thêm vào **Redirect URLs**, giữ nguyên những URL đặt lại mật khẩu đang dùng:

   ```text
   https://sp-fpt-semester-7.vercel.app/auth/callback
   http://localhost:5173/auth/callback
   ```

5. Nếu đổi domain hoặc dùng Vercel Preview, bổ sung đúng origin trong Google
   và đúng URL callback trong Supabase. Callback được code tính theo origin
   của trang hiện tại nên không tự chuyển người dùng từ preview sang production.

## 3. Đưa code lên Vercel và kiểm tra

1. Push các thay đổi Google Auth lên nhánh Vercel đang deploy (hiện là main),
   chờ deployment mới Ready. Không cần đổi biến môi trường frontend hiện có.
2. Mở `/dang-nhap`, bấm **Tiếp tục với Google**, chọn một tài khoản được phép
   dùng app Google Cloud. Sau khi đồng ý, app đi qua `/auth/callback` rồi về `/`.
3. Xác nhận user/provider trong **Supabase → Authentication → Users** và
   profile tương ứng theo UID. Trigger tạo profile hiện có xử lý người dùng mới.
4. Đăng xuất, thử email/mật khẩu và thử hủy Google sign-in để kiểm tra thông
   báo lỗi, sau đó thử lại. Kiểm tra mỗi tài khoản chỉ thấy dữ liệu của mình.
5. Khi mở cho người dùng ngoài nhóm thử, kiểm tra Audience/publishing status
   và các yêu cầu Google hiển thị trên console. Tài khoản trường có thể bị
   chính sách Google Workspace của trường hạn chế.

Backend Render vẫn xác thực access token Supabase và RLS vẫn áp dụng theo
UID. Không tự gán UID bằng email hoặc tự gộp dữ liệu của hai UID khác nhau;
để Supabase thực hiện identity linking theo quy tắc của dịch vụ.

## Lỗi thường gặp

- **Unsupported provider / provider is not enabled**: bật Google provider
  trong đúng project Supabase.
- **redirect_uri_mismatch**: kiểm tra callback Supabase trong Google Cloud,
  đúng từng ký tự và không thêm dấu `/` cuối.
- **access_denied**: kiểm tra Test users, Audience hoặc chính sách Workspace.
- Quay về sai domain: kiểm tra Site URL và Redirect URLs trong Supabase.
- Trang callback báo không tìm thấy phiên: thử lại từ nút đăng nhập trên
  cùng trình duyệt và kiểm tra thông báo lỗi OAuth, cấu hình provider.

Client Secret chỉ lưu ở Google/Supabase; không đưa vào Git hoặc `VITE_*`.

Tài liệu:

- https://supabase.com/docs/guides/auth/social-sign-in/auth-google
- https://supabase.com/docs/guides/auth/redirect-urls
- https://supabase.com/docs/guides/auth/auth-identity-linking

-- Idempotent local seed for FPT Kỳ 7
-- Safe to re-run: never overwrites existing user edits.

do $$
declare
  v_user1_id uuid := '11111111-1111-4111-8111-111111111101';
  v_user2_id uuid := '22222222-2222-4222-8222-222222222202';
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;

  v_exe uuid;
  v_mma uuid;
  v_pmg uuid;
  v_sdn uuid;
  v_swd uuid;
begin
  -- 1. Create two local test accounts if not present
  if not exists (select 1 from auth.users where email = 'student-one@example.test') then
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_user1_id, 'authenticated', 'authenticated',
      'student-one@example.test', extensions.crypt('LocalDemoOnly-2027!', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Sinh viên mẫu 1"}', now(), now(),
      '', '', '', ''
    );
    insert into auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), v_user1_id,
      jsonb_build_object('sub', v_user1_id::text, 'email', 'student-one@example.test'),
      'email', v_user1_id::text, now(), now(), now()
    ) on conflict do nothing;
  else
    select id into v_user1_id from auth.users where email = 'student-one@example.test' limit 1;
  end if;

  if not exists (select 1 from auth.users where email = 'student-two@example.test') then
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_user2_id, 'authenticated', 'authenticated',
      'student-two@example.test', extensions.crypt('LocalDemoOnly-2027!', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Sinh viên mẫu 2"}', now(), now(),
      '', '', '', ''
    );
    insert into auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), v_user2_id,
      jsonb_build_object('sub', v_user2_id::text, 'email', 'student-two@example.test'),
      'email', v_user2_id::text, now(), now(), now()
    ) on conflict do nothing;
  else
    select id into v_user2_id from auth.users where email = 'student-two@example.test' limit 1;
  end if;

  update public.profiles set student_code = 'DEMO001' where id = v_user1_id and student_code is null;
  update public.profiles set student_code = 'DEMO002' where id = v_user2_id and student_code is null;

  -- 2. Seed courses & syllabus grade items for User 1 ONLY if User 1 has no courses yet
  if not exists (select 1 from public.courses where user_id = v_user1_id) then
    insert into public.courses (user_id, code, name, english_name, credits, lecturer, passing_total, final_exam_min, sort_order)
    values (v_user1_id, 'EXE101', 'Khởi sự doanh nghiệp', 'Experiential Entrepreneurship 1', 3, 'Thầy Nam', 5.00, null, 1)
    returning id into v_exe;

    insert into public.courses (user_id, code, name, english_name, credits, lecturer, passing_total, final_exam_min, sort_order)
    values (v_user1_id, 'MMA301', 'Lập trình đa nền tảng', 'Multi-platform Mobile App Development', 3, 'Cô Lan', 5.00, 4.00, 2)
    returning id into v_mma;

    insert into public.courses (user_id, code, name, english_name, credits, lecturer, passing_total, final_exam_min, sort_order)
    values (v_user1_id, 'PMG201c', 'Quản trị dự án', 'Project Management', 3, 'Coursera / Mentor', 5.00, 4.00, 3)
    returning id into v_pmg;

    insert into public.courses (user_id, code, name, english_name, credits, lecturer, passing_total, final_exam_min, sort_order)
    values (v_user1_id, 'SDN302', 'Phát triển Server Node.js', 'Server-Side Development with NodeJS, Express, and MongoDB', 3, 'Thầy Hùng', 5.00, 4.00, 4)
    returning id into v_sdn;

    insert into public.courses (user_id, code, name, english_name, credits, lecturer, passing_total, final_exam_min, sort_order)
    values (v_user1_id, 'SWD392', 'Kiến trúc phần mềm', 'Software Architecture and Design', 3, 'Thầy Tuấn', 5.00, 4.00, 5)
    returning id into v_swd;

    -- Grade items (theo đúng syllabus)
    insert into public.grade_items (user_id, course_id, name, category, weight, min_required, exam_group, sort_order) values
      (v_user1_id, v_exe, 'Thuyết trình', 'Presentation', 15, null, null, 1),
      (v_user1_id, v_exe, 'Checkpoint 1', 'Checkpoint', 10, null, null, 2),
      (v_user1_id, v_exe, 'Checkpoint 2', 'Checkpoint', 20, null, null, 3),
      (v_user1_id, v_exe, 'Checkpoint 3', 'Checkpoint', 15, null, null, 4),
      (v_user1_id, v_exe, 'Checkpoint 4', 'Checkpoint', 40, null, null, 5),

      (v_user1_id, v_mma, 'Assignment', 'Assignment', 10, null, null, 1),
      (v_user1_id, v_mma, 'Progress Test', 'Progress Test', 10, null, null, 2),
      (v_user1_id, v_mma, 'Project', 'Project', 20, null, null, 3),
      (v_user1_id, v_mma, 'PE (Practical Exam)', 'PE', 20, 4.00, null, 4),
      (v_user1_id, v_mma, 'Lý thuyết (TE)', 'TE', 40, 4.00, null, 5),

      (v_user1_id, v_pmg, 'PE (Practical Exam)', 'PE', 50, 4.00, null, 1),
      (v_user1_id, v_pmg, 'TE (Theory Exam)', 'TE', 50, 4.00, null, 2),

      (v_user1_id, v_sdn, 'Assignment', 'Assignment', 20, null, null, 1),
      (v_user1_id, v_sdn, 'Progress Test', 'Progress Test', 15, null, null, 2),
      (v_user1_id, v_sdn, 'Project', 'Project', 15, null, null, 3),
      (v_user1_id, v_sdn, 'PE (Practical Exam)', 'PE', 25, 4.00, null, 4),
      (v_user1_id, v_sdn, 'Lý thuyết (TE)', 'TE', 25, 4.00, null, 5),

      (v_user1_id, v_swd, 'Project', 'Project', 25, null, null, 1),
      (v_user1_id, v_swd, 'Progress Test', 'Progress Test', 15, null, null, 2),
      (v_user1_id, v_swd, 'PE (Practical Exam)', 'PE', 20, null, 'final_exam', 3),
      (v_user1_id, v_swd, 'TE (Theory Exam)', 'TE', 40, null, 'final_exam', 4);

    -- Roadmap items (lộ trình mẫu ban đầu, có thể sửa/đổi thứ tự/dời tuần)
    insert into public.roadmap_items (user_id, course_id, week_number, sort_order, topic, todo, deliverable, status, source) values
      (v_user1_id, v_sdn, 1, 1, 'Node.js Core & Modules', 'Cài đặt môi trường, viết HTTP server cơ bản', 'Repo starter chạy được API /health', 'done', 'syllabus'),
      (v_user1_id, v_sdn, 2, 1, 'Express Router & Middleware', 'Tách router và viết error-handling middleware 4 tham số', 'Lab 4: Middleware xác thực JWT', 'in_progress', 'lecturer'),
      (v_user1_id, v_sdn, 3, 1, 'MongoDB & Mongoose CRUD', 'Thiết kế schema và kết nối Mongoose', 'CRUD API cho module chính', 'pending', 'syllabus'),
      (v_user1_id, v_exe, 2, 1, 'Customer Discovery & Lean Canvas', 'Phỏng vấn 5 khách hàng mục tiêu, chốt Pain Point', 'Bản nháp Checkpoint 2', 'in_progress', 'lecturer'),
      (v_user1_id, v_mma, 2, 1, 'React Native Navigation & State', 'Hoàn thành Lab 3 điều hướng Stack + Tab', 'App demo 3 màn hình', 'pending', 'self_study'),
      (v_user1_id, v_pmg, 2, 1, 'Risk Management & Earned Value', 'Hoàn thành Quiz Chương 5 trên Coursera', 'Chứng chỉ module tuần 2', 'pending', 'syllabus'),
      (v_user1_id, v_swd, 2, 1, 'SOLID & Clean Architecture', 'Vẽ class diagram & package diagram cho Project', 'Tài liệu kiến trúc SRS + SDD', 'in_progress', 'syllabus');

    -- Materials (học liệu mẫu)
    insert into public.materials (user_id, course_id, title, material_type, url, source) values
      (v_user1_id, v_sdn, 'SDN302 Slides & Express Guide (D:\\FPT\\KI_7\\SDN302)', 'slide', 'https://flm.fpt.edu.vn', 'syllabus'),
      (v_user1_id, v_exe, 'Tài liệu hướng dẫn EXE101 V5 (D:\\FPT\\KI_7\\EXE101)', 'pdf', 'https://flm.fpt.edu.vn', 'syllabus'),
      (v_user1_id, v_swd, 'SWD392 Design Patterns & Clean Architecture', 'slide', 'https://flm.fpt.edu.vn', 'syllabus');

    -- Schedule events (dữ liệu mẫu minh họa theo Stitch, is_sample = true)
    insert into public.schedule_events (user_id, course_id, title, event_type, event_date, start_time, end_time, location, lecturer, description, is_date_tbd, is_sample) values
      (v_user1_id, v_sdn, 'SDN302 · Express middleware (Dữ liệu mẫu)', 'class', v_today, '13:30', '15:45', 'Phòng BE-304', 'Thầy Hùng', 'Kiểm tra nhanh Express middleware trước khi sang MongoDB', false, true),
      (v_user1_id, null, 'Hoàn thiện luồng FPT Kỳ 7 (Dữ liệu mẫu)', 'self_study', v_today, '09:00', '11:15', 'Tại nhà', null, 'Tự học theo mục tiêu hôm nay', false, true),
      (v_user1_id, v_swd, 'Ôn lại SWD392 · Design Patterns (Dữ liệu mẫu)', 'exam_prep', v_today, '20:00', '21:30', 'Tại nhà', null, 'Ôn 40 câu Design Patterns & SOLID', false, true),
      (v_user1_id, v_exe, 'Nộp bản nháp Checkpoint 2 (Dữ liệu mẫu)', 'deadline', v_today + 1, '23:59', '23:59', 'LMS', 'Thầy Nam', 'Hạn nộp Checkpoint 2 nhóm EXE101', false, true),
      (v_user1_id, v_pmg, 'Thi cuối kỳ PMG201c (Chưa công bố ngày)', 'exam', null, null, null, 'Phòng thi FPT', null, 'Mốc thi chưa có ngày công bố từ FAP', true, true),
      (v_user1_id, v_sdn, 'Thi PE SDN302 (Chưa công bố ngày)', 'exam', null, null, null, 'Phòng lab FPT', null, 'Mốc thi chưa có ngày công bố từ FAP', true, true);

    -- Daily plan for today
    insert into public.daily_plans (user_id, plan_date, course_id, goal_title, primary_output, completion_criteria, estimated_minutes, tasks, status, source)
    values (
      v_user1_id,
      v_today,
      v_sdn,
      'Hoàn thành Lab 4 Express Middleware & chuẩn bị Checkpoint 2 EXE101',
      '1 middleware xác thực JWT chạy pass test + 1 bản nháp Lean Canvas',
      'Chạy được API có JWT guard và lưu ghi chú buổi học vào Nhật ký',
      90,
      jsonb_build_array(
        jsonb_build_object('id', 't1', 'title', 'Viết error-handling middleware 4 tham số cho SDN302', 'done', false),
        jsonb_build_object('id', 't2', 'title', 'Kiểm tra lại route bảo vệ bằng JWT token', 'done', false),
        jsonb_build_object('id', 't3', 'title', 'Chốt 3 bullet Pain Point cho bản nháp Checkpoint 2 EXE101', 'done', false)
      ),
      'proposed',
      'chatgpt_mcp'
    );
  end if;

  -- Seed minimal courses for User 2 (so User 2 can also test login & RLS isolation)
  if not exists (select 1 from public.courses where user_id = v_user2_id) then
    insert into public.courses (user_id, code, name, credits, passing_total, sort_order) values
      (v_user2_id, 'EXE101', 'Khởi sự doanh nghiệp', 3, 5.00, 1),
      (v_user2_id, 'MMA301', 'Lập trình đa nền tảng', 3, 5.00, 2),
      (v_user2_id, 'PMG201c', 'Quản trị dự án', 3, 5.00, 3),
      (v_user2_id, 'SDN302', 'Phát triển Server Node.js', 3, 5.00, 4),
      (v_user2_id, 'SWD392', 'Kiến trúc phần mềm', 3, 5.00, 5);
  end if;
end $$;

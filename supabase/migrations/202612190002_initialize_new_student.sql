alter table public.profiles alter column student_code drop default;

create function private.initialize_new_student()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.courses (user_id, code, name, english_name, final_exam_min, sort_order)
  values
    (new.id, 'EXE101', 'Trải nghiệm khởi nghiệp 1', 'Experiential Entrepreneurship 1', null, 1),
    (new.id, 'MMA301', 'Phát triển ứng dụng di động đa nền tảng', 'Multi-platform Mobile App Development', null, 2),
    (new.id, 'PMG201c', 'Quản trị dự án', 'Project Management', null, 3),
    (new.id, 'SDN302', 'Phát triển server-side với Node.js', 'Server-Side Development with Node.js', null, 4),
    (new.id, 'SWD392', 'Kiến trúc và thiết kế phần mềm', 'Software Architecture and Design', null, 5);

  insert into public.grade_items (user_id, course_id, name, category, weight, min_required, sort_order)
  select new.id, course.id, item.name, item.category, item.weight, item.minimum, item.position
  from (values
    ('EXE101', 'Thuyết trình', 'Presentation', 15, 5.00, 1),
    ('EXE101', 'Checkpoint 1', 'Checkpoint', 10, 5.00, 2),
    ('EXE101', 'Checkpoint 2', 'Checkpoint', 20, 5.00, 3),
    ('EXE101', 'Checkpoint 3', 'Checkpoint', 15, 5.00, 4),
    ('EXE101', 'Checkpoint 4', 'Checkpoint', 40, 5.00, 5),
    ('MMA301', 'Assignment', 'Assignment', 10, 0.01, 1),
    ('MMA301', 'Progress Test', 'Progress Test', 10, 0.01, 2),
    ('MMA301', 'Project', 'Project', 20, 0.01, 3),
    ('MMA301', 'Thi thực hành', 'PE', 20, 0.01, 4),
    ('MMA301', 'Thi lý thuyết', 'TE', 40, 4.00, 5),
    ('PMG201c', 'Thi thực hành', 'PE', 50, 4.00, 1),
    ('PMG201c', 'Thi lý thuyết', 'TE', 50, 4.00, 2),
    ('SDN302', 'Assignment', 'Assignment', 20, 0.01, 1),
    ('SDN302', 'Progress Test', 'Progress Test', 15, 0.01, 2),
    ('SDN302', 'Project', 'Project', 15, 0.01, 3),
    ('SDN302', 'Thi thực hành', 'PE', 25, 4.00, 4),
    ('SDN302', 'Thi lý thuyết', 'TE', 25, 4.00, 5),
    ('SWD392', 'Project', 'Project', 25, 5.00, 1),
    ('SWD392', 'Progress Test', 'Progress Test', 15, 0.01, 2),
    ('SWD392', 'Thi thực hành', 'PE', 20, 4.00, 3),
    ('SWD392', 'Thi lý thuyết', 'TE', 40, 4.00, 4)
  ) as item(code, name, category, weight, minimum, position)
  join public.courses as course on course.user_id = new.id and course.code = item.code;

  return new;
end;
$$;

create trigger on_auth_user_initialize_student
  after insert on auth.users
  for each row
  when (new.email is not null and new.email not in ('student-one@example.test', 'student-two@example.test'))
  execute function private.initialize_new_student();

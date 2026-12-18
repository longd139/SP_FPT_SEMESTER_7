export interface Profile {
  id: string;
  email: string;
  full_name: string;
  student_code: string | null;
  major: string;
  semester: string;
  timezone: string;
}

export interface Course {
  id: string;
  user_id: string;
  code: string;
  name: string;
  english_name: string | null;
  credits: number;
  lecturer: string | null;
  passing_total: number;
  final_exam_min: number | null;
  sort_order: number;
}

export interface RoadmapItem {
  id: string;
  user_id: string;
  course_id: string;
  week_number: number;
  sort_order: number;
  topic: string;
  todo: string;
  deliverable: string;
  status: 'pending' | 'in_progress' | 'done';
  source: 'syllabus' | 'lecturer' | 'self_study';
  notes: string | null;
}

export interface MaterialItem {
  id: string;
  user_id: string;
  course_id: string;
  title: string;
  material_type: 'pdf' | 'slide' | 'link' | 'video' | 'doc' | 'file';
  url: string | null;
  storage_path: string | null;
  source: 'syllabus' | 'lecturer' | 'self_study';
}

export interface ScheduleEvent {
  id: string;
  user_id: string;
  course_id: string | null;
  title: string;
  event_type: 'class' | 'self_study' | 'deadline' | 'exam_prep' | 'exam';
  event_date: string | null;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  lecturer: string | null;
  description: string | null;
  is_date_tbd: boolean;
  is_sample: boolean;
  status: 'planned' | 'done' | 'moved';
  courses?: { code: string; name: string } | null;
}

export interface DailyTask {
  id: string;
  title: string;
  done: boolean;
}

export interface DailyPlan {
  id: string;
  user_id: string;
  plan_date: string;
  course_id: string | null;
  goal_title: string;
  primary_output: string;
  completion_criteria: string;
  estimated_minutes: number;
  tasks: DailyTask[];
  status: 'proposed' | 'approved' | 'completed';
  source: 'user' | 'chatgpt_mcp';
  quick_note: string | null;
  logged_summary: string | null;
  evidence_url: string | null;
  evidence_storage_path: string | null;
  logged_at: string | null;
}

export interface StudyNote {
  id: string;
  user_id: string;
  note_type: 'session' | 'discovery' | 'free';
  course_id: string | null;
  daily_plan_id: string | null;
  note_date: string;
  title: string | null;
  goal_context: string | null;
  learned: string | null;
  accomplished: string | null;
  blockers: string | null;
  lecturer_notes: string | null;
  self_check_question: string | null;
  self_check_answer: string | null;
  next_step: string | null;
  discovery_url: string | null;
  why_good: string | null;
  how_to_apply: string | null;
  content: Record<string, unknown> | null;
  attachment_url: string | null;
  attachment_storage_path: string | null;
  created_at: string;
  courses?: { code: string; name: string } | null;
}

export interface GradeItem {
  id: string;
  user_id: string;
  course_id: string;
  name: string;
  category: string | null;
  weight: number;
  actual_score: number | null;
  simulated_score: number | null;
  min_required: number | null;
  exam_group: string | null;
  sort_order: number;
}

export interface PracticeExam {
  id: string;
  user_id: string;
  course_id: string;
  title: string;
  exam_format: 'pdf' | 'image' | 'link' | 'text';
  exe_type: 'case_study' | 'checkpoint' | 'pitch_critique' | null;
  content_text: string | null;
  resource_url: string | null;
  storage_path: string | null;
  answer_key: string | null;
  created_at: string;
  courses?: { code: string; name: string } | null;
  practice_attempts?: PracticeAttempt[];
}

export interface WrongQuestion {
  id: string;
  question: string;
  your_answer?: string;
  note?: string;
  weak_topic?: string;
  added_to_plan?: boolean;
}

export interface PracticeAttempt {
  id: string;
  user_id: string;
  exam_id: string;
  attempt_number: number;
  score: number | null;
  duration_minutes: number | null;
  wrong_questions: WrongQuestion[];
  weak_topics: string[];
  notes: string | null;
  attempted_at: string;
}

export interface McpProposal {
  id: string;
  user_id: string;
  proposal_type: 'daily_plan' | 'schedule_update' | 'roadmap_update';
  title: string;
  summary: string | null;
  payload: Record<string, unknown>;
  status: 'pending' | 'approved' | 'rejected';
  created_by: string;
  created_at: string;
  reviewed_at: string | null;
}

export interface McpAuditLog {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  changes: Record<string, unknown> | null;
  actor: string;
  created_at: string;
}

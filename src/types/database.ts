export type UserRole = 'admin' | 'manager' | 'employee';
export type TaskStatus = string;
export type TaskPriority = 'low' | 'medium' | 'high';

export interface BoardColumn {
  id: string;
  key: string;
  label: string;
  color: string;
  position: number;
  is_default: boolean;
  created_at: string;
}

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  role: UserRole;
  job_title: string;
  is_active: boolean;
  created_at: string;
}

export interface Task {
  id: string;
  title: string;
  description: string | null;
  links: string[];
  assignee_id: string | null;
  created_by: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  task_date: string;
  due_date: string | null;
  position: number;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskEvent {
  id: string;
  task_id: string;
  actor_id: string | null;
  from_status: TaskStatus | null;
  to_status: TaskStatus;
  note: string | null;
  created_at: string;
}

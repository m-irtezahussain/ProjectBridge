import { apiRequest } from "./api-client";
import type { ActionOrigin } from "./documents-api";
import type { ProjectStatus } from "@/components/projects/project-data";
import type { TaskPriority, TaskSource, TaskStatus } from "@/components/project-workspace/task-data";

export type DashboardSummary = Readonly<{
  metrics: Readonly<{
    active_projects: number;
    total_projects: number;
    open_tasks: number;
    total_tasks: number;
    completed_tasks: number;
    indexed_documents: number;
    total_documents: number;
  }>;
  task_breakdown: Readonly<{
    todo: number;
    in_process: number;
    in_review: number;
    done: number;
  }>;
  projects: readonly Readonly<{
    id: number;
    name: string;
    status: ProjectStatus;
    task_total: number;
    task_completed: number;
    progress: number;
  }>[];
  recent_tasks: readonly Readonly<{
    id: number;
    project_id: number;
    project_name: string;
    title: string;
    status: TaskStatus;
    priority: TaskPriority;
    created_by: TaskSource;
    source_document_id: number | null;
  }>[];
  activity: readonly Readonly<{
    id: number;
    actor_user_id: number | null;
    actor_name: string | null;
    interface: ActionOrigin;
    action: string;
    target_type: string;
    target_id: number | null;
    outcome: string;
    occurred_at: string;
  }>[];
}>;

export function getDashboardSummary(): Promise<DashboardSummary> {
  return apiRequest<DashboardSummary>("/api/v1/dashboard");
}

import {
  TENANT_PATHS,
  type TaskCreateResponse,
  type TaskDeleteResponse,
  type TaskDeletionPreviewResponse,
  type TaskListResponse,
  type TaskWire,
} from '../generated/shared.js';
import { pathPart, type CallOptions } from '../core/options.js';
import { rowList, type List, type PageParams } from '../core/paging.js';
import type { Transport } from '../http.js';

/** The parameter `task` is the slug or an id of the task. */
export interface Tasks {
  create(params: { readonly slug: string }, options?: CallOptions): Promise<TaskCreateResponse>;
  get(task: string, options?: CallOptions): Promise<TaskWire>;
  list(params?: PageParams, options?: CallOptions): List<TaskWire>;
  deletionPreview(task: string, options?: CallOptions): Promise<TaskDeletionPreviewResponse>;
  /** Deletes its deployments, runs, hooks and schedules too. */
  delete(task: string, options?: CallOptions): Promise<TaskDeleteResponse>;
}

export function createTasks(api: Transport): Tasks {
  return {
    create: async ({ slug }, options) =>
      api.json(
        { method: 'POST', path: TENANT_PATHS.TASKS, body: { slug }, keyed: true, answerHas: 'task_id' },
        options,
      ),
    get: async (task, options) =>
      api.json({ method: 'GET', path: TENANT_PATHS.TASK_BY_ID(pathPart('task', task)), answerHas: 'id' }, options),
    list: (params = {}, options) =>
      rowList(params, async (query) => {
        const page = await api.json<TaskListResponse>(
          { method: 'GET', path: TENANT_PATHS.TASKS, query, answerHas: 'tasks' },
          options,
        );
        return page.tasks;
      }),
    deletionPreview: async (task, options) =>
      api.json(
        { method: 'GET', path: TENANT_PATHS.TASK_DELETION_PREVIEW(pathPart('task', task)), answerHas: 'task_id' },
        options,
      ),
    delete: async (task, options) =>
      api.json(
        { method: 'DELETE', path: TENANT_PATHS.TASK_BY_ID(pathPart('task', task)), answerHas: 'deleted' },
        options,
      ),
  };
}

// Create, list and delete tasks.
// Endpoints: POST, GET /tasks, GET /tasks/:id, GET /tasks/:id/deletion-preview, DELETE /tasks/:id · Permissions: tasks.write, tasks.read
import { ApiError, Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

export async function ensureTask(slug: string): Promise<void> {
  try {
    await ignitify.tasks.create({ slug });
  } catch (error) {
    if (!(error instanceof ApiError && error.reason === 'task-slug-taken')) throw error;
  }
}

export async function taskExists(slug: string): Promise<boolean> {
  try {
    await ignitify.tasks.get(slug);
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.reason === 'task-not-found') return false;
    throw error;
  }
}

export async function allSlugs(): Promise<readonly string[]> {
  const slugs: string[] = [];
  for await (const task of ignitify.tasks.list({ limit: 100 })) slugs.push(task.slug);
  return slugs;
}

// The API deletes at once, with all deployments and runs: look first.
export async function deleteIdleTask(slug: string): Promise<boolean> {
  const preview = await ignitify.tasks.deletionPreview(slug);
  if (preview.live_runs.length > 0) return false;
  await ignitify.tasks.delete(slug);
  return true;
}

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createTask,
  deleteTask,
  getTask,
  getTaskSourceReference,
  listTasks,
  updateTask,
} from "../src/services/tasks-api";

const task = {
  id: 5,
  title: "Prepare release",
  description: null,
  status: "todo" as const,
  priority: "high" as const,
  project_id: 3,
  is_deleted: false,
  created_by: "api" as const,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("tasks API service", () => {
  it("loads compact provenance without requesting a document download", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ task_id: 9, document_id: 4 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getTaskSourceReference(3, 9)).resolves.toMatchObject({ document_id: 4 });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "http://localhost:8000/api/v1/projects/3/tasks/9/source",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("uses all nested task CRUD endpoints with cookies", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ tasks: [task], total: 1, limit: 100, offset: 0, has_more: false }))
      .mockResolvedValueOnce(Response.json(task))
      .mockResolvedValueOnce(Response.json({ task, replayed: false }, { status: 201 }))
      .mockResolvedValueOnce(Response.json({ task: { ...task, status: "in review" }, replayed: false }))
      .mockResolvedValueOnce(Response.json({ task_id: 5, archived: true, replayed: false }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listTasks(3)).resolves.toEqual([task]);
    await expect(getTask(3, 5)).resolves.toEqual(task);
    await expect(createTask(3, {
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
    }, "create-5")).resolves.toEqual(task);
    await expect(updateTask(3, 5, { status: "in review" }, 1, "update-5")).resolves.toMatchObject({ status: "in review" });
    await expect(deleteTask(3, 5, 2, "archive-5")).resolves.toMatchObject({ archived: true });

    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      "http://localhost:8000/api/v1/projects/3/tasks?limit=100",
      "http://localhost:8000/api/v1/projects/3/tasks/5",
      "http://localhost:8000/api/v1/projects/3/tasks",
      "http://localhost:8000/api/v1/projects/3/tasks/5",
      "http://localhost:8000/api/v1/projects/3/tasks/5",
    ]);
    expect(fetchMock.mock.calls.every(([, init]) => init.credentials === "include")).toBe(true);
    expect(fetchMock.mock.calls.map(([, init]) => init.method ?? "GET")).toEqual([
      "GET", "GET", "POST", "PATCH", "DELETE",
    ]);
    expect(JSON.parse(String(fetchMock.mock.calls[2]?.[1]?.body))).toMatchObject({
      idempotency_key: "create-5",
    });
    expect(JSON.parse(String(fetchMock.mock.calls[3]?.[1]?.body))).toMatchObject({
      expected_version: 1,
      idempotency_key: "update-5",
    });
    expect(JSON.parse(String(fetchMock.mock.calls[4]?.[1]?.body))).toMatchObject({
      expected_version: 2,
      idempotency_key: "archive-5",
    });
  });

  it("surfaces backend task validation errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(
      { detail: [{ msg: "Invalid task status" }] },
      { status: 422 },
    )));

    await expect(createTask(3, {
      title: "A",
      description: null,
      status: "todo",
      priority: "medium",
    }, "invalid-task")).rejects.toThrow("Invalid task status");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  updateProject,
} from "../src/services/projects-api";

const project = {
  id: 8,
  name: "Client Portal",
  description: "Customer workspace",
  business_id: 3,
  status: "Active" as const,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("projects API service", () => {
  it("uses all project CRUD endpoints with cookies", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ projects: [project], total: 1, limit: 100, offset: 0, has_more: false }))
      .mockResolvedValueOnce(Response.json(project))
      .mockResolvedValueOnce(Response.json({ project, replayed: false }, { status: 201 }))
      .mockResolvedValueOnce(Response.json({ project: { ...project, status: "Completed" }, replayed: false }))
      .mockResolvedValueOnce(Response.json({ project_id: 8, archived: true, replayed: false }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listProjects()).resolves.toEqual([project]);
    await expect(getProject(8)).resolves.toEqual(project);
    await expect(createProject({ name: project.name, description: project.description, status: project.status }, "create-8")).resolves.toEqual(project);
    await expect(updateProject(8, { name: project.name, description: null, status: "Completed" }, 1, "update-8")).resolves.toMatchObject({ status: "Completed" });
    await expect(deleteProject(8, 2, "archive-8")).resolves.toMatchObject({ archived: true });

    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      "http://localhost:8000/api/v1/projects?limit=100",
      "http://localhost:8000/api/v1/projects/8",
      "http://localhost:8000/api/v1/projects",
      "http://localhost:8000/api/v1/projects/8",
      "http://localhost:8000/api/v1/projects/8",
    ]);
    expect(fetchMock.mock.calls.every(([, init]) => init.credentials === "include")).toBe(true);
    expect(fetchMock.mock.calls.map(([, init]) => init.method ?? "GET")).toEqual([
      "GET", "GET", "POST", "PATCH", "DELETE",
    ]);
    expect(JSON.parse(String(fetchMock.mock.calls[2]?.[1]?.body))).toMatchObject({
      idempotency_key: "create-8",
    });
    expect(JSON.parse(String(fetchMock.mock.calls[3]?.[1]?.body))).toMatchObject({
      expected_version: 1,
      idempotency_key: "update-8",
    });
    expect(JSON.parse(String(fetchMock.mock.calls[4]?.[1]?.body))).toMatchObject({
      expected_version: 2,
      idempotency_key: "archive-8",
    });
  });

  it("surfaces backend validation errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(
      { detail: [{ msg: "Invalid project status" }] },
      { status: 422 },
    )));

    await expect(createProject({ name: "A", description: null, status: "Planning" }, "invalid-project"))
      .rejects.toThrow("Invalid project status");
  });
});

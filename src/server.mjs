import { createServer } from "node:http";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { withPlatform } from "./platform.mjs";

const port = Number(process.env.PORT ?? 4173);
const serviceName = "eco-government-workflow-engine";

function send(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

async function readBody(request) {
  let text = "";
  for await (const chunk of request) {
    text += chunk;
    if (text.length > 1_000_000) throw new Error("request body is too large");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("request body must be valid JSON");
  }
}

function requireText(value, field) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${field} is required`);
  return value.trim();
}

function validateSteps(steps) {
  if (!Array.isArray(steps) || steps.length === 0) throw new Error("steps must contain at least one approval step");
  const ids = new Set();
  for (const step of steps) {
    requireText(step.id, "step id");
    requireText(step.label, "step label");
    requireText(step.approver, "step approver");
    if (ids.has(step.id)) throw new Error("step ids must be unique");
    ids.add(step.id);
    if (step.dependsOn !== undefined && (!Array.isArray(step.dependsOn) || !step.dependsOn.every((id) => typeof id === "string"))) {
      throw new Error("step dependsOn must be an array of step ids");
    }
  }
  const byId = new Map(steps.map((step) => [step.id, step]));
  for (const step of steps) {
    for (const dependency of step.dependsOn ?? []) {
      if (!byId.has(dependency)) throw new Error(`unknown dependency ${dependency}`);
      if (dependency === step.id) throw new Error("a step cannot depend on itself");
    }
  }
  const visiting = new Set();
  const visited = new Set();
  function visit(id) {
    if (visiting.has(id)) throw new Error("approval dependencies must not contain a cycle");
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dependency of byId.get(id).dependsOn ?? []) visit(dependency);
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of ids) visit(id);
}

function requestStatus(request) {
  if (request.exceptions.some((exception) => exception.status === "open")) return "exception";
  if (request.steps.some((step) => step.status === "rejected")) return "rejected";
  if (request.steps.every((step) => step.status === "approved")) return "approved";
  return "pending";
}

export function createApp({ dataDirectory = path.resolve(process.env.ECO_DATA_DIR ?? ".data") } = {}) {
  const dataFile = path.join(dataDirectory, "government-workflow-engine.json");
  let statePromise;
  let writeQueue = Promise.resolve();

  async function getState() {
    if (!statePromise) {
      statePromise = (async () => {
        await mkdir(dataDirectory, { recursive: true });
        try {
          const state = JSON.parse(await readFile(dataFile, "utf8"));
          if (!Array.isArray(state.requests)) throw new Error("stored state has an invalid shape");
          return state;
        } catch (error) {
          if (error.code === "ENOENT") return { requests: [] };
          throw error;
        }
      })();
    }
    return statePromise;
  }

  function mutate(operation) {
    const pending = writeQueue.then(async () => {
      const state = await getState();
      const result = operation(state);
      await mkdir(dataDirectory, { recursive: true });
      const temporaryFile = `${dataFile}.${process.pid}.tmp`;
      await writeFile(temporaryFile, JSON.stringify(state, null, 2), "utf8");
      await rename(temporaryFile, dataFile);
      return result;
    });
    writeQueue = pending.catch(() => {});
    return pending;
  }

  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://localhost");
      if (request.method === "GET" && url.pathname === "/health") {
        return send(response, 200, { status: "ok", service: serviceName });
      }
      if (request.method === "GET" && url.pathname === "/requests") {
        const requests = (await getState()).requests;
        return send(response, 200, { requests: requests.map((item) => ({ ...item, status: requestStatus(item) })) });
      }
      if (request.method === "POST" && url.pathname === "/requests") {
        const body = await readBody(request);
        const id = requireText(body.id, "id");
        if (!["permit", "service-request"].includes(body.type)) throw new Error("type must be permit or service-request");
        const title = requireText(body.title, "title");
        const requester = requireText(body.requester, "requester");
        validateSteps(body.steps);
        const record = {
          id,
          type: body.type,
          title,
          requester,
          createdAt: new Date().toISOString(),
          steps: body.steps.map((step) => ({
            id: step.id.trim(),
            label: step.label.trim(),
            approver: step.approver.trim(),
            dependsOn: step.dependsOn ?? [],
            status: "pending",
          })),
          exceptions: [],
          history: [{ type: "submitted", actor: requester, at: new Date().toISOString() }],
        };
        const result = await mutate((state) => {
          if (state.requests.some((item) => item.id === record.id)) throw new Error("request id already exists");
          state.requests.push(record);
          return { ...record, status: requestStatus(record) };
        });
        return send(response, 201, result);
      }
      const requestMatch = url.pathname.match(/^\/requests\/([^/]+)$/);
      if (request.method === "GET" && requestMatch) {
        const record = (await getState()).requests.find((item) => item.id === decodeURIComponent(requestMatch[1]));
        if (!record) return send(response, 404, { error: "request not found" });
        return send(response, 200, { ...record, status: requestStatus(record) });
      }
      const decisionMatch = url.pathname.match(/^\/requests\/([^/]+)\/decisions$/);
      if (request.method === "POST" && decisionMatch) {
        const body = await readBody(request);
        const stepId = requireText(body.stepId, "stepId");
        const actor = requireText(body.actor, "actor");
        if (!["approve", "reject", "exception"].includes(body.decision)) {
          throw new Error("decision must be approve, reject, or exception");
        }
        const result = await mutate((state) => {
          const record = state.requests.find((item) => item.id === decodeURIComponent(decisionMatch[1]));
          if (!record) throw new Error("request not found");
          const step = record.steps.find((item) => item.id === stepId);
          if (!step) throw new Error("approval step not found");
          if (step.status !== "pending") throw new Error("approval step is no longer pending");
          if (step.dependsOn.some((dependency) => record.steps.find((item) => item.id === dependency).status !== "approved")) {
            throw new Error("all dependent approval steps must be approved first");
          }
          const at = new Date().toISOString();
          if (body.decision === "exception") {
            const reason = requireText(body.reason, "reason");
            const exception = { id: randomUUID(), stepId, reason, status: "open", raisedBy: actor, createdAt: at };
            record.exceptions.push(exception);
            record.history.push({ type: "exception-raised", exceptionId: exception.id, stepId, actor, reason, at });
          } else {
            step.status = body.decision === "approve" ? "approved" : "rejected";
            step.decidedBy = actor;
            step.decidedAt = at;
            step.note = typeof body.note === "string" ? body.note.trim() : "";
            record.history.push({ type: step.status, stepId, actor, note: step.note, at });
          }
          return { ...record, status: requestStatus(record) };
        });
        return send(response, 200, result);
      }
      const exceptionMatch = url.pathname.match(/^\/requests\/([^/]+)\/exceptions\/([^/]+)\/resolve$/);
      if (request.method === "POST" && exceptionMatch) {
        const body = await readBody(request);
        const actor = requireText(body.actor, "actor");
        if (!["approve", "reject"].includes(body.resolution)) throw new Error("resolution must be approve or reject");
        const resolution = requireText(body.note, "note");
        const result = await mutate((state) => {
          const record = state.requests.find((item) => item.id === decodeURIComponent(exceptionMatch[1]));
          if (!record) throw new Error("request not found");
          const exception = record.exceptions.find((item) => item.id === decodeURIComponent(exceptionMatch[2]));
          if (!exception || exception.status !== "open") throw new Error("open exception not found");
          const step = record.steps.find((item) => item.id === exception.stepId);
          const at = new Date().toISOString();
          exception.status = "resolved";
          exception.resolution = body.resolution;
          exception.resolvedBy = actor;
          exception.resolutionNote = resolution;
          exception.resolvedAt = at;
          step.status = body.resolution === "approve" ? "approved" : "rejected";
          step.decidedBy = actor;
          step.decidedAt = at;
          record.history.push({ type: "exception-resolved", exceptionId: exception.id, stepId: step.id, resolution: body.resolution, actor, note: resolution, at });
          return { ...record, status: requestStatus(record) };
        });
        return send(response, 200, result);
      }
      send(response, 404, { error: "not found" });
    } catch (error) {
      send(response, 400, { error: error instanceof Error ? error.message : "invalid request" });
    }
  });
  return withPlatform(server, serviceName);
}

if (process.argv[1] && import.meta.url === new URL(`file:${path.resolve(process.argv[1])}`).href) {
  createApp().listen(port, "127.0.0.1", () => console.log(`${serviceName} listening on http://127.0.0.1:${port}`));
}

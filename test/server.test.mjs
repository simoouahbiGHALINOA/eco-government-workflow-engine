import test from "node:test";
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createApp } from "../src/server.mjs";

async function withServer(run) {
  const dataDirectory = path.join(process.cwd(), "test", `.test-data-${randomUUID()}`);
  const server = createApp({ dataDirectory });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await rm(dataDirectory, { recursive: true, force: true });
  }
}

async function request(baseUrl, route, method = "GET", body) {
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

const permit = {
  id: "permit-42", type: "permit", title: "Cafe renovation", requester: "A. Resident",
  steps: [
    { id: "intake", label: "Completeness review", approver: "Clerk" },
    { id: "safety", label: "Fire-safety review", approver: "Inspector", dependsOn: ["intake"] },
    { id: "issue", label: "Issue permit", approver: "Permit officer", dependsOn: ["safety"] },
  ],
};

test("permit approvals enforce dependencies and reach a terminal approved state", async () => {
  await withServer(async (baseUrl) => {
    const created = await request(baseUrl, "/requests", "POST", permit);
    assert.equal(created.status, 201);
    assert.equal(created.body.status, "pending");
    const premature = await request(baseUrl, "/requests/permit-42/decisions", "POST", {
      stepId: "safety", decision: "approve", actor: "Inspector",
    });
    assert.equal(premature.status, 400);
    assert.match(premature.body.error, /dependent approval steps/);

    await request(baseUrl, "/requests/permit-42/decisions", "POST", {
      stepId: "intake", decision: "approve", actor: "Clerk",
    });
    await request(baseUrl, "/requests/permit-42/decisions", "POST", {
      stepId: "safety", decision: "approve", actor: "Inspector",
    });
    const approved = await request(baseUrl, "/requests/permit-42/decisions", "POST", {
      stepId: "issue", decision: "approve", actor: "Permit officer",
    });
    assert.equal(approved.body.status, "approved");
    assert.equal(approved.body.history.filter((item) => item.type === "approved").length, 3);
    assert.equal((await request(baseUrl, "/requests")).body.requests[0].status, "approved");
  });
});

test("exception handling pauses a request and records an explicit resolution", async () => {
  await withServer(async (baseUrl) => {
    await request(baseUrl, "/requests", "POST", permit);
    await request(baseUrl, "/requests/permit-42/decisions", "POST", {
      stepId: "intake", decision: "approve", actor: "Clerk",
    });
    const raised = await request(baseUrl, "/requests/permit-42/decisions", "POST", {
      stepId: "safety", decision: "exception", actor: "Inspector", reason: "Site plan is incomplete",
    });
    assert.equal(raised.body.status, "exception");
    const exception = raised.body.exceptions[0];
    assert.equal(exception.status, "open");

    const resolved = await request(
      baseUrl,
      `/requests/permit-42/exceptions/${exception.id}/resolve`,
      "POST",
      { resolution: "approve", actor: "Supervisor", note: "Supplemental plan accepted" },
    );
    assert.equal(resolved.body.status, "pending");
    assert.equal(resolved.body.steps.find((step) => step.id === "safety").status, "approved");
    assert.equal(resolved.body.exceptions[0].status, "resolved");
    assert.equal(resolved.body.history.at(-1).type, "exception-resolved");
    assert.equal((await request(
      baseUrl,
      `/requests/permit-42/exceptions/${exception.id}/resolve`,
      "POST",
      { resolution: "reject", actor: "Supervisor", note: "Already closed" },
    )).status, 400);
  });
});

test("workflow definitions reject unknown and cyclic dependencies", async () => {
  await withServer(async (baseUrl) => {
    const unknownDependency = structuredClone(permit);
    unknownDependency.id = "unknown";
    unknownDependency.steps[1].dependsOn = ["missing"];
    assert.equal((await request(baseUrl, "/requests", "POST", unknownDependency)).status, 400);

    const cyclic = structuredClone(permit);
    cyclic.id = "cyclic";
    cyclic.steps[0].dependsOn = ["issue"];
    assert.equal((await request(baseUrl, "/requests", "POST", cyclic)).status, 400);
  });
});

test("service requests support rejection and duplicate request ids are guarded", async () => {
  await withServer(async (baseUrl) => {
    const serviceRequest = {
      id: "request-9", type: "service-request", title: "Replace streetlight", requester: "Resident",
      steps: [{ id: "dispatch", label: "Dispatch crew", approver: "Operations" }],
    };
    assert.equal((await request(baseUrl, "/requests", "POST", serviceRequest)).status, 201);
    assert.equal((await request(baseUrl, "/requests", "POST", serviceRequest)).status, 400);
    const rejected = await request(baseUrl, "/requests/request-9/decisions", "POST", {
      stepId: "dispatch", decision: "reject", actor: "Operations", note: "Outside service area",
    });
    assert.equal(rejected.body.status, "rejected");
  });
});

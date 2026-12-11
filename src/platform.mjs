import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

function header(headers, name) {
  const value = headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function sendJson(response, status, body) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(body));
}

export function withPlatform(inner, serviceName) {
  const apiKey = process.env.ECO_API_KEY?.trim();
  const metrics = { requests: 0, durationMs: 0, statuses: new Map() };
  const wrapped = createServer((request, response) => {
    const started = Date.now();
    const requestId = header(request.headers, "x-request-id") ?? randomUUID();
    const path = new URL(request.url ?? "/", "http://localhost").pathname;
    response.setHeader("x-request-id", requestId);

    if (path === "/ready") {
      sendJson(response, 200, { status: "ready", service: serviceName });
      return;
    }
    if (apiKey && path !== "/health" && header(request.headers, "authorization") !== `Bearer ${apiKey}`) {
      sendJson(response, 401, { error: "unauthorized", message: "A valid ECO bearer token is required." });
      return;
    }
    if (path === "/metrics") {
      const statusLines = [...metrics.statuses.entries()]
        .map(([status, count]) => `eco_requests_total{service="${serviceName}",status="${status}"} ${count}`)
        .join("\n");
      response.writeHead(200, { "content-type": "text/plain; version=0.0.4" });
      response.end([
        `# HELP eco_requests_total ECO request count`,
        "# TYPE eco_requests_total counter",
        statusLines,
        `eco_request_duration_ms_sum{service="${serviceName}"} ${metrics.durationMs}`,
        `eco_requests_active{service="${serviceName}"} ${metrics.requests}`,
      ].join("\n") + "\n");
      return;
    }

    response.on("finish", () => {
      const durationMs = Date.now() - started;
      metrics.requests += 1;
      metrics.durationMs += durationMs;
      metrics.statuses.set(response.statusCode, (metrics.statuses.get(response.statusCode) ?? 0) + 1);
      console.log(JSON.stringify({
        timestamp: new Date().toISOString(),
        level: "info",
        service: serviceName,
        message: "request_completed",
        requestId,
        method: request.method,
        path,
        status: response.statusCode,
        durationMs,
      }));
    });
    inner.emit("request", request, response);
  });
  return wrapped;
}

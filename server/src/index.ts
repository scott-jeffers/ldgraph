/**
 * The LDGraph API and MCP server, a Cloudflare Worker.
 *
 *   POST /mcp            Model Context Protocol (stateless, JSON answers)
 *   GET  /v1/guide       the guide, as Markdown
 *   POST /v1/project     create_project      POST /v1/analyze    run_analysis
 *   POST /v1/graph       render_graph        POST /v1/export     export_pzfx
 *   POST /v1/read-link   read_share_link     POST /v1/open       open_file
 *   POST /v1/advanced    advanced_analysis
 *
 * It keeps nothing: no database, no storage, and request bodies are never logged. Each
 * call builds what it needs with the app's own code (../../src), answers and forgets.
 */
import { SpecError } from '../../src/api/spec';
import { findTool, type ToolOutput } from '../../src/api/tools';
import { guideText } from '../../src/api/guide';
import { APP_NAME, APP_DOMAIN, SOURCE_URL } from '../../src/brand';
import pkg from '../../package.json';
import { base64, handleMcp, type McpDeps } from './mcp';
import { svgToPng } from './png';
import './dom';

interface RateLimiter {
  limit(o: { key: string }): Promise<{ success: boolean }>;
}
export interface Env {
  LIMITER?: RateLimiter;
}

/** 1 MB of JSON is plenty for typed data; files sent as base64 (to /mcp or /v1/open) get 8 MB. */
const MAX_BODY = 1024 * 1024;
const MAX_FILE_BODY = 8 * 1024 * 1024;
const INFO = { name: 'ldgraph', title: APP_NAME, version: pkg.version };
const deps: McpDeps = { info: INFO, toPng: svgToPng };

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Protocol-Version, Mcp-Method, Mcp-Name, Mcp-Session-Id, Last-Event-ID',
  'Access-Control-Max-Age': '86400',
};

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS, ...extra } });
}

function problem(status: number, message: string, extra: Record<string, string> = {}): Response {
  return json({ error: message }, status, extra);
}

const REST: Record<string, string> = {
  '/v1/project': 'create_project',
  '/v1/analyze': 'run_analysis',
  '/v1/graph': 'render_graph',
  '/v1/export': 'export_pzfx',
  '/v1/read-link': 'read_share_link',
  '/v1/open': 'open_file',
  '/v1/advanced': 'advanced_analysis',
};

async function readBody(req: Request, max: number): Promise<string | Response> {
  const tooBig = () => problem(413, `Requests are limited to ${max / 1024 / 1024} MB. Open bigger data in the app at https://${APP_DOMAIN}/app/.`);
  if (Number(req.headers.get('Content-Length') ?? '0') > max) return tooBig();
  const text = await req.text();
  return text.length > max ? tooBig() : text;
}

/** A tool's answer over plain HTTP: JSON, or the bare picture or file when ?format= asks. */
async function restAnswer(out: ToolOutput, url: URL): Promise<Response> {
  const format = url.searchParams.get('format');
  if (format === 'png' && out.graphs[0]) return new Response((await svgToPng(out.graphs[0].svg)) as Uint8Array<ArrayBuffer>, { headers: { 'Content-Type': 'image/png', ...CORS } });
  if (format === 'svg' && out.graphs[0]) return new Response(out.graphs[0].svg, { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', ...CORS } });
  if (format === 'pzfx') {
    const f = out.files.find((x) => x.name.endsWith('.pzfx'));
    if (f) return new Response(f.text, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Content-Disposition': `attachment; filename="${f.name}"`, ...CORS } });
  }
  const png = url.searchParams.get('png') === '1';
  const graphs = await Promise.all(out.graphs.map(async (g) => ({ ...g, ...(png ? { png_base64: base64(await svgToPng(g.svg)) } : {}) })));
  return json({ ...out.data, text: out.text, graphs, files: out.files });
}

function home(): Response {
  const body = `${APP_NAME} API and MCP server (version ${INFO.version})

Free, open-source scientific graphing and statistics. This server builds ${APP_NAME}
projects from JSON: analyses, graph pictures, data files and links that open the whole
project at https://${APP_DOMAIN}/app/. It stores nothing.

MCP (for Claude and other assistants): POST ${'{this address}'}/mcp
HTTP: GET /v1/guide, POST /v1/project, /v1/analyze, /v1/graph, /v1/export, /v1/read-link, /v1/open

How to use it: https://${APP_DOMAIN}/docs/claude.html
Source (AGPL-3.0-or-later): ${SOURCE_URL}
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', ...CORS } });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (path === '/' && req.method === 'GET') return home();
    if (path === '/v1/guide' && req.method === 'GET') {
      const topic = url.searchParams.get('topic') ?? 'all';
      if (!['all', 'tables', 'analyses', 'graphs'].includes(topic)) return problem(400, 'topic must be all, tables, analyses or graphs.');
      return new Response(guideText(topic as 'all'), { headers: { 'Content-Type': 'text/markdown; charset=utf-8', ...CORS } });
    }
    const isMcp = path === '/mcp';
    const tool = REST[path];
    if (!isMcp && !tool) return problem(404, `Nothing here. See https://${APP_DOMAIN}/docs/claude.html`);
    // MCP over Streamable HTTP: this server never opens a stream, so GET is not offered.
    if (req.method !== 'POST') return problem(405, 'Use POST.', { Allow: 'POST, OPTIONS' });

    if (env.LIMITER) {
      const key = req.headers.get('CF-Connecting-IP') ?? 'unknown';
      const { success } = await env.LIMITER.limit({ key });
      if (!success) return problem(429, 'Too many requests from this address. Wait a minute and try again.', { 'Retry-After': '60' });
    }
    const body = await readBody(req, isMcp || tool === 'open_file' ? MAX_FILE_BODY : MAX_BODY);
    if (body instanceof Response) return body;

    if (isMcp) {
      const reply = await handleMcp(body, deps, req.headers.get('Mcp-Method'));
      if (reply.status === 202) return new Response(null, { status: 202, headers: CORS });
      return json(reply.body, reply.status);
    }

    let args: unknown;
    try {
      args = JSON.parse(body);
    } catch {
      return problem(400, 'The body must be JSON.');
    }
    if (!args || typeof args !== 'object' || Array.isArray(args)) return problem(400, 'The body must be a JSON object.');
    try {
      return await restAnswer(await findTool(tool)!.run(args as Record<string, unknown>), url);
    } catch (e) {
      if (e instanceof SpecError) return problem(400, e.message);
      return problem(500, `${APP_NAME} couldn't finish this: ${e instanceof Error ? e.message : String(e)}`);
    }
  },
};

/**
 * A stateless Model Context Protocol server for the LDGraph tools.
 *
 * Every request stands alone: there are no sessions, so any Worker instance answers any
 * request. It speaks the stateless 2026-07-28 revision (server/discover, routing headers)
 * and answers the older initialize handshake too, without handing out a session id.
 * https://modelcontextprotocol.io/specification
 *
 * Nothing here imports WebAssembly, so the tests run it as is; the Worker passes in the
 * PNG renderer.
 */
import { SpecError } from '../../src/api/spec';
import { findTool, toolList, type ToolOutput } from '../../src/api/tools';
import { APP_NAME } from '../../src/brand';

export const PROTOCOL_VERSIONS = ['2026-07-28', '2025-11-25', '2025-06-18', '2025-03-26'] as const;
export const LATEST = PROTOCOL_VERSIONS[0];

export const INSTRUCTIONS = [
  `${APP_NAME} is free, open-source scientific graphing and statistics that runs in the browser.`,
  'Use create_project to turn a person\'s data into a finished project: results, graph pictures and a link that opens everything in LDGraph, live-linked. Always give the person the link.',
  'Pick the table type first (column for groups, xy for Y against X, grouped for two factors, survival, contingency). Read ldgraph_guide for anything unusual, and ldgraph_guide with topic "pictures" before reading data from a picture of a graph.',
  'All P values are two-tailed and confidence intervals are 95%; say so when reporting results.',
].join(' ');

export interface ServerInfo {
  name: string;
  title: string;
  version: string;
}

export interface McpDeps {
  info: ServerInfo;
  /** SVG to PNG; null when pictures can't be made, and the SVG is sent instead. */
  toPng?: (svg: string) => Promise<Uint8Array | null>;
}

type Id = string | number | null;
interface RpcRequest {
  jsonrpc: '2.0';
  id?: Id;
  method: string;
  params?: Record<string, unknown>;
}

export interface McpReply {
  status: number;
  body: unknown;
}

const err = (id: Id, code: number, message: string, data?: unknown) => ({ jsonrpc: '2.0', id, error: { code, message, ...(data === undefined ? {} : { data }) } });
const ok = (id: Id, result: unknown) => ({ jsonrpc: '2.0', id, result });

export function base64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const capabilities = { tools: { listChanged: false } };

/** A tool's answer as MCP content: text, one picture per graph, and files as embedded resources. */
export async function toContent(out: ToolOutput, deps: McpDeps): Promise<unknown[]> {
  const content: unknown[] = [{ type: 'text', text: out.text }];
  for (const g of out.graphs) {
    const png = deps.toPng ? await deps.toPng(g.svg).catch(() => null) : null;
    if (png) content.push({ type: 'image', data: base64(png), mimeType: 'image/png', annotations: { audience: ['user', 'assistant'] } });
    else content.push({ type: 'resource', resource: { uri: `ldgraph://graphs/${encodeURIComponent(g.name)}.svg`, mimeType: 'image/svg+xml', text: g.svg } });
  }
  for (const f of out.files) content.push({ type: 'resource', resource: { uri: `ldgraph://files/${encodeURIComponent(f.name)}`, mimeType: f.mimeType, text: f.text } });
  return content;
}

async function callTool(id: Id, params: Record<string, unknown>, deps: McpDeps) {
  const name = params.name;
  const tool = typeof name === 'string' ? findTool(name) : undefined;
  // An unknown tool is a protocol error; a bad argument is a tool error the model can fix.
  if (!tool) return err(id, -32602, `Unknown tool: ${String(name)}. Tools: ${toolList().map((t) => t.name).join(', ')}.`);
  const args = params.arguments ?? {};
  if (typeof args !== 'object' || Array.isArray(args)) return err(id, -32602, 'arguments must be an object.');
  try {
    const out = await tool.run(args as Record<string, unknown>);
    return ok(id, { content: await toContent(out, deps), structuredContent: out.data, isError: false });
  } catch (e) {
    const message = e instanceof SpecError ? e.message : `${APP_NAME} couldn't finish this: ${e instanceof Error ? e.message : String(e)}`;
    return ok(id, { content: [{ type: 'text', text: message }], isError: true });
  }
}

async function handleOne(msg: unknown, deps: McpDeps, headerMethod: string | null): Promise<unknown | null> {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return err(null, -32600, 'Invalid request: expected a JSON-RPC object.');
  const m = msg as RpcRequest;
  const isRequest = 'id' in m && m.id !== undefined;
  if (m.jsonrpc !== '2.0' || typeof m.method !== 'string') return isRequest ? err(m.id ?? null, -32600, 'Invalid request.') : null;
  // Notifications (initialized, cancelled) and responses need no answer.
  if (!isRequest) return null;
  const id = m.id ?? null;
  if (headerMethod && headerMethod !== m.method) return err(id, -32600, `HeaderMismatch: the Mcp-Method header says "${headerMethod}" but the body says "${m.method}".`);
  const params = m.params ?? {};
  switch (m.method) {
    case 'initialize': {
      const asked = typeof params.protocolVersion === 'string' ? params.protocolVersion : LATEST;
      const version = (PROTOCOL_VERSIONS as readonly string[]).includes(asked) ? asked : '2025-11-25';
      return ok(id, { protocolVersion: version, capabilities, serverInfo: deps.info, instructions: INSTRUCTIONS });
    }
    case 'server/discover':
      return ok(id, { supportedVersions: PROTOCOL_VERSIONS, protocolVersion: LATEST, capabilities, serverInfo: deps.info, instructions: INSTRUCTIONS });
    case 'ping':
      return ok(id, {});
    case 'tools/list':
      return ok(id, { tools: toolList() });
    case 'tools/call':
      return callTool(id, params, deps);
    case 'resources/list':
      return ok(id, { resources: [] });
    case 'prompts/list':
      return ok(id, { prompts: [] });
    default:
      return err(id, -32601, `Method not found: ${m.method}`);
  }
}

/** Answer one HTTP POST body. 202 with no body when it held only notifications. */
export async function handleMcp(body: string, deps: McpDeps, headerMethod: string | null = null): Promise<McpReply> {
  let msg: unknown;
  try {
    msg = JSON.parse(body);
  } catch {
    return { status: 400, body: err(null, -32700, 'Parse error: the body is not JSON.') };
  }
  if (Array.isArray(msg)) {
    if (!msg.length) return { status: 400, body: err(null, -32600, 'Invalid request: empty batch.') };
    const replies = (await Promise.all(msg.map((x) => handleOne(x, deps, null)))).filter((x) => x !== null);
    return replies.length ? { status: 200, body: replies } : { status: 202, body: null };
  }
  const reply = await handleOne(msg, deps, headerMethod);
  if (reply === null) return { status: 202, body: null };
  const mismatch = (reply as { error?: { message: string } }).error?.message.startsWith('HeaderMismatch');
  return { status: mismatch ? 400 : 200, body: reply };
}

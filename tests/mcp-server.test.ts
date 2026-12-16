import { describe, expect, it } from 'vitest';
import { handleMcp, LATEST, type McpDeps } from '../server/src/mcp';

const deps: McpDeps = { info: { name: 'ldgraph', title: 'LDGraph', version: 'test' } };
const rpc = (method: string, params?: unknown, id: number | string = 1) => JSON.stringify({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) });
const call = async (body: string, header: string | null = null) => {
  const r = await handleMcp(body, deps, header);
  return { status: r.status, body: r.body as { result?: Record<string, unknown>; error?: { code: number; message: string } } };
};

const project = {
  tables: [{ name: 'Day 21', type: 'column', data_sets: [{ title: 'Vehicle', values: [412, 388, 455, 501, 397, 430] }, { title: 'Drug', values: [290, 305, 262, 318, 274, 301] }] }],
  analyses: [{ type: 'ttest' }],
};

describe('MCP server', () => {
  it('answers the 2025 handshake without a session', async () => {
    const r = await call(rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'c', version: '1' } }));
    expect(r.status).toBe(200);
    expect(r.body.result?.protocolVersion).toBe('2025-06-18');
    expect(r.body.result?.capabilities).toEqual({ tools: { listChanged: false } });
    expect(String(r.body.result?.instructions)).toContain('link');
  });

  it('offers its newest version to a client asking for an unknown one', async () => {
    const r = await call(rpc('initialize', { protocolVersion: '1999-01-01' }));
    expect(r.body.result?.protocolVersion).toBe('2025-11-25');
  });

  it('answers server/discover for stateless clients', async () => {
    const r = await call(rpc('server/discover'), 'server/discover');
    expect(r.body.result?.protocolVersion).toBe(LATEST);
    expect(r.body.result?.supportedVersions).toContain('2025-11-25');
  });

  it('refuses a request whose Mcp-Method header disagrees with its body', async () => {
    const r = await call(rpc('tools/list'), 'tools/call');
    expect(r.status).toBe(400);
    expect(r.body.error?.message).toMatch(/^HeaderMismatch/);
  });

  it('takes notifications with 202 and no body', async () => {
    const r = await handleMcp(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }), deps);
    expect(r).toEqual({ status: 202, body: null });
  });

  it('lists the tools and runs one, sending SVG when no PNG renderer is given', async () => {
    const list = await call(rpc('tools/list'));
    expect((list.body.result!.tools as { name: string }[]).map((t) => t.name)).toContain('create_project');
    const r = await call(rpc('tools/call', { name: 'create_project', arguments: { project } }));
    const res = r.body.result as { content: { type: string; text?: string; resource?: { mimeType: string } }[]; isError: boolean; structuredContent: { link: string } };
    expect(res.isError).toBe(false);
    expect(res.content[0].text).toContain('Open in LDGraph');
    expect(res.content.some((c) => c.type === 'resource' && c.resource?.mimeType === 'image/svg+xml')).toBe(true);
    expect(res.structuredContent.link).toMatch(/^https:\/\/ldgraph\.com\/app\/#share=1\./);
  });

  it('sends PNG pictures when it can draw them', async () => {
    const png = new Uint8Array([137, 80, 78, 71]);
    const r = await handleMcp(rpc('tools/call', { name: 'render_graph', arguments: { table: project.tables[0] } }), { ...deps, toPng: async () => png });
    const res = (r.body as { result: { content: { type: string; data?: string; mimeType?: string }[] } }).result;
    const img = res.content.find((c) => c.type === 'image')!;
    expect(img.mimeType).toBe('image/png');
    expect(img.data).toBe(btoa(String.fromCharCode(...png)));
  });

  it('returns a fixable mistake as a tool error, and an unknown tool as a protocol error', async () => {
    const bad = await call(rpc('tools/call', { name: 'create_project', arguments: { project: { ...project, analyses: [{ type: 'linreg' }] } } }));
    expect(bad.body.result?.isError).toBe(true);
    expect(JSON.stringify(bad.body.result?.content)).toContain('Analyses that fit');
    const unknown = await call(rpc('tools/call', { name: 'make_coffee', arguments: {} }));
    expect(unknown.body.error?.code).toBe(-32602);
  });

  it('answers batches, bad JSON and unknown methods the JSON-RPC way', async () => {
    const batch = await handleMcp(JSON.stringify([JSON.parse(rpc('ping', undefined, 1)), JSON.parse(rpc('ping', undefined, 2))]), deps);
    expect((batch.body as unknown[]).length).toBe(2);
    expect((await call('{nope')).body.error?.code).toBe(-32700);
    expect((await call(rpc('sampling/createMessage'))).body.error?.code).toBe(-32601);
  });
});

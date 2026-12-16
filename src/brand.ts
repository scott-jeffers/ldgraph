/** Product naming lives here so a rename touches one file. */
export const APP_NAME = 'LDGraph';
export const APP_DOMAIN = 'ldgraph.com';
export const FILE_EXTENSION = '.ldgraph';
export const APP_TAGLINE = 'Free, open-source scientific graphing and statistics';
export const SOURCE_URL = 'https://github.com/scott-jeffers/ldgraph';
/** Where the app lives under the site root; the root itself is the landing page. */
export const APP_PATH = 'app/';
/** The API and MCP server (server/), so Claude and scripts can build projects. Deployed by Cloudflare Workers Builds on every push to main; move to api.ldgraph.com if ldgraph.com's DNS moves to Cloudflare. */
export const API_URL = 'https://ldgraph-api.scott-jeffers.workers.dev';

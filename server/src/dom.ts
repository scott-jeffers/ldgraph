/**
 * Workers have no DOMParser, which the app's XML data-table reader (src/io/pzfx.ts) uses.
 * @xmldom/xmldom (MIT) provides one with the parts that reader needs.
 */
import { DOMParser } from '@xmldom/xmldom';

const g = globalThis as { DOMParser?: unknown };
g.DOMParser ??= DOMParser;

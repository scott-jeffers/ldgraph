// Prepares the bundled example .pzfx files. The data and credit stay as published;
// this removes content that isn't the authors' data:
//  - <Template>: graph and layout settings that Prism generates (LDGraph doesn't read them)
//  - <FloatingNote>: sticky notes, which in these files are tutorial text from Prism's own templates
//  - Login="...": the computer user name of whoever saved the file
// Run: node scripts/clean-examples.mjs   (safe to run again)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = new URL('../public/examples/', import.meta.url).pathname;
for (const f of readdirSync(dir).filter((n) => n.endsWith('.pzfx'))) {
  const path = join(dir, f);
  const before = readFileSync(path, 'utf8');
  const after = before
    .replace(/<Template\b[\s\S]*?<\/Template>/g, '')
    .replace(/<FloatingNote\b[\s\S]*?<\/FloatingNote>\s*/g, '')
    .replace(/\s+Login="[^"]*"/g, '');
  if (after !== before) {
    writeFileSync(path, after);
    console.log(`${f}: ${before.length} -> ${after.length} bytes`);
  }
}

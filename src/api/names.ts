/** A file name from a title: letters, digits, dashes and underscores only. */
export function safeFileName(s: string): string {
  return (s || 'ldgraph').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 80) || 'ldgraph';
}

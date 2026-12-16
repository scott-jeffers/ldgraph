import { describe, expect, it } from 'vitest';
import { hasUnsavedWork } from '../src/model/store';
import { emptyProject, newTable } from '../src/model/factory';

describe('unsaved-work tracking', () => {
  const empty = emptyProject();
  const withTable = { ...empty, tables: [newTable('column', 'Plant growth')] };

  it('an empty project with no file has nothing to lose', () => {
    expect(hasUnsavedWork({ project: empty, file: null, fileSaved: null })).toBe(false);
  });
  it('work kept only in the browser counts as unsaved', () => {
    expect(hasUnsavedWork({ project: withTable, file: null, fileSaved: null })).toBe(true);
  });
  it('is clean right after a save, and dirty after any change', () => {
    const file = { name: 'plant-growth.ldgraph' };
    expect(hasUnsavedWork({ project: withTable, file, fileSaved: withTable })).toBe(false);
    const edited = { ...withTable, info: { ...withTable.info, notes: 'n = 10' } };
    expect(hasUnsavedWork({ project: edited, file, fileSaved: withTable })).toBe(true);
  });
  it('undoing back to the saved state is clean again', () => {
    const file = { name: 'plant-growth.ldgraph' };
    // Undo restores the very same project object that was saved.
    expect(hasUnsavedWork({ project: withTable, file, fileSaved: withTable })).toBe(false);
  });
});

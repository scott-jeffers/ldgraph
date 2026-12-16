import { isMacLike } from './model';

/**
 * Every keyboard shortcut and pointer gesture in the app, for the shortcuts sheet
 * (Ctrl+/). Keys use the menu notation: "Mod" is Ctrl, or ⌘ on a Mac. An entry with
 * `alt` lists a second way to do the same thing.
 */
export interface Shortcut {
  keys: string;
  alt?: string;
  label: string;
}
export interface ShortcutGroup {
  title: string;
  items: Shortcut[];
}

export const SHORTCUTS: ShortcutGroup[] = [
  {
    title: 'Everywhere',
    items: [
      { keys: 'Mod+S', label: 'Save the project' },
      { keys: 'Mod+Shift+S', label: 'Save as a new file' },
      { keys: 'Mod+O', label: 'Open a project or data file' },
      { keys: 'Mod+Z', label: 'Undo' },
      { keys: 'Mod+Shift+Z', alt: 'Mod+Y', label: 'Redo' },
      { keys: 'Mod+K', label: 'Go to any table, result, graph or command by typing' },
      { keys: 'F1', label: 'Open or close help' },
      { keys: 'Mod+/', alt: '?', label: 'Show these shortcuts' },
      { keys: 'Mod+=', alt: 'Mod+-', label: 'Make the interface bigger or smaller' },
      { keys: 'Mod+0', label: 'Interface back to 100%' },
    ],
  },
  {
    title: 'Menus',
    items: [
      { keys: 'Right-click', alt: 'Long-press', label: 'Open the menu for what is under the pointer' },
      { keys: 'Shift+F10', alt: 'Menu', label: 'Open the menu for what has focus' },
      { keys: 'Up', alt: 'Down', label: 'Move through the menu' },
      { keys: 'Right', alt: 'Left', label: 'Open or close a submenu' },
      { keys: 'Enter', label: 'Choose the item' },
      { keys: 'Esc', label: 'Close the menu' },
      { keys: 'Shift+Right-click', label: "Show the browser's own menu" },
    ],
  },
  {
    title: 'Sheets',
    items: [
      { keys: 'Alt+Left', alt: 'Alt+Right', label: 'Back or forward through the sheets you have viewed' },
      { keys: 'Alt+PageUp', alt: 'Alt+PageDown', label: "Previous or next tab of this table's data, results and graphs" },
    ],
  },
  {
    title: 'Navigator',
    items: [
      { keys: 'Enter', label: 'Open the sheet' },
      { keys: 'F2', label: 'Rename the sheet or folder' },
      { keys: 'Del', label: 'Delete the sheet, after asking' },
    ],
  },
  {
    title: 'Data table',
    items: [
      { keys: 'Up', alt: 'Down', label: 'Move between cells (arrow keys)' },
      { keys: 'Shift+Up', alt: 'Shift+Down', label: 'Extend the selection' },
      { keys: 'Mod+Down', alt: 'Mod+Up', label: 'Jump to the end or start of the values in a column' },
      { keys: 'PageDown', alt: 'PageUp', label: 'Move a screenful down or up' },
      { keys: 'Mod+End', alt: 'Mod+Home', label: 'Last value or first cell of the table' },
      { keys: 'Mod+F', label: 'Find in this table' },
      { keys: 'Mod+H', label: 'Find and replace in this table' },
      { keys: 'Tab', alt: 'Shift+Tab', label: 'Next or previous cell' },
      { keys: 'Enter', alt: 'F2', label: 'Edit the cell' },
      { keys: 'Esc', label: 'Cancel the edit' },
      { keys: 'Mod+C', alt: 'Mod+X', label: 'Copy or cut' },
      { keys: 'Mod+V', label: 'Paste, from a spreadsheet too' },
      { keys: 'Del', label: 'Clear the selected cells' },
      { keys: 'Mod+A', label: 'Select the whole table' },
      { keys: 'Mod+D', label: 'Fill down from the top cell' },
    ],
  },
  {
    title: 'Graphs and layouts',
    items: [
      { keys: 'Mod+Scroll', alt: 'Pinch', label: 'Zoom around the pointer' },
      { keys: 'Mod+=', alt: 'Mod+-', label: 'Zoom in or out' },
      { keys: 'Mod+0', label: 'Fit to the window' },
      { keys: 'Space+Drag', alt: 'Middle-drag', label: 'Move around a zoomed graph' },
      { keys: 'Click', label: 'Select a part of the graph; click a selected data set again for one point' },
      { keys: 'Enter', label: 'Edit the selected part in Format graph' },
      { keys: 'Tab', alt: 'Shift+Tab', label: 'Select the next or previous part of the graph' },
      { keys: 'Esc', label: 'Select one level up, then nothing' },
      { keys: 'Del', label: 'Hide the selected part on this graph (never deletes data)' },
      { keys: 'Double-click', alt: 'F2', label: 'Type in place on a title, axis title, legend entry or text' },
      { keys: 'Mod+B', alt: 'Mod+I', label: 'In a title or text: bold or italic for the selected words' },
      { keys: 'Mod+.', alt: 'Mod+,', label: 'In a title or text: superscript or subscript for the selected characters' },
      { keys: 'Up', alt: 'Shift+Up', label: 'Move the selected title, legend, axis title or text a little, or more' },
      { keys: 'Alt+Drag', label: 'Move a label without snapping back to its usual place' },
      { keys: 'Shift+Drag', label: 'Resize the graph from a corner, switching the shape lock for this drag' },
      { keys: 'Alt+Drag', label: 'Resize the graph without snapping to journal widths' },
      { keys: 'Up', alt: 'Down', label: "Step through the graph's parts when nothing movable is selected" },
      { keys: 'Mod+Shift+C', label: 'Copy the graph as a picture' },
      { keys: 'Shift+Click', label: 'Free-form layout: choose several items' },
      { keys: 'Up', alt: 'Shift+Up', label: 'Free-form layout: nudge the chosen items 1 mm, or 5 mm' },
      { keys: 'Shift+Drag', label: 'Free-form layout: resize and keep the shape' },
      { keys: 'Mod+D', alt: 'Del', label: 'Free-form layout: duplicate or remove the chosen items' },
      { keys: 'Mod+A', label: 'Free-form layout: choose every item' },
      { keys: 'Tab', alt: 'Shift+Tab', label: 'Free-form layout: step through the items' },
      { keys: 'Drag', label: 'Free-form layout: drag on the empty page to choose the items inside a box' },
      { keys: 'Alt+Drag', label: 'Free-form layout: drag copies and leave the originals in place' },
      { keys: 'Mod+G', alt: 'Mod+Shift+G', label: 'Free-form layout: group or ungroup the chosen items' },
      { keys: 'Double-click', alt: 'F2', label: 'Free-form layout: type in a text item, or open a graph' },
      { keys: 'Drag', label: 'Grid layout: drag a panel onto another to swap them' },
    ],
  },
  {
    title: 'Results',
    items: [
      { keys: 'Mod+C', label: 'Copy the selected text' },
      { keys: 'Mod+P', label: 'Print or save as PDF' },
    ],
  },
];

const MAC: Record<string, string> = { Mod: '⌘', Shift: '⇧', Alt: '⌥', Ctrl: '⌃', Del: '⌫', Enter: '↩' };
const NAMES: Record<string, string> = { Up: '↑', Down: '↓', Left: '←', Right: '→', Esc: 'Esc' };

/** "Mod+Shift+C" → ["Ctrl", "Shift", "C"], or ["⌘", "⇧", "C"] on a Mac. Words such as Right-click stay whole. */
export function keyCaps(keys: string, mac = isMacLike()): string[] {
  if (keys === '+' || keys === '?') return [keys];
  return keys.split('+').map((k) => {
    if (k === 'Mod') return mac ? '⌘' : 'Ctrl';
    if (mac && MAC[k]) return MAC[k];
    return NAMES[k] ?? k;
  });
}

/** Groups and items whose words or keys contain the query. */
export function filterShortcuts(q: string, groups = SHORTCUTS, mac = isMacLike()): ShortcutGroup[] {
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return groups;
  return groups
    .map((g) => ({
      ...g,
      items: g.items.filter((s) => {
        const caps = [s.keys, s.alt].filter((k): k is string => !!k).map((k) => keyCaps(k, mac).join('+'));
        const hay = [g.title, s.label, s.keys, s.alt ?? '', ...caps].join(' ').toLowerCase();
        return words.every((w) => hay.includes(w));
      }),
    }))
    .filter((g) => g.items.length);
}

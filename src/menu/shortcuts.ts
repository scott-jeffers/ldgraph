import { isMacLike } from './model';
import { msg, t } from '../i18n';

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
    title: msg('Everywhere'),
    items: [
      { keys: 'Mod+S', label: msg('Save the project') },
      { keys: 'Mod+Shift+S', label: msg('Save as a new file') },
      { keys: 'Mod+O', label: msg('Open a project or data file') },
      { keys: 'Mod+Z', label: msg('Undo') },
      { keys: 'Mod+Shift+Z', alt: 'Mod+Y', label: msg('Redo') },
      { keys: 'Mod+K', label: msg('Go to any table, result, graph or command by typing') },
      { keys: 'F1', label: msg('Open or close help') },
      { keys: 'Mod+/', alt: '?', label: msg('Show these shortcuts') },
      { keys: 'Mod+=', alt: 'Mod+-', label: msg('Make the interface bigger or smaller') },
      { keys: 'Mod+0', label: msg('Interface back to 100%') },
    ],
  },
  {
    title: msg('Menus'),
    items: [
      { keys: 'Right-click', alt: 'Long-press', label: msg('Open the menu for what is under the pointer') },
      { keys: 'Shift+F10', alt: 'Menu', label: msg('Open the menu for what has focus') },
      { keys: 'Up', alt: 'Down', label: msg('Move through the menu') },
      { keys: 'Right', alt: 'Left', label: msg('Open or close a submenu') },
      { keys: 'Enter', label: msg('Choose the item') },
      { keys: 'Esc', label: msg('Close the menu') },
      { keys: 'Shift+Right-click', label: msg("Show the browser's own menu") },
    ],
  },
  {
    title: msg('Sheets'),
    items: [
      { keys: 'Alt+Left', alt: 'Alt+Right', label: msg('Back or forward through the sheets you have viewed') },
      { keys: 'Alt+PageUp', alt: 'Alt+PageDown', label: msg("Previous or next tab of this table's data, results and graphs") },
    ],
  },
  {
    title: msg('Navigator'),
    items: [
      { keys: 'Enter', label: msg('Open the sheet') },
      { keys: 'F2', label: msg('Rename the sheet or folder') },
      { keys: 'Del', label: msg('Delete the sheet, after asking') },
    ],
  },
  {
    title: msg('Data table'),
    items: [
      { keys: 'Up', alt: 'Down', label: msg('Move between cells (arrow keys)') },
      { keys: 'Shift+Up', alt: 'Shift+Down', label: msg('Extend the selection') },
      { keys: 'Mod+Down', alt: 'Mod+Up', label: msg('Jump to the end or start of the values in a column') },
      { keys: 'PageDown', alt: 'PageUp', label: msg('Move a screenful down or up') },
      { keys: 'Mod+End', alt: 'Mod+Home', label: msg('Last value or first cell of the table') },
      { keys: 'Mod+F', label: msg('Find in this table') },
      { keys: 'Mod+H', label: msg('Find and replace in this table') },
      { keys: 'Tab', alt: 'Shift+Tab', label: msg('Next or previous cell') },
      { keys: 'Enter', alt: 'F2', label: msg('Edit the cell') },
      { keys: 'Esc', label: msg('Cancel the edit') },
      { keys: 'Mod+C', alt: 'Mod+X', label: msg('Copy or cut') },
      { keys: 'Mod+V', label: msg('Paste, from a spreadsheet too') },
      { keys: 'Del', label: msg('Clear the selected cells') },
      { keys: 'Mod+A', label: msg('Select the whole table') },
      { keys: 'Mod+D', label: msg('Fill down from the top cell') },
      { keys: 'Mod+R', label: msg('Fill right from the left cell') },
      { keys: 'Mod+Right', alt: 'Mod+Left', label: msg('Jump to the end or start of the values in a row') },
      { keys: 'Mod+Shift+Down', alt: 'Mod+Shift+Right', label: msg('Select to the end of the values') },
      { keys: 'Shift+Space', alt: 'Mod+Space', label: msg('Select the whole row or column') },
      { keys: 'Mod+Click', label: msg('Add separate cells to the selection') },
      { keys: 'Mod+Enter', label: msg('Put what you typed in every selected cell') },
      { keys: 'F4', label: msg('In a formula: cycle the reference through $A$1, A$1, $A1 and A1') },
      { keys: 'Mod+Shift+V', label: msg('Paste values only') },
      { keys: 'Mod+Shift+!', alt: 'Mod+Shift+%', label: msg('Show numbers with 2 decimals, or as percent') },
      { keys: 'Mod+Shift+^', alt: 'Mod+Shift+~', label: msg('Show numbers in scientific or general format') },
      { keys: 'Mod+;', alt: 'Mod+Shift+;', label: msg("Today's date, or the time") },
      { keys: 'Tab', label: msg('In a formula: take the function the hint offers') },
      { keys: 'Mod+G', label: msg('Go to a cell, range, row or title') },
    ],
  },
  {
    title: msg('Graphs and layouts'),
    items: [
      { keys: 'Mod+Scroll', alt: 'Pinch', label: msg('Zoom around the pointer') },
      { keys: 'Mod+=', alt: 'Mod+-', label: msg('Zoom in or out') },
      { keys: 'Mod+0', label: msg('Fit to the window') },
      { keys: 'Space+Drag', alt: 'Middle-drag', label: msg('Move around a zoomed graph') },
      { keys: 'Click', label: msg('Select a part of the graph; click a selected data set again for one point') },
      { keys: 'Enter', label: msg('Edit the selected part in Format graph') },
      { keys: 'Tab', alt: 'Shift+Tab', label: msg('Select the next or previous part of the graph') },
      { keys: 'Esc', label: msg('Select one level up, then nothing') },
      { keys: 'Del', label: msg('Hide the selected part on this graph (never deletes data)') },
      { keys: 'Double-click', alt: 'F2', label: msg('Type in place on a title, axis title, legend entry or text') },
      { keys: 'Mod+B', alt: 'Mod+I', label: msg('In a title or text: bold or italic for the selected words') },
      { keys: 'Mod+.', alt: 'Mod+,', label: msg('In a title or text: superscript or subscript for the selected characters') },
      { keys: 'Up', alt: 'Shift+Up', label: msg('Move the selected title, legend, axis title or text a little, or more') },
      { keys: 'Alt+Drag', label: msg('Move a label without snapping back to its usual place') },
      { keys: 'Shift+Drag', label: msg('Resize the graph from a corner, switching the shape lock for this drag') },
      { keys: 'Alt+Drag', label: msg('Resize the graph without snapping to journal widths') },
      { keys: 'Up', alt: 'Down', label: msg("Step through the graph's parts when nothing movable is selected") },
      { keys: 'Mod+Shift+C', label: msg('Copy the graph as a picture') },
      { keys: 'Shift+Click', label: msg('Free-form layout: choose several items') },
      { keys: 'Up', alt: 'Shift+Up', label: msg('Free-form layout: nudge the chosen items 1 mm, or 5 mm') },
      { keys: 'Shift+Drag', label: msg('Free-form layout: resize and keep the shape') },
      { keys: 'Mod+D', alt: 'Del', label: msg('Free-form layout: duplicate or remove the chosen items') },
      { keys: 'Mod+A', label: msg('Free-form layout: choose every item') },
      { keys: 'Tab', alt: 'Shift+Tab', label: msg('Free-form layout: step through the items') },
      { keys: 'Drag', label: msg('Free-form layout: drag on the empty page to choose the items inside a box') },
      { keys: 'Alt+Drag', label: msg('Free-form layout: drag copies and leave the originals in place') },
      { keys: 'Mod+G', alt: 'Mod+Shift+G', label: msg('Free-form layout: group or ungroup the chosen items') },
      { keys: 'Double-click', alt: 'F2', label: msg('Free-form layout: type in a text item, or open a graph') },
      { keys: 'Drag', label: msg('Grid layout: drag a panel onto another to swap them') },
    ],
  },
  {
    title: msg('Results'),
    items: [
      { keys: 'Mod+C', label: msg('Copy the selected text') },
      { keys: 'Mod+P', label: msg('Print or save as PDF') },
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
        // Matches the English words and the interface language's, so either finds a shortcut.
        const hay = [g.title, t(g.title), s.label, t(s.label), s.keys, s.alt ?? '', ...caps].join(' ').toLowerCase();
        return words.every((w) => hay.includes(w));
      }),
    }))
    .filter((g) => g.items.length);
}

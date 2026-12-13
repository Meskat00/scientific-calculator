/**
 * The LineI expression editor: a list of
 * input tokens (key-function ids, one per key) and a cursor between them.
 * Insert and overwrite modes, DEL, cursor wrap and the byte budget.
 * Pure: every operation returns a new editor.
 */

export interface LineEditor {
  readonly tokens: readonly string[];
  /** Cursor position: the number of tokens before it, 0 to tokens.length. */
  readonly cursor: number;
  /** Overwrite mode (SHIFT DEL toggles it in LineI). */
  readonly overwrite: boolean;
  /** MathI: SHIFT DEL was pressed, so the next template wraps what is right of the cursor. */
  readonly wrap?: boolean;
}

export const EMPTY_LINE: LineEditor = { tokens: [], cursor: 0, overwrite: false };

/** Input capacity in bytes, and the remainder at which the cursor becomes a block. */
export const INPUT_BYTES = 99;
export const LOW_BYTES = 10;

/** Bytes one token costs. Every key-press token costs 1 for now. */
/** Template separators and ends are free; their opening marker carries the template's cost. */
export const tokenBytes = (t: string): number => (t === 'sep' || t === 'end' ? 0 : 1);
export const bytesUsed = (tokens: readonly string[]): number => tokens.reduce((n, t) => n + tokenBytes(t), 0);

export const editorOf = (tokens: readonly string[], cursor: number = tokens.length): LineEditor => ({
  tokens,
  cursor: cursor < 0 ? 0 : cursor > tokens.length ? tokens.length : cursor,
  overwrite: false,
});

/** Insert tokens at the cursor (overwrite replaces as many). Too large an insert does nothing. */
export function insert(e: LineEditor, toks: readonly string[]): LineEditor {
  const replaced = e.overwrite ? e.tokens.slice(e.cursor, e.cursor + toks.length) : [];
  if (bytesUsed(e.tokens) - bytesUsed(replaced) + bytesUsed(toks) > INPUT_BYTES) return e;
  const tokens = [...e.tokens.slice(0, e.cursor), ...toks, ...e.tokens.slice(e.cursor + replaced.length)];
  return { ...e, tokens, cursor: e.cursor + toks.length };
}

/** DEL: in insert mode the token left of the cursor, in overwrite mode the one at it. */
export function del(e: LineEditor): LineEditor {
  if (e.overwrite && e.cursor < e.tokens.length) {
    return { ...e, tokens: [...e.tokens.slice(0, e.cursor), ...e.tokens.slice(e.cursor + 1)] };
  }
  if (e.cursor === 0) return e;
  return { ...e, tokens: [...e.tokens.slice(0, e.cursor - 1), ...e.tokens.slice(e.cursor)], cursor: e.cursor - 1 };
}

/** ◀: one token left; from the start it wraps to the end. */
export const moveLeft = (e: LineEditor): LineEditor => ({ ...e, cursor: e.cursor === 0 ? e.tokens.length : e.cursor - 1 });
/** ▶: one token right; from the end it wraps to the start. */
export const moveRight = (e: LineEditor): LineEditor => ({ ...e, cursor: e.cursor >= e.tokens.length ? 0 : e.cursor + 1 });

export const toggleInsert = (e: LineEditor): LineEditor => ({ ...e, overwrite: !e.overwrite });

export type CursorShape = 'bar' | 'underline' | 'block';

/** Bar in insert mode, underline in overwrite mode, block when 10 or fewer bytes remain. */
export function cursorShape(e: LineEditor): CursorShape {
  if (INPUT_BYTES - bytesUsed(e.tokens) <= LOW_BYTES) return 'block';
  return e.overwrite ? 'underline' : 'bar';
}

/**
 * Calculator errors. Each carries the token
 * position the error screen's Goto returns to, or null when there is none.
 */
export type ErrorKind =
  | 'Math' | 'Stack' | 'Syntax' | 'Argument' | 'Dimension' | 'Variable'
  | 'CantSolve' | 'Range' | 'TimeOut' | 'Circular' | 'Memory' | 'NotSupported' | 'NotSupportedV3';

/** Titles exactly as shown on screen. */
export const ERROR_TITLE: Readonly<Record<ErrorKind, string>> = {
  Math: 'Math ERROR',
  Stack: 'Stack ERROR',
  Syntax: 'Syntax ERROR',
  Argument: 'Argument ERROR',
  Dimension: 'Dimension ERROR',
  Variable: 'Variable ERROR',
  CantSolve: "Can't Solve",
  Range: 'Range ERROR',
  TimeOut: 'Time Out',
  Circular: 'Circular ERROR',
  Memory: 'Memory ERROR',
  NotSupported: 'Not Supported',
  NotSupportedV3: 'Not Supported (Version 3)',
};

export class CalcError extends Error {
  constructor(
    readonly kind: ErrorKind,
    /** Token index of the fault, for Goto; null when unknown. */
    readonly pos: number | null = null,
  ) {
    super(ERROR_TITLE[kind]);
    this.name = 'CalcError';
  }
}

/** A function the parser knows but whose maths arrives in a later milestone. */
export class NotYetError extends Error {
  constructor(
    readonly fn: string,
    readonly milestone: number,
  ) {
    super(`${fn} arrives in milestone ${milestone}`);
    this.name = 'NotYetError';
  }
}

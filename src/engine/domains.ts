/**
 * Shared plumbing for the apps whose values are not plain real numbers
 * (Complex, Base-N, Matrix, Vector). Each app evaluates the parse tree in its
 * own value domain and hands nodes whose operands all turned out real back to
 * the real evaluator, so every Calculate function keeps working there.
 */
import type { Node } from '../parser/parser';
import { evaluate, type Env } from './evaluate';
import type { Num } from './number';

/** A node's operands, in order. */
export function childrenOf(node: Node): readonly Node[] {
  switch (node.t) {
    case 'call': return node.args;
    case 'frac': return node.parts;
    case 'bin': return [node.left, node.right];
    case 'post':
    case 'neg': return [node.arg];
    default: return [];
  }
}

/** The same node with its operands replaced, in order. */
export function withChildren(node: Node, kids: readonly Node[]): Node {
  const k = (i: number): Node => kids[i] as Node;
  switch (node.t) {
    case 'call': return { ...node, args: kids };
    case 'frac': return { ...node, parts: kids };
    case 'bin': return { ...node, left: k(0), right: k(1) };
    case 'post':
    case 'neg': return { ...node, arg: k(0) };
    default: return node;
  }
}

/**
 * Evaluate a node with the real evaluator, its operands already worked out
 * as the real numbers `values`. Each operand becomes a hidden variable, so
 * errors keep the node's own position.
 */
export function realApply(node: Node, values: readonly Num[], env: Env): Num {
  const names = values.map((_, i) => `§${i}`);
  const kids: Node[] = names.map((n) => ({ t: 'atom', id: `var.${n}`, pos: node.pos }));
  const vars = { ...env.vars, ...Object.fromEntries(names.map((n, i) => [n, values[i] as Num])) };
  return evaluate(withChildren(node, kids), { ...env, vars });
}

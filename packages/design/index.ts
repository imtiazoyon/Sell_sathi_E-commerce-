// Single typed design token source; do not independently duplicate values in components.
import source from '../../design/tokens.json';
export const tokens=source;
export const color=tokens.colors;
export const space=tokens.spacing;
export const radius=tokens.radius;
export const type=tokens.type;
export const size=tokens.mobile;
export type VisualState='loading'|'empty'|'error'|'ready';
export const visualState=(value:unknown): VisualState=>value==='loading'||value==='empty'||value==='error'?value:'ready';

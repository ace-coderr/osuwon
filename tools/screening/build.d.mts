export interface Line { name: string; list: string; entry: string; kind: string; type: string; programme: string; designated: string }
export function ofac(primary: string, alternates: string, list: string): Line[];
export function uk(text: string): { entries: Line[]; date: string };
export function index(lines: Line[]): string[];
export function changed(shards: string[], stored?: string[]): { key: string; value: string }[];
export function csv(text: string): Generator<string[]>;

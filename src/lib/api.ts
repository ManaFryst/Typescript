import { invoke } from "@tauri-apps/api/core";
export interface Meta {
  path: string;
  tags: string[];
  links: string[];
}
export interface Catalog {
  id: string;
  name: string;
  notes: Meta[];
  folders: string[];
  skipped: number;
}
export interface Document {
  body: string;
  revision: string;
}
interface Operations {
  list: [{}, Catalog];
  search: [{ query: string }, string[]];
  read: [{ path: string }, Document];
  save: [{ path: string; body: string; expected: string }, string];
  importNote: [{path:string;body:string},string];
  create: [{ path: string; body: string }, string];
  folder: [{ path: string }, null];
  rename: [{ path: string; to: string; expected: string }, string];
  trash: [{ path: string; expected: string }, null];
  trashList: [{}, string[]];
  restore: [{ path: string }, string];
  import: [{ folder: boolean }, number];
  export: [{ path: string | null }, null];
  image: [{ path: string }, string];
  external: [{ url: string }, null];
}
export function openVault(choose: boolean) {
  return invoke<Catalog | null>("open_vault", { choose });
}
export function command<K extends keyof Operations>(
  id: string,
  op: K,
  args: Operations[K][0],
) {
  return invoke<Operations[K][1]>("vault_command", {
    id,
    request: { op, ...args },
  });
}

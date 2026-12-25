// shared paths for the tests: project root and a throwaway output dir
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
export const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
export const APP = ROOT + '/app'; // what the server hands out
export const OUT = tmpdir() + '/tunatoast-tests/';
mkdirSync(OUT, { recursive: true });

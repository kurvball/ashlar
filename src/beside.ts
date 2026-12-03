import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXTENSION = extname(fileURLToPath(import.meta.url));

export const besideModule = (path: string, from: string): string =>
  fileURLToPath(new URL(`${path}${EXTENSION}`, from));

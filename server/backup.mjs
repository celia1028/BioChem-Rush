import { DatabaseSync, backup } from 'node:sqlite';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
const source = process.env.DATABASE_PATH || path.resolve('runtime/biochem.sqlite');
const folder = path.resolve(process.argv[2] || 'backups');
await mkdir(folder, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(source, { open: true, readOnly: true });
const target = path.join(folder, `biochem-${new Date().toISOString().replace(/[:.]/g,'-')}.sqlite`);
try { await backup(db, target); console.log(target); } finally { db.close(); }

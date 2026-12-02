import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { readFile, realpath, stat } from 'node:fs/promises';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const derive = promisify(scrypt);
const TTL = 30 * 24 * 3600;
const COOKIE = 'biochem_session';
const hash = value => createHash('sha256').update(value).digest('hex');
const passwordOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

export function createApplication({ database = ':memory:', staticDirectory, origin, production = false, clock = Date.now } = {}) {
  if (!staticDirectory || !origin) throw new Error('staticDirectory and origin are required');
  const expectedOrigin = new URL(origin).origin;
  if (production && !expectedOrigin.startsWith('https://')) throw new Error('Production APP_ORIGIN must use HTTPS');
  if (database !== ':memory:') mkdirSync(path.dirname(database), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(database, { timeout: 5000 });
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > 1) throw new Error('Database schema is newer than this application');
  if (version === 0) db.exec(readFileSync(fileURLToPath(new URL('./schema.sql', import.meta.url)), 'utf8'));
  const limits = new Map();
  let hashing = 0;

  function limit(key, maximum, windowMs) {
    const now = clock();
    if (limits.size > 5000) for (const [k,v] of limits) if (v.until <= now) limits.delete(k);
    if (limits.size > 10000 && !limits.has(key)) throw Object.assign(new Error('请求较多，请稍后重试。'), { status: 429 });
    const entry = limits.get(key);
    if (!entry || entry.until <= now) { limits.set(key, { count: 1, until: now + windowMs }); return; }
    if (++entry.count > maximum) throw Object.assign(new Error('尝试次数较多，请稍后再试。'), { status: 429 });
  }
  async function keyFor(password, salt) {
    if (hashing >= 4) throw Object.assign(new Error('登录服务繁忙，请稍后重试。'), { status: 429 });
    hashing++;
    try { return await derive(password, Buffer.from(salt, 'hex'), 64, passwordOptions); }
    finally { hashing--; }
  }
  function reply(res, status, data, extra = {}) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
    res.end(JSON.stringify(data));
  }
  function cookie(value, age = TTL) {
    return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${expectedOrigin.startsWith('https://') ? '; Secure' : ''}`;
  }
  function userFor(req) {
    const token = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
    return db.prepare('SELECT users.id, users.username FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = ? AND sessions.expires_at > ?').get(hash(token), Math.floor(clock() / 1000)) || null;
  }
  function requireUser(req) {
    const user = userFor(req);
    if (!user) throw Object.assign(new Error('请先登录。'), { status: 401 });
    return user;
  }
  async function body(req, maximum = 8192) {
    if (!(req.headers['content-type'] || '').startsWith('application/json')) throw Object.assign(new Error('请求需要 JSON 格式。'), { status: 415 });
    if (Number(req.headers['content-length'] || 0) > maximum) throw Object.assign(new Error('提交的数据过大。'), { status: 413 });
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > maximum) throw Object.assign(new Error('提交的数据过大。'), { status: 413 });
      chunks.push(chunk);
    }
    try {
      const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
      return value;
    } catch { throw Object.assign(new Error('无法读取提交的数据。'), { status: 400 }); }
  }
  function createSession(user, res) {
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Math.floor(clock() / 1000));
    const token = randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)').run(hash(token), user.id, Math.floor(clock() / 1000) + TTL);
    reply(res, 200, { user: { id: user.id, username: user.username } }, { 'Set-Cookie': cookie(token) });
  }
  async function api(req, res, url) {
    const route = url.pathname;
    if (!['GET','POST','PUT'].includes(req.method)) return reply(res, 405, { error: '不支持这个请求方法。' });
    if (req.method !== 'GET' && req.headers.origin !== expectedOrigin) return reply(res, 403, { error: '请从游戏页面提交此操作。' });
    if (route === '/api/health' && req.method === 'GET') return reply(res, 200, { ok: true });
    if (route === '/api/me' && req.method === 'GET') return reply(res, 200, { user: userFor(req) });
    if ((route === '/api/register' || route === '/api/login') && req.method === 'POST') {
      // Only a locally trusted reverse proxy may supply the connecting address.
      const client = production ? (req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',').at(-1).trim() : req.socket.remoteAddress;
      limit(`auth:${client}`, 60, 15 * 60 * 1000);
      const input = await body(req);
      const username = typeof input.username === 'string' ? input.username.trim().toLowerCase() : '';
      const password = typeof input.password === 'string' ? input.password : '';
      if (!/^[a-z0-9_-]{3,24}$/.test(username) || password.length < 10 || password.length > 128) return reply(res, 400, { error: '用户名需为 3–24 位字母、数字、下划线或短横线，密码需为 10–128 位。' });
      limit(`name:${hash(username)}`, 20, 15 * 60 * 1000);
      if (route === '/api/register') {
        limit(`register:${client}`, 200, 24 * 3600 * 1000);
        const salt = randomBytes(16).toString('hex');
        const key = await keyFor(password, salt);
        const user = { id: randomUUID(), username };
        try {
          db.prepare('INSERT INTO users (id,username,password_hash,password_salt,created_at) VALUES (?,?,?,?,?)').run(user.id, username, key.toString('hex'), salt, new Date(clock()).toISOString());
        } catch (error) {
          if (error.code?.startsWith('ERR_SQLITE') && db.prepare('SELECT id FROM users WHERE username = ?').get(username)) return reply(res, 409, { error: '这个用户名已被使用，请换一个。' });
          throw error;
        }
        return createSession(user, res);
      }
      const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
      const key = await keyFor(password, user?.password_salt || '00'.repeat(16));
      const target = user ? Buffer.from(user.password_hash, 'hex') : Buffer.alloc(64);
      if (!timingSafeEqual(key, target) || !user) return reply(res, 401, { error: '用户名或密码不正确。' });
      return createSession(user, res);
    }
    if (route === '/api/logout' && req.method === 'POST') {
      const token = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
      if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash(token));
      return reply(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
    }
    if (route === '/api/save' && req.method === 'GET') {
      const user = requireUser(req);
      const saved = db.prepare('SELECT data,revision,updated_at FROM saves WHERE user_id = ?').get(user.id);
      return reply(res, 200, saved ? { userId:user.id, data: JSON.parse(saved.data), revision: saved.revision, updatedAt: saved.updated_at } : { userId:user.id, data: null, revision: 0, updatedAt: null });
    }
    if (route === '/api/save' && req.method === 'PUT') {
      const user = requireUser(req);
      limit(`save:${user.id}`, 120, 60 * 1000);
      const input = await body(req, 2 * 1024 * 1024);
      if (input.userId !== user.id) return reply(res, 401, { error:'账号已在其他页面切换，请刷新页面后重试。', code:'ACCOUNT_CHANGED' });
      if (!Number.isSafeInteger(input.revision) || input.revision < 0 || !input.data || input.data.version !== 1 || typeof input.data !== 'object' || Array.isArray(input.data)) return reply(res, 400, { error: '存档格式不正确，请更新游戏页面后再试。' });
      const data = JSON.stringify(input.data);
      const updatedAt = new Date(clock()).toISOString();
      db.exec('BEGIN IMMEDIATE');
      try {
        const saved = db.prepare('SELECT revision,updated_at FROM saves WHERE user_id = ?').get(user.id);
        if ((saved?.revision || 0) !== input.revision) {
          db.exec('ROLLBACK');
          return reply(res, 409, { error: '另一台设备已更新存档，请选择要保留的进度。', revision: saved?.revision || 0, updatedAt: saved?.updated_at });
        }
        const revision = input.revision + 1;
        db.prepare('INSERT INTO saves (user_id,revision,data,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision,data=excluded.data,updated_at=excluded.updated_at').run(user.id, revision, data, updatedAt);
        db.exec('COMMIT');
        return reply(res, 200, { revision, updatedAt });
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    }
    return reply(res, 404, { error: '接口不存在。' });
  }
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, expectedOrigin);
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      if (!['GET','HEAD'].includes(req.method)) return reply(res, 405, { error: '不支持这个请求方法。' });
      let pathname;
      try { pathname = decodeURIComponent(url.pathname); } catch { return reply(res, 400, { error: '地址格式不正确。' }); }
      const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
      const file = path.resolve(staticDirectory, relative);
      const root = await realpath(staticDirectory);
      let actual;
      try { actual = await realpath(file); } catch { return reply(res, 404, { error: '页面不存在。' }); }
      if (!actual.startsWith(root + path.sep) || relative.split('/').some(part => part.startsWith('.')) || !mime[path.extname(actual)]) return reply(res, 404, { error: '页面不存在。' });
      if (!(await stat(actual)).isFile()) return reply(res, 404, { error: '页面不存在。' });
      const bytes = await readFile(actual);
      res.writeHead(200, { 'Content-Type': mime[path.extname(actual)], 'Content-Length': bytes.length, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin', 'Cache-Control': 'no-cache', 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'" });
      res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch (error) {
      if (!res.headersSent) reply(res, error.status || 500, { error: error.status ? error.message : '服务暂时不可用，请稍后重试。' });
      else res.end();
      if (!error.status) console.error('Request failed:', error.code || error.name);
    }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  return { server, database: db, close: () => new Promise(resolve => { server.close(() => { db.close(); resolve(); }); server.closeAllConnections(); }) };
}

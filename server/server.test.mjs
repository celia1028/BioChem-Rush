import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApplication } from './app.mjs';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

test('accounts isolate saves, reject stale writes, and survive application restart', async () => {
  const folder = await mkdtemp(path.join(tmpdir(),'biochem-test-'));
  const publicDir = path.join(folder,'public');
  await mkdir(publicDir);
  await writeFile(path.join(publicDir,'index.html'),'<h1>BioChem Rush</h1>');
  await writeFile(path.join(folder,'private.js'),'not public');
  let now = Date.now();
  let app;
  let base;
  const cookieOwners = new Map();
  const start = async () => {
    app = createApplication({ database: path.join(folder,'db.sqlite'), staticDirectory: publicDir, origin: 'http://localhost:4180', clock: () => now });
    await new Promise(resolve => app.server.listen(0,'127.0.0.1',resolve));
    base = `http://127.0.0.1:${app.server.address().port}`;
  };
  const call = async (route, { method='GET', cookie, data, origin='http://localhost:4180' } = {}) => {
    if (method === 'PUT' && data && !data.userId) data = { ...data, userId:cookieOwners.get(cookie) };
    const res = await fetch(base+route,{ method, headers: { ...(cookie?{Cookie:cookie}:{}), ...(data?{'Content-Type':'application/json'}:{}), Origin:origin }, ...(data?{body:JSON.stringify(data)}:{}) });
    const result = { status:res.status, body:await res.json(), cookie:res.headers.get('set-cookie')?.split(';')[0], fullCookie:res.headers.get('set-cookie') };
    if(result.cookie && result.body.user) cookieOwners.set(result.cookie,result.body.user.id);
    return result;
  };
  try {
    await start();
    assert.equal((await fetch(base+'/')).status,200);
    assert.equal((await fetch(base+'/../private.js')).status,404);
    assert.equal((await fetch(base+'/%2e%2e%2fprivate.js')).status,404);
    assert.equal((await call('/api/save')).status,401);
    assert.equal((await call('/api/register',{method:'POST',data:{username:'user-a',password:'long-password-a'},origin:'https://elsewhere.example'})).status,403);
    const a=await call('/api/register',{method:'POST',data:{username:'user-a',password:'long-password-a'}});
    assert.equal(a.status,200);
    assert.match(a.fullCookie,/HttpOnly/);
    assert.match(a.fullCookie,/SameSite=Lax/);
    assert.equal((await call('/api/register',{method:'POST',data:{username:'USER-A',password:'long-password-a'}})).status,409);
    const b=await call('/api/register',{method:'POST',data:{username:'user-b',password:'long-password-b'}});
    assert.equal(b.status,200);
    const data={version:1,campaign:{level:4},free:{favorites:['example-question']}};
    const save=await call('/api/save',{method:'PUT',cookie:a.cookie,data:{revision:0,data}});
    assert.equal(save.status,200);
    assert.equal(save.body.revision,1);
    assert.equal((await call('/api/save',{method:'PUT',cookie:a.cookie,data:{revision:0,data:{...data,campaign:{level:1}}}})).status,409);
    assert.deepEqual((await call('/api/save',{cookie:a.cookie})).body.data,data);
    assert.equal((await call('/api/save',{cookie:b.cookie})).body.data,null);
    assert.equal((await call('/api/save',{method:'PUT',cookie:b.cookie,data:{userId:a.body.user.id,revision:0,data}})).status,401);
    assert.equal((await call('/api/save',{method:'PUT',cookie:b.cookie,data:{revision:1,data}})).status,409);
    assert.equal((await call('/api/save',{method:'PUT',cookie:a.cookie,data:{revision:1,data:{version:2}}})).status,400);
    assert.equal((await call('/api/save',{method:'PUT',cookie:a.cookie,data:{revision:1,data:{version:1,oversized:'x'.repeat(2*1024*1024)}}})).status,413);
    const row=app.database.prepare('SELECT * FROM users WHERE username=?').get('user-a');
    assert.notEqual(row.password_hash,'long-password-a');
    assert.equal(row.password_salt.length,32);
    const sessionRow=app.database.prepare('SELECT token_hash FROM sessions WHERE user_id=?').get(row.id);
    assert.notEqual(sessionRow.token_hash,a.cookie.split('=')[1]);
    assert.equal((await call('/api/login',{method:'POST',data:{username:'user-a',password:'wrong-password'}})).status,401);
    assert.equal((await call('/api/login',{method:'POST',data:{username:"' OR 1=1 --",password:'wrong-password'}})).status,400);
    const backup=spawnSync(process.execPath,['server/backup.mjs',path.join(folder,'backups')],{encoding:'utf8',env:{...process.env,DATABASE_PATH:path.join(folder,'db.sqlite')}});
    assert.equal(backup.status,0,backup.stderr);
    const recovered=new DatabaseSync(backup.stdout.trim(),{readOnly:true});
    assert.deepEqual(JSON.parse(recovered.prepare('SELECT data FROM saves WHERE user_id=?').get(a.body.user.id).data),data,'online backup must preserve committed progress');
    recovered.close();
    await app.close();
    await start();
    assert.deepEqual((await call('/api/save',{cookie:a.cookie})).body.data,data);
    const login=await call('/api/login',{method:'POST',data:{username:'USER-A',password:'long-password-a'}});
    assert.equal(login.status,200);
    assert.equal((await call('/api/logout',{method:'POST',cookie:login.cookie})).status,200);
    assert.equal((await call('/api/save',{cookie:login.cookie})).status,401);
    now+=31*24*3600*1000;
    assert.equal((await call('/api/save',{cookie:a.cookie})).status,401);
  } finally { if(app) await app.close(); await rm(folder,{recursive:true,force:true}); }
});

test('production requires HTTPS, sets secure cookies, and throttles repeated login attempts',async()=>{
  const folder=await mkdtemp(path.join(tmpdir(),'biochem-prod-'));
  assert.throws(()=>createApplication({staticDirectory:folder,origin:'http://example.com',production:true}),/HTTPS/);
  const app=createApplication({staticDirectory:folder,origin:'https://game.example.com',production:true});
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${app.server.address().port}`;
  try{
    const register=await fetch(base+'/api/register',{method:'POST',headers:{Origin:'https://game.example.com','Content-Type':'application/json'},body:JSON.stringify({username:'secure-user',password:'a-long-safe-password'})});
    assert.equal(register.status,200);
    assert.match(register.headers.get('set-cookie'),/; Secure/);
    for(let i=0;i<20;i++) await fetch(base+'/api/login',{method:'POST',headers:{Origin:'https://game.example.com','Content-Type':'application/json'},body:JSON.stringify({username:'secure-user',password:'wrong-password'})});
    const blocked=await fetch(base+'/api/login',{method:'POST',headers:{Origin:'https://game.example.com','Content-Type':'application/json'},body:JSON.stringify({username:'secure-user',password:'wrong-password'})});
    assert.equal(blocked.status,429);
  }finally{await app.close();await rm(folder,{recursive:true,force:true});}
});

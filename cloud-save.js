(function () {
  'use strict';
  if (window.BIOCHEM_PREVIEW || !window.BIOCHEM_BALANCE) return;
  const $ = id => document.getElementById(id);
  const guestKey = 'biochem-rush.progress.v1.guest';
  const localKey = id => id ? `biochem-rush.progress.v1.user.${id}` : guestKey;
  let user = null, cache = null, revision = 0, ready = false, suspended = false;
  let applying = false, inFlight = false, timer = null, registration = false, generation = 0;
  let seenStory = !window.StoryIntro.shouldPlay();
  let last = '', localAvailable = true;
  const freshCampaign = ProgressCodec.encodeCampaign(state);
  const initialGuest = snapshot();
  const emptyFree = { favorites: [], wrongbook: [], session: null };

  function snapshot() {
    return { version: 1, campaign: ProgressCodec.encodeCampaign(state), wrongbook: JSON.parse(JSON.stringify(wrongbook)), free: window.BioChemFreeProgress.snapshot(), storySeen: seenStory };
  }
  function read(key) {
    try { const value = JSON.parse(localStorage.getItem(key) || 'null'); return value && value.data?.version === 1 ? value : null; }
    catch { return null; }
  }
  function write() {
    try { localStorage.setItem(localKey(user?.id), JSON.stringify(cache)); localAvailable = true; }
    catch { localAvailable = false; }
  }
  function status(message) { $('cloud-status').textContent = message; }
  function describe() {
    $('account-name').textContent = user?.username || '游客';
    $('account-signed-in').hidden = !user;
    $('account-signed-out').hidden = Boolean(user);
    $('account-description').textContent = user ? `当前账号：${user.username}` : '';
  }
  function restore(data) {
    if (!data || data.version !== 1 || !Array.isArray(data.wrongbook)) throw new Error('存档格式不正确，原有记录已保留。');
    const campaign = ProgressCodec.decodeCampaign(data.campaign, balance, window.BIOCHEM_QUESTION_BANK, QuizEngine);
    window.BioChemFreeProgress.validate(data.free);
    applying = true;
    try {
      Object.assign(state, campaign);
      const questions = new Map(Object.values(window.BIOCHEM_QUESTION_BANK).flat().map(q => [q.id,q]));
      wrongbook = WrongbookData.dedupe(data.wrongbook.filter(q => q && questions.has(q.id) && Array.isArray(q.selected)).map(q => ({ ...q, ...questions.get(q.id), selected: q.selected })));
      window.BioChemFreeProgress.restore(data.free);
      seenStory = Boolean(data.storySeen);
      for (const selector of ['.game','#study-page','#wrongbook-page','#story-scene','#free-select-page','#free-library-page','#free-quiz-page']) document.querySelector(selector)?.setAttribute('hidden','');
      $('start-page').hidden = false;
      if (document.querySelector('.page-caption')) document.querySelector('.page-caption').hidden = true;
      $('replay-story').hidden = !seenStory;
      render();
      last = JSON.stringify(snapshot());
    } finally { applying = false; }
  }
  async function request(route, options = {}) {
    let response;
    try { response = await fetch(route, { credentials:'same-origin', signal:AbortSignal.timeout(8000), ...options, headers:{ 'Content-Type':'application/json', ...options.headers } }); }
    catch { throw new Error('暂时无法连接云端，进度已留在本机，请稍后重试。'); }
    let result;
    try { result = await response.json(); } catch { throw new Error('当前访问方式未提供账号服务，可以继续游客体验。'); }
    if (!response.ok) throw Object.assign(new Error(result.error || '操作未完成，请稍后重试。'), { status:response.status, code:result.code });
    return result;
  }
  function changed() {
    $('account-open').disabled = state.storyActive || !ready;
    if (!ready || applying || state.storyActive) return;
    const data = snapshot(), encoded = JSON.stringify(data);
    if (encoded === last) return;
    last = encoded;
    cache = { data, revision, dirty:Boolean(user), updatedAt:new Date().toISOString() };
    write();
    if (!user) status(localAvailable ? '游客进度已保存在此浏览器' : '浏览器存储不可用，请登录以保存进度');
    else if (suspended) status('存档有冲突，请在账号窗口中处理');
    else { status('已保存在本机，等待云端同步'); clearTimeout(timer); timer = setTimeout(flush, 900); }
  }
  function conflict() {
    suspended = true;
    status('存档有冲突，自动同步已暂停');
    if (!$('save-conflict-dialog').open) $('save-conflict-dialog').showModal();
  }
  async function flush() {
    if (!user || !cache?.dirty || inFlight || suspended) return;
    const account = user.id, token = generation, outgoing = cache.data;
    inFlight = true;
    try {
      const body = JSON.stringify({ userId:account, revision, data:outgoing });
      const result = await request('/api/save',{ method:'PUT', body, keepalive:new TextEncoder().encode(body).length < 60000 });
      if (token !== generation) return;
      revision = result.revision;
      cache.revision = revision;
      cache.dirty = JSON.stringify(cache.data) !== JSON.stringify(outgoing);
      cache.updatedAt = result.updatedAt;
      write();
      status(cache.dirty ? '还有新进度等待同步' : `已同步到云端 · ${new Date(result.updatedAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})}`);
    } catch (error) {
      if (token !== generation) return;
      if (error.status === 409 && error.code !== 'ACCOUNT_CHANGED') conflict();
      else status(error.message);
    } finally {
      inFlight = false;
      if (user?.id === account && cache?.dirty && !suspended) { clearTimeout(timer); timer = setTimeout(flush, 15000); }
    }
  }
  async function remoteFor(account) {
    const remote = await request('/api/save');
    if (remote.userId !== account.id) throw new Error('账号已在其他页面切换，请刷新页面后重试。');
    return remote;
  }
  async function loadAccount(account, carryGuest = null) {
    const remote = await remoteFor(account);
    const saved = read(localKey(account.id));
    user = account;
    generation++;
    suspended = false;
    revision = remote.revision;
    describe();
    if (carryGuest && !remote.data) cache = { data:carryGuest, revision:0, dirty:true };
    else if (saved?.dirty) {
      cache = saved;
      if (saved.revision !== remote.revision) { revision = saved.revision; restore(saved.data); conflict(); return; }
    } else cache = { data:remote.data || saved?.data || { version:1,campaign:freshCampaign,wrongbook:[],free:emptyFree,storySeen:false }, revision, dirty:!remote.data };
    restore(cache.data);
    write();
    if (cache.dirty) await flush();
    else status('已读取云端进度');
  }
  function mode(register) {
    registration = register;
    $('account-login-tab').setAttribute('aria-pressed',String(!register));
    $('account-register-tab').setAttribute('aria-pressed',String(register));
    $('account-confirm-label').hidden = !register;
    $('account-confirm').required = register;
    $('account-register-note').hidden = !register;
    $('account-password').autocomplete = register ? 'new-password' : 'current-password';
    $('account-submit').textContent = register ? '注册并保存当前进度' : '登录并读取存档';
    $('account-error').textContent = '';
  }
  async function authenticate(event) {
    event.preventDefault();
    if (registration && $('account-password').value !== $('account-confirm').value) { $('account-error').textContent='两次密码不一致。'; return; }
    const carried = snapshot();
    changed();
    $('account-submit').disabled = true;
    $('account-error').textContent = registration ? '正在创建账号…' : '正在读取存档…';
    ready = false;
    try {
      const result = await request(registration ? '/api/register' : '/api/login',{ method:'POST', body:JSON.stringify({ username:$('account-username').value, password:$('account-password').value }) });
      await loadAccount(result.user, registration ? carried : null);
      $('account-form').reset();
      $('account-error').textContent='';
      $('account-dialog').close();
    } catch(error) { $('account-error').textContent=error.message; }
    finally { ready=true; $('account-submit').disabled=false; $('account-open').disabled=false; }
  }
  async function resolveConflict(useLocal) {
    $('save-conflict-error').textContent='正在读取最新存档…';
    const buttons=[...$('save-conflict-dialog').querySelectorAll('button')];
    buttons.forEach(b=>b.disabled=true);
    try {
      const remote=await remoteFor(user);
      // Keep a recovery copy before either explicit replacement.
      try { localStorage.setItem(`${localKey(user.id)}.before-conflict`,JSON.stringify(cache)); } catch {}
      revision=remote.revision;
      suspended=false;
      if (useLocal) { cache.dirty=true; cache.revision=revision; write(); await flush(); if(cache.dirty)throw new Error('本机进度尚未上传成功，请稍后重试；原有记录仍然保留。'); }
      else if (remote.data) { cache={data:remote.data,revision,dirty:false,updatedAt:remote.updatedAt};restore(cache.data);write();status('已切换为云端进度'); }
      else throw new Error('云端暂时没有存档，请选择保留本机进度。');
      if (!suspended) $('save-conflict-dialog').close();
    } catch(error) { suspended=true; $('save-conflict-error').textContent=error.message; }
    finally { buttons.forEach(b=>b.disabled=false); }
  }
  $('account-open').addEventListener('click',()=>{ describe();$('account-error').textContent=''; if(suspended)conflict();else $('account-dialog').showModal(); });
  document.querySelector('.account-close').addEventListener('click',()=>$('account-dialog').close());
  $('account-login-tab').addEventListener('click',()=>mode(false));
  $('account-register-tab').addEventListener('click',()=>mode(true));
  $('account-form').addEventListener('submit',authenticate);
  $('account-sync').addEventListener('click',async()=>{changed();await flush();});
  $('account-logout').addEventListener('click',async()=>{
    $('account-logout').disabled=true;
    try {
      changed(); await flush();
      if(suspended) { $('account-dialog').close(); conflict(); return; }
      if(cache?.dirty)throw new Error('还有未同步的进度，请同步成功后退出。');
      await request('/api/logout',{method:'POST'});
      clearTimeout(timer);generation++;user=null;revision=0;
      cache=read(guestKey)||{data:initialGuest,revision:0,dirty:false};
      restore(cache.data);describe();write();status('已退出，当前为独立的游客进度');$('account-dialog').close();
    } catch(error){$('account-error').textContent=error.message;}
    finally{$('account-logout').disabled=false;}
  });
  $('use-cloud-save').addEventListener('click',()=>resolveConflict(false));
  $('use-local-save').addEventListener('click',()=>resolveConflict(true));
  $('defer-conflict').addEventListener('click',()=>$('save-conflict-dialog').close());
  document.addEventListener('click',()=>queueMicrotask(changed));
  document.addEventListener('input',event=>{if(!event.target.closest('#account-dialog'))changed();});
  window.addEventListener('online',flush);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){changed();flush();}});
  window.addEventListener('pagehide',()=>changed());
  window.addEventListener('storage',event=>{if(user&&event.key===localKey(user.id)&&!applying){const newer=read(event.key);if(newer&&JSON.stringify(newer.data)!==last)conflict();}});
  window.BioChemSave={changed,hasSeenStory:()=>seenStory,markStorySeen:()=>{seenStory=true;queueMicrotask(changed);}};
  (async()=>{
    const entrances=[$('start-game'),$('free-mode'),$('account-open')];entrances.forEach(b=>b.disabled=true);
    try {
      cache=read(guestKey)||{data:initialGuest,revision:0,dirty:false};
      restore(cache.data);
      if(location.protocol==='file:')status('游客进度已保存在此浏览器；账号功能需通过服务器访问');
      else {const result=await request('/api/me');if(result.user)await loadAccount(result.user);else status('游客进度已保存在此浏览器');}
    } catch(error){status(error.message);}
    finally{ready=true;entrances.forEach(b=>b.disabled=false);describe();}
  })();
})();

import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createApplication } from './app.mjs';

const waitFor=async(check,label)=>{
  const deadline=Date.now()+12000;
  while(Date.now()<deadline){if(check())return;await new Promise(r=>setTimeout(r,30));}
  throw new Error(`Timed out: ${label}`);
};
test('page restores submitted questions and favorites after clearing browser data',async()=>{
  const folder=await mkdtemp(path.join(tmpdir(),'biochem-page-'));
  const app=createApplication({database:path.join(folder,'db.sqlite'),staticDirectory:path.resolve('public'),origin:'http://localhost:4180'});
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${app.server.address().port}`;
  const clients=[];
  const errors=[];
  async function browser(){
    let cookie='';
    const clientFetch=async(route,options={})=>{
      const res=await fetch(new URL(route,base),{...options,headers:{...options.headers,Origin:'http://localhost:4180',...(cookie?{Cookie:cookie}:{})}});
      if(res.headers.get('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
      return res;
    };
    const virtualConsole=new VirtualConsole();
    virtualConsole.on('jsdomError',error=>{if(!String(error).includes('Could not parse CSS'))errors.push(error.message);});
    const dom=await JSDOM.fromURL(base,{resources:'usable',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole,beforeParse(w){
      w.fetch=clientFetch;w.AbortSignal=globalThis.AbortSignal;w.TextEncoder=globalThis.TextEncoder;
      w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
      w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
      w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
      w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
      w.localStorage.setItem('biochem-rush-opening-seen-v1','1');
    }});
    clients.push(dom);
    const w=dom.window,$=id=>w.document.getElementById(id);
    await waitFor(()=>w.BioChemSave&&$('account-open')&&!$('account-open').disabled,'page ready');
    const authenticate=async(register,username,password)=>{
      $('account-open').click();
      $(register?'account-register-tab':'account-login-tab').click();
      $('account-username').value=username;$('account-password').value=password;$('account-confirm').value=password;
      $('account-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
      await waitFor(()=>$('account-name').textContent===username&&!$('account-dialog').open,'authentication');
      await waitFor(()=>$('cloud-status').textContent.includes('云端'),'cloud ready');
    };
    const saved=async()=>await(await clientFetch('/api/save')).json();
    const synced=async()=>await waitFor(()=>$('cloud-status').textContent.startsWith('已同步到云端'),'sync');
    return {w,$,authenticate,saved,synced,fetch:clientFetch};
  }
  try{
    const a=await browser();
    a.$('start-game').click();
    a.w.document.querySelector('.module[data-code="1A"]').click();
    a.w.document.querySelector('.module[data-code="1C"]').click();
    a.w.document.querySelector('.module[data-code="1D"]').click();
    a.$('group-2').click();a.w.document.querySelector('.module[data-code="2A"]').click();
    assert.equal(a.$('start-schedule').disabled,false);
    a.$('start-schedule').click();
    a.w.document.querySelector('#quiz-options input').click();
    a.$('submit-answer').click();
    assert.equal(a.$('next-question').disabled,false);
    const prompt=a.$('study-title').textContent;
    await a.authenticate(true,'ui-user-a','long-password-for-ui-a');
    await a.synced();
    const firstSave=await a.saved();
    assert.equal(firstSave.data.campaign.quiz.submitted,true);
    const resources=firstSave.data.campaign.resources;
    a.w.close();

    // A new DOM has no cookie and no progress storage: equivalent to clearing the browser.
    const restored=await browser();
    await restored.authenticate(false,'ui-user-a','long-password-for-ui-a');
    restored.$('start-game').click();
    assert.equal(restored.$('study-title').textContent,prompt);
    assert.equal(restored.$('submit-answer').disabled,true);
    assert.equal(restored.$('next-question').disabled,false);
    assert.deepEqual((await restored.saved()).data.campaign.resources,resources,'restoring cannot charge entry cost or grant rewards twice');
    restored.$('next-question').click();
    assert.equal(restored.$('quiz-question-count').textContent.startsWith('2 /'),true);
    await restored.synced();

    const other=await browser();
    await other.authenticate(true,'ui-user-b','long-password-for-ui-b');
    await other.synced();
    assert.equal((await other.saved()).data.campaign.quiz,null,'accounts must not inherit another account progress');
    other.w.close();

    // Exercise a separate free-mode session and its restored submitted state.
    restored.w.document.querySelector('.game').hidden=true;
    restored.$('study-page').hidden=true;restored.$('start-page').hidden=false;
    restored.$('free-mode').click();
    restored.w.document.querySelector('#free-chapter-grid button').click();
    restored.$('free-star').click();
    const inputs=[...restored.w.document.querySelectorAll('#free-question-card input')];
    if(inputs[0].type==='text')for(const input of inputs){input.value='test answer';input.dispatchEvent(new restored.w.Event('input',{bubbles:true}));}
    else inputs[0].click();
    restored.$('free-submit').click();
    assert.equal(restored.$('free-next').disabled,false);
    const freePrompt=restored.$('free-question-prompt').textContent;
    await restored.synced();
    const freeSave=await restored.saved();
    assert.equal(freeSave.data.free.favorites.length,1);
    assert.equal(freeSave.data.free.session.submitted,true);
    restored.w.close();
    const cold=await browser();
    await cold.authenticate(false,'ui-user-a','long-password-for-ui-a');
    cold.$('free-mode').click();
    assert.equal(cold.$('free-question-prompt').textContent,freePrompt);
    assert.equal(cold.$('free-next').disabled,false);
    assert.equal(cold.$('free-submit').disabled,true);
    assert.equal(cold.$('free-star').getAttribute('aria-pressed'),'true');
    const remote=await cold.saved();
    const newer=await cold.fetch('/api/save',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:remote.userId,revision:remote.revision,data:remote.data})});
    assert.equal(newer.status,200);
    cold.$('free-star').click();
    await waitFor(()=>cold.$('save-conflict-dialog').open,'conflict UI');
    cold.$('use-cloud-save').click();
    await waitFor(()=>!cold.$('save-conflict-dialog').open,'conflict resolved');
    cold.$('free-mode').click();
    assert.equal(cold.$('free-star').getAttribute('aria-pressed'),'true','explicit cloud choice restores its favorites');
    assert.deepEqual(errors,[],'scripts must run without runtime errors');
  }finally{for(const c of clients)c.window.close();await app.close();await rm(folder,{recursive:true,force:true});}
});

test('all campaign portraits follow the level and every passed trial animates one evolution',async()=>{
  const folder=await mkdtemp(path.join(tmpdir(),'biochem-characters-'));
  const app=createApplication({database:path.join(folder,'db.sqlite'),staticDirectory:path.resolve('public'),origin:'http://localhost:4180'});
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${app.server.address().port}`;
  const clients=[],errors=[];
  async function browser(saved){
    const virtualConsole=new VirtualConsole();
    virtualConsole.on('jsdomError',error=>{if(!String(error).includes('Could not parse CSS'))errors.push(error.message);});
    const dom=await JSDOM.fromURL(base,{resources:'usable',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole,beforeParse(w){
      w.fetch=async()=>({ok:true,json:async()=>({user:null})});
      w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
      w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
      w.Image=class {set src(value){this.source=value;queueMicrotask(()=>this.onload?.());}};
      w.HTMLCanvasElement.prototype.getContext=()=>({imageSmoothingEnabled:false,clearRect(){},drawImage(){}});
      w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
      w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
      if(saved)w.localStorage.setItem('biochem-rush.progress.v1.guest',saved);
    }});
    clients.push(dom);
    await waitFor(()=>dom.window.BioChemSave&&!dom.window.document.getElementById('start-game').disabled,'campaign ready');
    return dom.window;
  }
  async function character(w,level){
    assert.equal(w.document.getElementById('level-value').textContent,String(level));
    const resources=w.eval('state.resources');
    for(const element of w.document.querySelectorAll('[data-trial-resource]')){
      const name=element.dataset.resource;
      assert.equal(element.textContent,`${resources[name]}/${w.BIOCHEM_BALANCE.trial.cost[name]}`);
    }
    w.document.querySelector('[data-mark="c"]').click();
    assert.equal(w.document.getElementById('wrongbook-page').hidden,false);
    for(const id of ['level-character','book-character','quiz-character','challenge-character','free-select-character','free-quiz-character','free-finish-character']){
      const element=w.document.getElementById(id);
      assert.equal(element.getAttribute('aria-label'),`Lv.${level} 角色`);
      assert.equal(element.querySelector('img').getAttribute('src'),`assets/characters/Lv${level}.png`);
      const png=await readFile(path.resolve('public',element.querySelector('img').getAttribute('src')));
      const count=Number(element.style.getPropertyValue('--character-frame-count'));
      assert.equal(png.readUInt32BE(16),count*96,'animation must include every frame in the supplied sprite');
      assert.equal(png.readUInt32BE(20),96);
      assert.equal(element.style.getPropertyValue('--character-duration'),`${count*100}ms`);
    }
    w.document.getElementById('book-home').click();
  }
  function answerQuiz(w,passed){
    const questions=w.eval('state.quiz.questions');
    for(const q of questions){
      const incorrect=q.options.findIndex((_,i)=>!q.answers.includes(i));
      const answers=passed?q.answers:incorrect>=0?[incorrect]:q.answers.slice(0,-1);
      for(const i of answers)w.document.querySelectorAll('#quiz-options input')[i].click();
      w.document.getElementById('submit-answer').click();
      w.document.getElementById('next-question').click();
    }
  }
  async function daily(w,level,day=7,passed=true){
    w.eval('state.resources=Object.fromEntries(Object.keys(balance.initial_resources).map(name=>[name,10000]));state.selected=["1A","1C","1D","2A"];state.dayRemaining=7;render();');
    w.eval(`state.dayRemaining=${day};render();`);
    w.document.getElementById('start-schedule').click();
    assert.equal(w.document.getElementById('study-page').hidden,false);
    assert.equal(w.document.getElementById('study-page').classList.contains('is-challenge'),false);
    assert.equal(w.document.getElementById('quiz-character').dataset.level,String(level));
    assert.equal(w.document.querySelector('.challenge-offspring').hidden,true);
    if(level===10){
      w.BioChemSave.changed();
      const restored=await browser(w.localStorage.getItem('biochem-rush.progress.v1.guest'));
      restored.document.getElementById('start-game').click();
      assert.equal(restored.document.getElementById('study-page').hidden,false);
      assert.equal(restored.document.querySelector('#quiz-character img').getAttribute('src'),'assets/characters/Lv10.png');
      assert.equal(restored.document.querySelector('.level-evolution'),null,'restoring a session does not replay a settled evolution');
      restored.close();
    }
    answerQuiz(w,passed);
    assert.equal(w.document.getElementById('dialog-title').textContent,`距离试炼还有${day-1}天`);
    assert.equal(w.document.querySelector('[data-day-remaining]').textContent,String(day-1));
    assert.equal(w.document.querySelector('[data-day-correct]').textContent,String(w.eval('state.quiz.correct')));
    assert.equal(w.document.querySelector('[data-day-incorrect]').textContent,String(w.eval('state.quiz.incorrect')));
    assert.equal(w.document.getElementById('detail-dialog').classList.contains('is-day-summary'),true);
    assert(!w.document.getElementById('dialog-content').textContent.includes('获得'));
    assert(w.document.querySelector('.day-encouragement').textContent.length>0);
    assert.equal(w.document.querySelector('.level-evolution'),null,'daily completion does not evolve the character');
    const before=w.eval('JSON.stringify({dayRemaining:state.dayRemaining,resources:state.resources})');
    w.eval('finishDay()');
    assert.equal(w.eval('JSON.stringify({dayRemaining:state.dayRemaining,resources:state.resources})'),before,'daily summary cannot settle the day twice');
    assert.equal(w.document.getElementById('dialog-done').textContent,day===1?'继续':'返回主页');
    w.document.getElementById('dialog-done').click();
    if(day===1){
      assert.equal(w.eval('state.storyActive'),true,'the first completed seven-day round opens the trial tutorial');
      assert.equal(w.document.getElementById('story-layer').hidden,false);
      assert.equal(w.document.getElementById('study-page').hidden,true,'trial waits for the dialogue');
      await waitFor(()=>!w.document.getElementById('story-dialog').hidden,'first trial line');
      assert.equal(w.document.getElementById('story-speaker').textContent,'LUCA');
      assert.equal(w.document.getElementById('story-trial-luca').hidden,false,'LUCA arrives in the game scene');
      assert.equal(w.document.getElementById('story-next').textContent,'点击显示全文');
      w.document.getElementById('story-dialog').click();
      assert.match(w.document.getElementById('story-text').textContent,/快速进化通道即将开启/);
      w.document.getElementById('story-dialog').click();
      assert.equal(w.document.getElementById('story-speaker').textContent,'Lv1','the next click advances to Lv1');
      w.document.getElementById('story-skip').click();
      assert.equal(w.eval('state.firstTrialIntroSeen'),true);
      assert.equal(w.document.getElementById('study-page').hidden,false,'last day continues into the trial');
      answerQuiz(w,false);
      assert.equal(w.document.getElementById('detail-dialog').classList.contains('is-day-summary'),false,'trial results must clear the daily summary styling');
      w.document.getElementById('dialog-done').click();
    }
  }
  function trial(w,passed){
    // Supply entry resources and fast-forward the study days, then use the real trial UI.
    const previousLevel=w.eval('state.level');
    w.eval('state.resources=Object.fromEntries(Object.keys(balance.initial_resources).map(name=>[name,10000]));state.dayRemaining=0;render();');
    w.document.getElementById('start-schedule').click();
    assert.equal(w.eval('state.storyActive'),false,'later trials do not repeat the first-trial tutorial');
    assert.equal(w.document.getElementById('study-page').classList.contains('is-challenge'),true);
    assert.equal(w.document.getElementById('challenge-status').textContent,'正确率达到60%即可升级');
    assert.equal(w.document.querySelector('.challenge-growth-tick span').textContent,'60%');
    assert.equal(w.document.querySelector('.challenge-offspring').hidden,false);
    assert.equal(w.document.getElementById('quiz-character').dataset.level,String(previousLevel+1),'the top portrait shows the next level');
    assert.equal(w.document.getElementById('challenge-character').dataset.level,String(previousLevel));
    answerQuiz(w,passed);
    assert.equal(w.document.getElementById('dialog-title').textContent,passed?'试炼通过':'试炼未通过');
    const evolution=w.document.querySelector('.level-evolution');
    if(passed){
      w.eval('render();finishChallenge();');
      assert.equal(w.document.querySelectorAll('.level-evolution').length,1,'duplicate settlement cannot add another evolution');
      assert.equal(evolution.querySelector('figcaption').textContent,`Lv.${previousLevel} → Lv.${previousLevel+1}`);
      assert.equal(evolution.querySelector('.evolution-from img').getAttribute('src'),`assets/characters/Lv${previousLevel}.png`);
      assert.equal(evolution.querySelector('.evolution-to img').getAttribute('src'),`assets/characters/Lv${previousLevel+1}.png`);
    }else assert.equal(evolution,null,'failed trials cannot evolve the character');
    w.document.getElementById('dialog-done').click();
    assert.equal(w.document.querySelector('.game').hidden,false);
  }
  try{
    const w=await browser();
    w.document.getElementById('start-game').click();
    w.document.getElementById('story-skip').click();
    await character(w,1);
    w.document.querySelector('.module[data-code="1A"]').click();
    w.document.getElementById('group-2').click();
    w.document.querySelector('.module[data-code="2A"]').click();
    assert.equal(w.document.querySelector('[data-resource="葡萄糖"]').textContent,'10/20','the numerator is owned stock, including reserved stock');
    assert.equal(w.document.getElementById('status-value').textContent,'40','ATP reservation still works');
    w.document.getElementById('reset-schedule').click();
    for(let day=7;day>=1;day--)await daily(w,1,day,day%2===0);
    trial(w,false);
    await character(w,1);
    for(let level=2;level<=15;level++){
      trial(w,true);
      await character(w,level);
      if(level===10){
        w.BioChemSave.changed();
        const restored=await browser(w.localStorage.getItem('biochem-rush.progress.v1.guest'));
        restored.document.getElementById('start-game').click();
        await character(restored,10);
        assert.equal(restored.eval('state.firstTrialIntroSeen'),true,'the first-trial dialogue state survives a restored save');
        restored.close();
        await daily(w,10);
      }
    }
    assert.equal(w.document.getElementById('start-schedule').textContent,'已通关');
    w.document.getElementById('reset-schedule').click();
    await character(w,1);
    assert.equal(w.eval('state.firstTrialIntroSeen'),true,'starting a new run does not replay the trial dialogue');
    assert.deepEqual(errors,[],'character updates must not introduce page errors');
  }finally{for(const client of clients)client.window.close();await app.close();await rm(folder,{recursive:true,force:true});}
});

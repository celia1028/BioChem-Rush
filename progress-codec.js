(function(root){
  'use strict';
  const copy=value=>JSON.parse(JSON.stringify(value));
  const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
  function decodeCampaign(value,balance,bank,engine){
    if(!value||!integer(value.level,1,balance.trial.max_level)||!integer(value.dayRemaining,0,balance.days_per_round))throw new Error('无法读取关卡等级或天数');
    const resourceNames=Object.keys(balance.initial_resources);
    if(!value.resources||resourceNames.some(k=>!integer(value.resources[k],0,1e9)))throw new Error('无法读取资源数量');
    const selected=Array.isArray(value.selected)?value.selected:[];
    if(selected.length>balance.modules_per_day||selected.some(code=>!balance.modules[code]))throw new Error('无法读取日程');
    const byId=new Map(Object.values(bank).flat().map(q=>[q.id,q]));
    const attempts=Array.isArray(value.questionAttempts)?value.questionAttempts:[];
    if(attempts.length>byId.size||attempts.some(v=>!Array.isArray(v)||!byId.has(v[0])||!integer(v[1],0,1e9)))throw new Error('无法读取答题次数');
    let quiz=null;
    if(value.quiz){
      const q=value.quiz;
      if(!['daily','challenge'].includes(q.mode)||!Array.isArray(q.questions)||q.questions.length>30||!Array.isArray(q.modules)||!Array.isArray(q.moduleCounts))throw new Error('无法读取答题进度');
      const questions=q.questions.map(id=>byId.get(id));
      if(questions.some(v=>!v)||q.modules.some(code=>!(balance.modules[code]||balance.trial.module_questions[code])))throw new Error('存档中的题目已更新');
      quiz=engine.create(questions,q.modules,q.moduleCounts);
      if(!integer(q.index,0,questions.length-1)||!Array.isArray(q.results)||q.results.length!==(q.submitted?q.index+1:q.index))throw new Error('答题记录不完整');
      for(let i=0;i<q.results.length;i++){
        const r=q.results[i],question=questions[i];
        if(r.questionId!==question.id||!Array.isArray(r.selected)||!r.selected.length||r.selected.some(v=>!integer(v,0,question.options.length-1)))throw new Error('答案记录不完整');
        const right=r.selected.length===question.answers.length&&question.answers.every(v=>r.selected.includes(v));
        if(right!==r.correct)throw new Error('答案记录与题库不一致');
      }
      if(!Array.isArray(q.selected)||q.selected.some(v=>!integer(v,0,questions[q.index].options.length-1)))throw new Error('无法读取当前选项');
      for(const key of ['index','selected','submitted','finished','results','mode','day','rewards','paidCost','settled','daySettled'])if(q[key]!==undefined)quiz[key]=copy(q[key]);
      quiz.correct=q.results.filter(r=>r.correct).length;
      quiz.incorrect=q.results.length-quiz.correct;
      if(quiz.finished&&(!quiz.submitted||quiz.index!==questions.length-1))throw new Error('答题结束状态不正确');
    }
    return {group:value.group===2?2:1,selected:[...selected],resources:Object.fromEntries(resourceNames.map(k=>[k,value.resources[k]])),level:value.level,dayRemaining:value.dayRemaining,campaignComplete:Boolean(value.campaignComplete),storyActive:false,firstTrialIntroSeen:Boolean(value.firstTrialIntroSeen)||value.level>1,quiz,questionAttempts:new Map(attempts)};
  }
  function encodeCampaign(state){
    const value=copy({...state,questionAttempts:[...state.questionAttempts],storyActive:false});
    if(value.quiz)value.quiz.questions=state.quiz.questions.map(q=>q.id);
    return value;
  }
  const api={encodeCampaign,decodeCampaign};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ProgressCodec=api;
})(typeof window!=='undefined'?window:globalThis);

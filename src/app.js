'use strict';
(() => {
  const q=globalThis.Quorumrail, $=id=>document.getElementById(id);
  const grouped=new Intl.NumberFormat('en-US');
  const fmt=n=>grouped.format(n);
  const numberDate=n=>n<=253402300799n ? new Date(Number(n)*1000).toISOString().replace('T',' ').replace('.000Z',' UTC') : null;
  const shortDate=n=>numberDate(n)?.slice(5,16) || fmt(n);
  const text=(id,v)=>{$(id).textContent=v};
  const field=()=>Object.fromEntries(['mode',...q.FIELDS].map(k=>[k,$(k).value]));
  function report(msg,id='announce') {
    text(id,msg);
    if(id==='import-error') $(id).hidden=!msg;
  }
  function indicate(id,ok,label) {
    $(id).className='ruleoutput '+(ok?'good':'bad');
    text(id,label);
  }
  let state;
  function render() {
    for(const k of q.FIELDS) {$(k).removeAttribute('aria-invalid');$(k).removeAttribute('aria-describedby')}
    let a;
    try{a=q.evaluate(field())} catch(e) {
      state=null;
      if(e.field){$(e.field).setAttribute('aria-invalid','true');$(e.field).setAttribute('aria-describedby','error')}
      text('error',e.message);$('error').hidden=false;
      text('results-title','Input needs attention');text('phase-note','');
      for(const id of ['timeline','rules','counter','result-badge']) $(id).hidden=true;
      $('blank').hidden=false; $('download').disabled=true;
      return;
    }
    state=a;$('error').hidden=true;$('blank').hidden=true;$('download').disabled=false;
    for(const id of ['timeline','rules','counter','result-badge']) $(id).hidden=false;
    const {v,phase,outcome,first,after}=a;
    const tick=v.mode==='timestamp'?'second':'block';
    const ticks=n=>fmt(n)+' '+tick+(n===1n?'':'s');
    let title,note,badge,flag='';
    if(phase==='pending'){
      title='Voting has not opened';
      note=a.activeTicks ? 'First possible vote in '+ticks(a.toFirst)+'. The snapshot itself is not a voting tick.' : 'Snapshot and deadline coincide. There is no valid voting tick.';
      if(a.activeTicks && first>q.MAX48) note='The first voting tick is outside the clock range.';
      badge='Pending';
    } else if(phase==='active'){
      title=v.current===v.deadline?'Final voting tick':'Voting is open';
      note=v.current===v.deadline?'A vote at this tick still counts. The tally is final only after the deadline.':
        'The deadline is inclusive. Voting is closed when the clock passes it.';
      if(after>q.MAX48) note+=' The first post-deadline tick is outside the supported clock range.';
      badge='Active';
    } else {
      title=outcome==='pass'?'Closed · tally passes':'Closed · tally fails';
      note='The voting window is over. This is a tally result, not a queued or executable status.';
      badge='Closed';flag=outcome==='pass'?'good':'bad';
    }
    text('results-title',title);text('phase-note',note);text('result-badge',badge);
    $('result-badge').className='flag '+flag;
    const domain=q.rail(field());const s=domain.snap*10,e=domain.end*10,n=Math.max(12,Math.min(988,domain.now*10));
    $('active-rail').setAttribute('x',s);$('active-rail').setAttribute('width',Math.max(0,e-s));
    for(const [id,x] of [['snap-line',s],['end-line',e]]){
      $(id).setAttribute('x1',x);$(id).setAttribute('x2',x);
    }
    $('cursor').setAttribute('d','M '+(n-11)+' 1 h 22 l -11 12 z');
    text('now-label',(v.mode==='timestamp'?(numberDate(v.current) || fmt(v.current)+' s'):'Block '+fmt(v.current))+(domain.clamped?' · off scale':''));
    const milestones=[['jump-snapshot',v.snapshot],['jump-deadline',v.deadline],['jump-after',after]];
    for(const [id,x] of milestones){
      const b=$(id);
      b.disabled=x>q.MAX48 || (id==='jump-deadline'&&!a.activeTicks);
      b.querySelector('code').textContent=b.disabled?(x>q.MAX48?'out of range':'no voting tick'):(v.mode==='timestamp'?shortDate(x):fmt(x));
      b.title=x>q.MAX48?'Outside uint48 clock range':(numberDate(x)&&v.mode==='timestamp'?numberDate(x):String(x));
    }
    $('quorum-bar').value=v.quorum===0n?100:q.ratio(a.quorumVotes,v.quorum);
    const turnout=v.for+v.against;
    $('for-rail').setAttribute('width',q.ratio(v.for,turnout)*10);
    $('opp-rail').setAttribute('width',turnout>0n?1000:0);
    indicate('quorum-note',a.quorumMet,a.quorumMet?'Met · '+fmt(a.quorumVotes)+' counted':'Short by '+fmt(-a.quorumGap));
    indicate('approval-note',a.majorityMet,a.margin===0n?'Tied · margin 0':a.majorityMet?'For leads by '+fmt(a.margin):'Against leads by '+fmt(-a.margin));
    let counter;
    if(phase==='closed') counter=outcome==='pass'?'Both tally rules passed.':'Failed: '+(!a.quorumMet&&!a.majorityMet?'quorum and approval.':!a.quorumMet?'quorum was not met.':'For did not exceed Against.');
    else if(!a.activeTicks) counter='No tally projection: this proposal has no valid voting tick.';
    else if(outcome==='pass') counter='This tally would pass if voting ended unchanged.';
    else if(v.for+a.additionalFor>q.MAX256 || a.quorumVotes+a.additionalFor>q.MAX256) counter='No additional For-only weight can satisfy both rules within uint256.';
    else counter='Needs '+fmt(a.additionalFor)+' more raw For weight to satisfy both rules, if Against and Abstain stay fixed.';
    text('counter',counter);
  }
  function load(values,notice){
    for(const k of ['mode',...q.FIELDS]) $(k).value=values[k];
    report('', 'import-error');render();report(notice||'');
  }
  $('demo-block').addEventListener('click',()=>load(q.EXAMPLES.block,'Synthetic block example loaded.'));
  $('demo-time').addEventListener('click',()=>load(q.EXAMPLES.timestamp,'Synthetic timestamp example loaded.'));
  for(const k of q.FIELDS) $(k).addEventListener('input',()=>{report('');render()});
  $('mode').addEventListener('change',()=>{render();report('Clock interpretation changed. Enter values in the selected unit; nothing was converted.')});
  for(const id of ['jump-snapshot','jump-deadline','jump-after']) $(id).addEventListener('click',()=>{
    if(!state)return;
    const x=id==='jump-snapshot'?state.v.snapshot:id==='jump-deadline'?state.v.deadline:state.after;
    $('current').value=String(x);render();report($('results-title').textContent+'.');
  });
  $('download').addEventListener('click',()=>{
    if(!state)return;
    const b=new Blob([JSON.stringify(q.exportReport(field()),null,2)+'\n'],{type:'application/json'});
    const u=URL.createObjectURL(b), a=document.createElement('a');
    a.href=u;a.download='quorumrail-report.json';document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(u),1000);report('JSON report exported.');
  });
  $('import').addEventListener('click',()=>{$('file').value='';$('file').click()});
  $('file').addEventListener('change',async()=>{
    const f=$('file').files[0];if(!f)return;
    try{
      if(f.size>16000)throw new Error('Use a Quorumrail JSON report under 16 KB.');
      load(q.importReport(await f.text()),'JSON report loaded. The result was recomputed.');
    } catch(e){report(e.message,'import-error');report('')}
  });
  load(q.EXAMPLES.block);
})();

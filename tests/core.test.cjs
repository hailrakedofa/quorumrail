'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const q=require('../src/core.cjs');
const B=q.EXAMPLES.block, T=q.EXAMPLES.timestamp;
const opts=(p={})=>({...B,...p});
const f=(p={})=>q.evaluate(opts(p));
test('snapshot boundary is still pending',()=>{
  assert.equal(f({current:B.snapshot}).phase,'pending');assert.equal(f({current:B.snapshot}).toFirst,1n);
});
test('immediately after snapshot is active',()=>assert.equal(f({current:String(BigInt(B.snapshot)+1n)}).phase,'active'));
test('deadline inclusive, then closed',()=>{
  assert.equal(f().phase,'active');assert.equal(f().toClose,1n);
  assert.equal(f({current:String(BigInt(B.deadline)+1n)}).phase,'closed');
});
test('no voting window if snapshot equals deadline',()=>{
  assert.equal(f({deadline:B.snapshot,current:B.snapshot}).activeTicks,0n);
  assert.equal(q.exportReport(opts({deadline:B.snapshot})).result.firstVotingTick,null);
});
test('quorum reached with abstain but the demo loses approval',()=>{
  const a=f();assert.equal(a.quorumVotes,1020000n);assert.ok(a.quorumMet);
  assert.equal(a.outcome,'fail');assert.equal(a.additionalFor,75001n);
});
test('Against does not count for quorum',()=>{
  const a=f({for:'1',against:'100',abstain:'0',quorum:'2'});assert.equal(a.quorumVotes,1n);assert.equal(a.quorumMet,false);
});
test('ties fail even above quorum',()=>{
  const a=f({for:'55',against:'55',abstain:'32',quorum:'87'});
  assert.ok(a.quorumMet);assert.equal(a.majorityMet,false);assert.equal(a.additionalFor,1n);
});
test('approval can pass but quorum can fail',()=>{
  const a=q.evaluate(T); assert.ok(a.majorityMet);assert.equal(a.quorumMet,false);assert.equal(a.additionalFor,800000n);
});
test('closed tally passes only both rules',()=>{
  assert.equal(f({quorum:'10',for:'10',against:'9',abstain:'0',current:'22610641'}).outcome,'pass');
});
test('maximum unsigned vote weight roundtrips exactly',()=>{
  const p=opts({for:String(q.MAX256),quorum:String(q.MAX256),against:'1',abstain:'0'});
  const r=q.exportReport(p);assert.equal(r.result.quorumVotes,String(q.MAX256));
  assert.deepEqual(q.importReport(JSON.stringify(r)),p);
});
test('reject uint256 overflow including For plus Abstain',()=>{
  assert.throws(()=>f({for:String(q.MAX256+1n)}),/range/);
  assert.throws(()=>f({for:String(q.MAX256),abstain:'1'}),/overflow/);
});
test('no satisfiable additional For within uint256',()=>{
  const p=opts({for:'0',against:String(q.MAX256),abstain:'0',quorum:'0'});assert.equal(q.exportReport(p).result.possibleNextForWeight,null);
});
test('clock fits uint48, otherwise fails',()=>{
  assert.equal(f({current:String(q.MAX48)}).v.current,q.MAX48);
  assert.throws(()=>f({current:String(q.MAX48+1n)}),/range/);
});
test('snapshot zero and reversed timeline fail',()=>{
  assert.throws(()=>f({snapshot:'0'}),/nonexistent/);
  assert.throws(()=>f({deadline:'1'}),/at or after/);
});
test('reject fractions, scientific notation, comma formatting, signs, and a corrupt report',()=>{
  for(const forWeight of ['1e18','9.3','1,000','-1','+1','',null,108]) assert.throws(()=>f({for:forWeight}),/integer/);
  assert.throws(()=>q.importReport('[]'),/Unrecognized/);assert.throws(()=>q.importReport('{'),/not valid JSON/);
  assert.throws(()=>q.importReport(' '.repeat(16001)),/under 16 KB/);
});
test('import ignores supplied result and canonicalizes input',()=>{
  const r=q.exportReport(B);r.result.phase='Invented';r.input.for='000'+r.input.for;
  assert.equal(q.exportReport(q.importReport(JSON.stringify(r))).result.phase,'active');
  assert.equal(q.importReport(JSON.stringify(r)).for,B.for);
});
test('clock visualization clamps outliers without changing phase',()=>{
  assert.equal(q.rail(opts({current:'0'})).now,0);assert.equal(q.rail(opts({current:'0'})).clamped,true);
  assert.equal(q.rail(opts({current:String(q.MAX48)})).now,100);
});
test('8,000 deterministic cases agree with direct period and tally checks',()=>{
  let seed=20121933;
  const next=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
  for(let i=0;i<8000;i++){
    const s=1+next(100),d=s+next(30),c=next(180),y=next(100),n=next(100),a=next(100),m=next(240);
    const x=f({snapshot:String(s),deadline:String(d),current:String(c),for:String(y),against:String(n),abstain:String(a),quorum:String(m)});
    const list=Array.from({length:d-s},(_,i)=>s+i+1);
    assert.equal(x.phase,list.includes(c)?'active':c<=s?'pending':'closed');
    let add=0;while(y+add<=n||y+add+a<m)add++;
    assert.equal(x.additionalFor,BigInt(add));
  }
});

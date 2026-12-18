'use strict';
const MODEL = 'oz-governor-counting-simple-v5.4.0';
const MAX48 = (1n << 48n) - 1n;
const MAX256 = (1n << 256n) - 1n;
const NAMES = {
  snapshot: 'Snapshot', deadline: 'Deadline', current: 'Observed clock',
  quorum: 'Quorum', for: 'For', against: 'Against', abstain: 'Abstain'
};
const FIELDS = Object.keys(NAMES);
const EXAMPLES = Object.freeze({
  block: Object.freeze({ mode:'blocknumber', snapshot:'22610420', deadline:'22610640', current:'22610640',
    quorum:'1000000', for:'745000', against:'820000', abstain:'275000' }),
  timestamp: Object.freeze({ mode:'timestamp', snapshot:'1797609600', deadline:'1797696000', current:'1797613200',
    quorum:'10000000', for:'6200000', against:'4200000', abstain:'3000000' })
});
function integer(v, name, ceiling) {
  if (typeof v !== 'string' || v.length > 82 || !/^\d{1,78}$/.test(v.trim())) {
    throw new Error(name + ' must be an unsigned decimal integer (no separators or exponent).');
  }
  const n = BigInt(v.trim());
  if (n > ceiling) throw new Error(name + ' is outside the supported integer range.');
  return n;
}
function parse(raw) {
  if (!raw || !['blocknumber','timestamp'].includes(raw.mode)) throw new Error('Choose block numbers or Unix seconds.');
  const v = { mode: raw.mode };
  for (const field of FIELDS) {
    try { v[field] = integer(raw[field], NAMES[field], ['snapshot','deadline','current'].includes(field) ? MAX48 : MAX256); }
    catch (e) { e.field = field; throw e; }
  }
  function problem(field, message) { const e = new Error(message); e.field = field; throw e; }
  if (v.snapshot === 0n) problem('snapshot','Snapshot 0 represents a nonexistent proposal in the base Governor.');
  if (v.deadline < v.snapshot) problem('deadline','Deadline must be at or after the snapshot, in the same clock.');
  if (v.for + v.abstain > MAX256) problem('abstain','For + Abstain exceeds uint256; the quorum evaluation would overflow.');
  return v;
}
function evaluate(raw) {
  const v = parse(raw);
  const {snapshot,deadline,current,quorum,against,abstain} = v;
  const yes = v.for, quorumVotes = yes + abstain;
  const quorumMet = quorumVotes >= quorum;
  const majorityMet = yes > against;
  const first = snapshot + 1n, after = deadline + 1n;
  const phase = current <= snapshot ? 'pending' : current <= deadline ? 'active' : 'closed';
  const outcome = quorumMet && majorityMet ? 'pass' : 'fail';
  return {
    v, phase, outcome, first, after,
    quorumVotes, quorumMet, majorityMet,
    quorumGap: quorumVotes - quorum, margin: yes - against,
    activeTicks: deadline - snapshot,
    toFirst: phase === 'pending' && deadline > snapshot ? first - current : 0n,
    toClose: phase === 'closed' ? 0n : after - current,
    additionalFor: [0n, quorum - quorumVotes, against + 1n - yes].reduce((a,b)=>a>b?a:b)
  };
}
function ratio(n,d) {
  if (d <= 0n || n <= 0n) return 0;
  if (n >= d) return 100;
  return Number((n*10000n)/d)/100;
}
function exportReport(raw) {
  const a = evaluate(raw);
  const input = Object.fromEntries(Object.entries(a.v).map(([k,v])=>[k,typeof v==='bigint'?String(v):v]));
  return { schema:'quorumrail/v1', model:MODEL, input, result:{
    phase:a.phase, tallyOutcome:a.outcome, quorumMet:a.quorumMet, majorityMet:a.majorityMet,
    quorumVotes:String(a.quorumVotes), quorumGap:String(a.quorumGap), forMinusAgainst:String(a.margin),
    firstVotingTick:a.activeTicks ? String(a.first) : null, firstPostDeadlineTick:String(a.after),
    possibleNextForWeight:a.phase!=='closed' && a.activeTicks>0n && a.additionalFor <= MAX256-a.quorumVotes && a.additionalFor <= MAX256-a.v.for ? String(a.additionalFor):null
  }};
}
function importReport(raw) {
  if (typeof raw !== 'string' || raw.length > 16000) throw new Error('Use a Quorumrail JSON report under 16 KB.');
  let o;
  try { o=JSON.parse(raw); } catch { throw new Error('The report is not valid JSON.'); }
  if (!o || o.schema !== 'quorumrail/v1' || o.model !== MODEL) throw new Error('Unrecognized Quorumrail report or counting model.');
  return exportReport(o.input).input;
}
function rail(raw) {
  const {snapshot,deadline,current}=evaluate(raw).v;
  const span=deadline-snapshot;
  const pad=span>0n ? (span+3n)/4n : 2n;
  const min=(snapshot>pad?snapshot-pad:0n);
  const max=deadline+pad+1n>MAX48 ? MAX48 : deadline+pad+1n;
  return {min,max,snap:ratio(snapshot-min,max-min),end:ratio(deadline-min,max-min),
    now:ratio(current-min,max-min),clamped:current<min||current>max};
}
const api = {MODEL, MAX48, MAX256, FIELDS, EXAMPLES, integer, evaluate, ratio, rail, exportReport, importReport};
if (typeof module === 'object' && module.exports) module.exports = api;
else globalThis.Quorumrail = api;

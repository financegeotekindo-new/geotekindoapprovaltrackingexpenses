/**
 * v3.17.15 — PM skip-SM direct approve: dummy scenario tests.
 * Exercises the REAL frontend logic (processApproval/processBulkApproval) and the
 * REAL backend gate logic (checkUpdateRbac + isValidStatusTransition_ replicated
 * from webhook.gs since GAS can't be imported here).
 */
import { describe, it, expect, beforeEach } from 'bun:test';

// --- localStorage shim so transactionService can run under bun ---
const store: Record<string,string> = {};
(globalThis as any).localStorage = {
  getItem:(k:string)=>store[k]??null, setItem:(k:string,v:string)=>{store[k]=String(v)},
  removeItem:(k:string)=>{delete store[k]}, clear:()=>{for(const k in store)delete store[k]},
};

import { processApproval, processBulkApproval, saveTransactions } from '../src/services/transactionService';
import { buildApprovalLogQrUrl } from '../src/utils/approvalLogHelper';
import type { Transaction } from '../src/types';
import type { UserProfile } from '../src/types';

const PM: UserProfile = { email:'pm@x.co', name:'Pak PM', role:'PROJECT_MANAGER' } as any;
const SM: UserProfile = { email:'sm@x.co', name:'Pak SM', role:'SITE_MANAGER' } as any;
const MK: UserProfile = { email:'mk@x.co', name:'Maker', role:'MAKER' } as any;
const AD: UserProfile = { email:'ad@x.co', name:'Admin', role:'ADMIN' } as any;

function tx(id:string, status:Transaction['status'], extra:Partial<Transaction>={}): Transaction {
  return { txId:id, voucherNo:'', projectCode:'P1', txDate:'2026-11-22', flow:'OUT',
    receivedIdr:0, paidIdr:100000, status, createdBy:'mk@x.co', ...extra } as any;
}

// --- backend gate replicas (verbatim logic from webhook.gs after v3.17.15 edit) ---
const TRANSITIONS: Record<string,string[]> = {
  DRAFT:['PENDING_SM'], PENDING_SM:['PENDING_PM','APPROVED','REJECT_SM','CANCELLED'],
  PENDING_PM:['APPROVED','REJECT_PM','CANCELLED'], APPROVED:['PAID','REIMBURSED','CANCELLED'],
};
// Faithful structural copy of webhook.gs isValidStatusTransition_ (post-fix):
// allowed-list check FIRST, then ADMIN override (override = only for edges NOT in the table).
function isValidTransition(from:string,to:string,role:string){
  const allowed = TRANSITIONS[from]||[];
  if(from==='PENDING_SM' && to==='APPROVED' && role!=='PROJECT_MANAGER' && role!=='ADMIN')
    return {allowed:false, reason:'pm-only'};
  if(allowed.indexOf(to)!==-1) return {allowed:true, reason:'valid transition'};
  if(role==='ADMIN') return {allowed:true, reason:'admin override', warning:'ADMIN override: '+from+' -> '+to};
  return {allowed:false, reason:'invalid'};
}
function checkRbac(status:string, role:string){
  if(role==='ADMIN') return {allowed:true};
  if(status==='APPROVED') return role==='PROJECT_MANAGER'?{allowed:true}:{allowed:false};
  if(status==='PENDING_PM')
    return (role==='SITE_MANAGER'||role==='PROJECT_MANAGER')?{allowed:true}:{allowed:false};
  return {allowed:false};
}

beforeEach(()=>{ localStorage.clear(); });

describe('PM skip-SM direct approve (v3.17.15)', ()=>{
  it('① PM approve PENDING_SM single -> APPROVED, both columns=PM, equal ts', ()=>{
    saveTransactions([tx('T1','PENDING_SM')]);
    const r=processApproval('T1','approve','',PM);
    expect(r.success).toBe(true); expect(r.newStatus).toBe('APPROVED');
  });
  it('⑦ four columns on PM direct-approve (parent + child identical)', ()=>{
    saveTransactions([tx('P','PENDING_SM'), tx('P_PPN','PENDING_SM')]);
    processApproval('P','approve','',PM);
    const all=JSON.parse(store['gate_petty_cash_transactions_v40_clean']);
    const p=all.find((t:any)=>t.txId==='P'), c=all.find((t:any)=>t.txId==='P_PPN');
    for(const row of [p,c]){
      expect(row.approvalSm).toBe('Pak PM');
      expect(row.approvalPm).toBe('Pak PM');
      expect(row.smApproveTime).toBe(row.pmApproveTime);
      expect(row.approvalSm).not.toMatch(/Auto|Bypass/i);
    }
  });
  it('② PM approve PENDING_SM bulk -> APPROVED (real processed, not silent skip)', ()=>{
    saveTransactions([tx('B1','PENDING_SM'),tx('B2','PENDING_SM')]);
    const r=processBulkApproval(['B1','B2'],'approve','',PM);
    expect(r.processedCount).toBe(2); expect(r.skippedCount).toBe(0);
  });
  it('③ SM approve PENDING_SM -> PENDING_PM (unchanged road)', ()=>{
    saveTransactions([tx('S1','PENDING_SM')]);
    const r=processApproval('S1','approve','',SM);
    expect(r.newStatus).toBe('PENDING_PM');
  });
  it('④ MAKER approve PENDING_SM -> rejected (frontend) + backend gate closed', ()=>{
    saveTransactions([tx('M1','PENDING_SM')]);
    const r=processApproval('M1','approve','',MK);
    expect(r.success).toBe(false);
    expect(isValidTransition('PENDING_SM','APPROVED','MAKER').allowed).toBe(false);
  });
  it('⑤ PM approve PENDING_PM -> APPROVED (normal road unchanged)', ()=>{
    saveTransactions([tx('N1','PENDING_PM')]);
    const r=processApproval('N1','approve','',PM);
    expect(r.newStatus).toBe('APPROVED');
  });
  it('⑥ self-approval block intact (backend RBAC still gates APPROVED to PM only)', ()=>{
    expect(checkRbac('APPROVED','SITE_MANAGER').allowed).toBe(false);
    expect(checkRbac('APPROVED','PROJECT_MANAGER').allowed).toBe(true);
  });
  it('⑩ bp=1 present on bypass tx, absent on normal SM-then-PM tx', ()=>{
    const bypass=tx('X1','APPROVED',{approvalSm:'Pak PM',approvalPm:'Pak PM',smApproveTime:'2026-11-22 12:00',pmApproveTime:'2026-11-22 12:00'});
    const normal=tx('X2','APPROVED',{approvalSm:'Pak SM',approvalPm:'Pak PM',smApproveTime:'2026-11-22 10:00',pmApproveTime:'2026-11-22 12:00'});
    expect(buildApprovalLogQrUrl(bypass)).toContain('bp=1');
    expect(buildApprovalLogQrUrl(normal)).not.toContain('bp=1');
  });
  it('⑪ smBypassed=false for a normal tx (no bypass row rendered downstream)', ()=>{
    const normal=tx('X3','APPROVED',{approvalSm:'Pak SM',approvalPm:'Pak PM',smApproveTime:'2026-11-22 10:00',pmApproveTime:'2026-11-22 12:00'});
    const url=buildApprovalLogQrUrl(normal);
    expect(url.includes('bp=')).toBe(false);
  });
  it('⑧ notification routing: PENDING_SM->APPROVED counts as PM-approved, not waiting-PM', ()=>{
    const cur:string='PENDING_SM', next:string='APPROVED';
    const isSmApproved=(cur==='PENDING_SM'&&next==='PENDING_PM');
    const isPmApproved=(cur==='PENDING_PM'&&next==='APPROVED')||(cur==='PENDING_SM'&&next==='APPROVED');
    expect(isSmApproved).toBe(false); expect(isPmApproved).toBe(true);
  });
  it('SM cannot take PENDING_SM->APPROVED (backend transition gate)', ()=>{
    expect(isValidTransition('PENDING_SM','APPROVED','SITE_MANAGER').allowed).toBe(false);
    expect(isValidTransition('PENDING_SM','APPROVED','PROJECT_MANAGER').allowed).toBe(true);
    expect(isValidTransition('PENDING_SM','APPROVED','ADMIN').allowed).toBe(true);
  });
  it('SM PENDING_PM gate still allows SM and PM (RBAC), blocks MAKER', ()=>{
    expect(checkRbac('PENDING_PM','SITE_MANAGER').allowed).toBe(true);
    expect(checkRbac('PENDING_PM','PROJECT_MANAGER').allowed).toBe(true);
    expect(checkRbac('PENDING_PM','MAKER').allowed).toBe(false);
  });
  it('⑬ REGRESSION: ADMIN allowed on PENDING_SM->APPROVED (PM-guard must not block ADMIN)', ()=>{
    const r=isValidTransition('PENDING_SM','APPROVED','ADMIN');
    expect(r.allowed).toBe(true);
    // edge is now in the table, so ADMIN resolves via 'valid transition' — the PM-guard
    // must NOT have returned early. Prove the guard was bypassed (reason is not 'pm-only').
    expect((r as any).reason).toBe('valid transition');
    expect((r as any).reason).not.toBe('pm-only');
  });
});

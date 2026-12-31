/**
 * Signer Management dashboard (v3.19.0) — Super Admin only.
 *
 * Two tabs: Signers List | Audit Trail.
 *  - Signers List: summary cards (Total / Active / Resigned), search + role
 *    filter, table (Name, Role, Voucher Count, Status, Projects, Actions).
 *  - Row actions:
 *      Clear Name      — reversible: 8-second undo toast with countdown. The
 *                        bulk dispatch is DEFERRED until the undo window
 *                        closes, so an undo cancels a write that never
 *                        happened; the undo is logged as its own audit entry.
 *      Mark as Resigned — irreversible, registry-only status flip.
 *      Reassign        — irreversible 3-step wizard (successor -> scope ->
 *                        review + confirm).
 *  - Audit Trail: action-type filter + table (Time, Admin, Action, Signer,
 *    Old Value, New Value, Records). Every action, including undo, writes an
 *    entry.
 *
 * Design system: navy #00204A + teal #0F9E8E, gradient navy banner, tab
 * navigation, card layout, pill badges, white table with hover state, modal
 * with gray-50 footer (binding 03_designsystem.md — matches the existing
 * UserManagementDashboard / HeaderFormatSetupDashboard screens).
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UserCheck2, Search, Eraser, UserMinus, ArrowRightLeft, Undo2, AlertTriangle, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLanguage, Translations } from '../utils/i18n';
import {
  fetchSignerRegistry, fetchSignerAudit, signerDryRun, signerExecute,
  signerMarkResigned, signerLogUndo, SignerRegistryRow, SignerAuditEntry
} from '../services/signerManagementService';
import { setSignerRegistry } from '../utils/signerRegistry';
import { SignerDisplayState } from '../services/signerDisplayService';
import { UserProfile } from '../types';

interface SignerManagementDashboardProps {
  currentUser: UserProfile;
  showToast: (msg: string, type: 'ok' | 'err' | 'info') => void;
  signerDisplay?: SignerDisplayState;
  onChangeSignerDisplay?: (patch: { hideRetiredSm?: boolean; hideRetiredPm?: boolean }) => void;
  isUpdatingSignerDisplay?: boolean;
}

type Tab = 'signers' | 'audit';
type RoleFilter = 'all' | 'SM' | 'PM';
type AuditFilter = 'ALL' | 'CLEAR' | 'RESIGN' | 'REASSIGN' | 'UNDO' | 'SETTINGS';

const UNDO_WINDOW_MS = 8000;

export function SignerManagementDashboard({
  currentUser,
  showToast,
  signerDisplay,
  onChangeSignerDisplay,
  isUpdatingSignerDisplay = false
}: SignerManagementDashboardProps) {
  const { t } = useLanguage();
  const actorEmail = String(currentUser?.email || '').trim().toLowerCase();

  const [tab, setTab] = useState<Tab>('signers');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [signers, setSigners] = useState<SignerRegistryRow[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  // Audit tab state
  const [auditEntries, setAuditEntries] = useState<SignerAuditEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditFilter, setAuditFilter] = useState<AuditFilter>('ALL');

  // Clear-name flow state (8-second deferred dispatch + undo toast)
  const [clearTarget, setClearTarget] = useState<SignerRegistryRow | null>(null);
  const [undoSeconds, setUndoSeconds] = useState(0);
  const undoTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const dispatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoSignerNameRef = useRef('');
  const [clearing, setClearing] = useState(false);

  // Resign modal state
  const [resignTarget, setResignTarget] = useState<SignerRegistryRow | null>(null);
  const [resigning, setResigning] = useState(false);

  // Reassign wizard state
  const [reassignTarget, setReassignTarget] = useState<SignerRegistryRow | null>(null);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [successorName, setSuccessorName] = useState('');
  // REASSIGN is restricted to the pending scope (audit guardrail): the
  // backend rejects any other scope, so the wizard only offers 'pending'.
  const [scope, setScope] = useState<'all' | 'pending' | 'project'>('pending');
  const [projectCode, setProjectCode] = useState('');
  const [reassigning, setReassigning] = useState(false);

  const loadRegistry = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const rows = await fetchSignerRegistry(actorEmail);
      setSigners(rows);
      // Keep the frontend scan-page registry snapshot in sync with the
      // backend registry (documented trade-off: bundled default + live read).
      setSignerRegistry(rows.map(r => ({ name: r.name, role: r.role === 'PM' ? 'PM' : 'SM', status: r.status })));
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
      setSigners([]);
    } finally {
      setLoading(false);
    }
  }, [actorEmail]);

  const loadAudit = useCallback(async () => {
    setAuditLoading(true);
    try {
      const entries = await fetchSignerAudit(actorEmail);
      setAuditEntries(entries);
    } catch (e) {
      setAuditEntries([]);
      showToast(e instanceof Error ? e.message : String(e), 'err');
    } finally {
      setAuditLoading(false);
    }
  }, [actorEmail]);

  useEffect(() => { loadRegistry(); }, [loadRegistry]);
  useEffect(() => {
    if (tab === 'audit' && !auditEntries.length && !auditLoading) loadAudit();
  }, [tab, auditEntries.length, auditLoading, loadAudit]);

  // Countdown cleanup on unmount.
  useEffect(() => () => {
    if (undoTimerRef.current) clearInterval(undoTimerRef.current);
    if (dispatchTimerRef.current) clearTimeout(dispatchTimerRef.current);
  }, []);

  const counts = useMemo(() => ({
    total: signers.length,
    active: signers.filter(s => s.status === 'ACTIVE').length,
    resigned: signers.filter(s => s.status === 'RESIGNED').length
  }), [signers]);

  const filteredSigners = useMemo(() => {
    const q = search.trim().toLowerCase();
    return signers.filter(s => {
      if (q && !s.name.toLowerCase().includes(q)) return false;
      if (roleFilter === 'SM' && s.role.indexOf('SM') === -1) return false;
      if (roleFilter === 'PM' && s.role.indexOf('PM') === -1) return false;
      return true;
    });
  }, [signers, search, roleFilter]);

  const filteredAudit = useMemo(() => {
    if (auditFilter === 'ALL') return auditEntries;
    return auditEntries.filter(e => e.action === auditFilter);
  }, [auditEntries, auditFilter]);

  // -------------------------------------------------------------------
  // Action 1 — Clear Name: reversible within 8 seconds.
  // Mechanism: the confirm modal runs a DRY RUN; when the user confirms,
  // the 8-second undo toast appears and the EXECUTE is deferred until the
  // window closes. "Undo" within the window cancels the pending dispatch
  // (nothing was written yet) and logs the undo as its own audit entry. If
  // the countdown reaches 0, the deferred bulk execute runs with the
  // dry-run's runId so an interrupted run can resume.
  // -------------------------------------------------------------------
  const runClear = useCallback(async (signer: SignerRegistryRow) => {
    setClearing(true);
    const role: 'SM' | 'PM' = signer.role === 'PM' ? 'PM' : 'SM';
    try {
      const dry = await signerDryRun(actorEmail, 'CLEAR', {
        signerName: signer.name, role, scope: 'all'
      });
      if (!dry.affectedCount) {
        showToast(t('sm_empty_body'), 'info');
        setClearTarget(null);
        return;
      }
      const runId = dry.runId;
      undoSignerNameRef.current = signer.name;
      setClearTarget(null);
      setUndoSeconds(8);
      undoTimerRef.current = setInterval(() => setUndoSeconds(s => Math.max(0, s - 1)), 1000);
      dispatchTimerRef.current = setTimeout(async () => {
        if (undoTimerRef.current) clearInterval(undoTimerRef.current);
        try {
          const res = await signerExecute(actorEmail, 'CLEAR', { signerName: signer.name, role, scope: 'all' }, runId);
          let done = res;
          if (res.resumable) {
            // Time budget hit: resume the same run until it completes.
            done = await signerExecute(actorEmail, 'CLEAR', { signerName: signer.name, role, scope: 'all' }, runId);
          }
          showToast(`${signer.name} — ${done.affectedCount} records`, 'ok');
        } catch (e) {
          showToast(e instanceof Error ? e.message : String(e), 'err');
        } finally {
          setUndoSeconds(0);
          loadRegistry();
        }
      }, UNDO_WINDOW_MS);
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), 'err');
    } finally {
      setClearing(false);
    }
  }, [actorEmail, loadRegistry, showToast, t]);

  const undoClear = useCallback(() => {
    if (undoTimerRef.current) clearInterval(undoTimerRef.current);
    if (dispatchTimerRef.current) clearTimeout(dispatchTimerRef.current);
    const signerName = undoSignerNameRef.current;
    setUndoSeconds(0);
    // The bulk dispatch was cancelled BEFORE it ran — nothing was written.
    // The undo itself is logged as its own audit entry (spec requirement).
    signerLogUndo(actorEmail, signerName, '', 0, false);
    showToast(t('sm_undone_toast'), 'ok');
  }, [actorEmail, showToast, t]);

  // -------------------------------------------------------------------
  // Action 2 — Mark as Resigned (irreversible, registry-only).
  // -------------------------------------------------------------------
  const runResign = useCallback(async (signer: SignerRegistryRow) => {
    setResigning(true);
    try {
      await signerMarkResigned(actorEmail, signer.name, signer.role === 'PM' ? 'PM' : 'SM');
      showToast(`${signer.name} — ${t('sm_resign_title')}`, 'ok');
      setResignTarget(null);
      loadRegistry();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), 'err');
    } finally {
      setResigning(false);
    }
  }, [actorEmail, loadRegistry, showToast, t]);

  // -------------------------------------------------------------------
  // Action 3 — Reassign to Successor (irreversible 3-step wizard).
  // -------------------------------------------------------------------
  const runReassign = useCallback(async () => {
    if (!reassignTarget) return;
    setReassigning(true);
    const opts = {
      signerName: reassignTarget.name,
      role: (reassignTarget.role === 'PM' ? 'PM' : 'SM') as 'SM' | 'PM',
      scope,
      projectCode: scope === 'project' ? projectCode : undefined,
      successorName
    };
    try {
      const dry = await signerDryRun(actorEmail, 'REASSIGN', opts);
      let res = await signerExecute(actorEmail, 'REASSIGN', opts, dry.runId);
      if (res.resumable) {
        res = await signerExecute(actorEmail, 'REASSIGN', opts, dry.runId);
      }
      showToast(`${t('sm_reassign_success_title')} — ${res.affectedCount} records`, 'ok');
      setReassignTarget(null);
      setWizardStep(1);
      setSuccessorName('');
      setScope('pending');
      setProjectCode('');
      loadRegistry();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), 'err');
    } finally {
      setReassigning(false);
    }
  }, [actorEmail, loadRegistry, reassignTarget, scope, projectCode, successorName, showToast, t]);

  const card = 'bg-white rounded-xl border border-slate-200 shadow-sm';
  const pill = (status: string) =>
    status === 'RESIGNED' ? 'bg-amber-100 text-amber-800'
      : status === 'CLEARED' ? 'bg-slate-100 text-slate-600'
      : 'bg-emerald-100 text-emerald-800';

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Navy gradient banner (binding design system) */}
      <div className="bg-gradient-to-r from-[#00204A] via-[#002f6b] to-[#0F9E8E]">
        <div className="max-w-6xl mx-auto px-6 py-8">
          <div className="flex items-center gap-4">
            <div className="bg-white/15 rounded-xl p-3"><UserCheck2 className="text-white" size={26} /></div>
            <div>
              <h1 className="text-white text-xl font-bold tracking-tight">{t('sm_hdr_title')}</h1>
              <p className="text-white/80 text-sm mt-0.5">{t('sm_hdr_subtitle')}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6">
        {/* Safety banner */}
        <div className="mb-4 flex gap-3 items-start bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          <AlertTriangle className="text-amber-500 mt-0.5 shrink-0" size={18} />
          <div>
            <p className="text-amber-900 font-semibold text-sm">{t('sm_safety_title')}</p>
            <p className="text-amber-800 text-sm">{t('sm_safety_body')}</p>
          </div>
        </div>

        {/* Global separate SM / PM display controls (Super Admin -> all users follow) */}
        {signerDisplay && onChangeSignerDisplay && (
          <div className={`${card} p-4 mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3`}>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#00204A]">{t('sm_audit_settings')}</p>
              <p className="text-xs text-slate-500 mt-0.5">{t('sm_hide_global_note')}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={isUpdatingSignerDisplay}
                onClick={() => onChangeSignerDisplay({ hideRetiredSm: !signerDisplay.hideRetiredSm })}
                title={t('sm_hide_retired_sm_title')}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold transition disabled:opacity-50 ${
                  signerDisplay.hideRetiredSm
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span>{t('sm_hide_retired_sm_label').replace(/:$/, '')}</span>
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                  signerDisplay.hideRetiredSm ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}>
                  {signerDisplay.hideRetiredSm ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                type="button"
                disabled={isUpdatingSignerDisplay}
                onClick={() => onChangeSignerDisplay({ hideRetiredPm: !signerDisplay.hideRetiredPm })}
                title={t('sm_hide_retired_pm_title')}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold transition disabled:opacity-50 ${
                  signerDisplay.hideRetiredPm
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span>{t('sm_hide_retired_pm_label').replace(/:$/, '')}</span>
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                  signerDisplay.hideRetiredPm ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}>
                  {signerDisplay.hideRetiredPm ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 mb-4 bg-slate-100 rounded-lg p-1 w-fit">
          <button onClick={() => setTab('signers')} className={tab === 'signers' ? 'bg-white shadow-sm text-[#00204A]' : 'text-slate-500'} style={{ borderRadius: 8, padding: '8px 20px', fontWeight: 600, fontSize: 14 }}>
            {t('sm_tab_signers')}
          </button>
          <button onClick={() => setTab('audit')} className={tab === 'audit' ? 'bg-white shadow-sm text-[#00204A]' : 'text-slate-500'} style={{ borderRadius: 8, padding: '8px 20px', fontWeight: 600, fontSize: 14 }}>
            {t('sm_tab_audit')}
          </button>
        </div>

        {tab === 'signers' && (
          <>
            {/* Summary cards */}
            <div className="grid grid-cols-3 gap-4 mb-4">
              {[
                { label: t('sm_stat_total'), value: counts.total, color: 'text-[#00204A]' },
                { label: t('sm_stat_active'), value: counts.active, color: 'text-emerald-600' },
                { label: t('sm_stat_resigned'), value: counts.resigned, color: 'text-amber-600' }
              ].map(c => (
                <div key={c.label} className={`${card} p-4`}>
                  <p className="text-slate-500 text-xs font-medium">{c.label}</p>
                  <p className={`text-2xl font-bold mt-1 ${c.color}`}>{c.value}</p>
                </div>
              ))}
            </div>

            {/* Search + role filter */}
            <div className="flex gap-3 mb-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder={t('sm_search_placeholder')}
                  className="w-full bg-white border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F9E8E]" />
              </div>
              <select value={roleFilter} onChange={e => setRoleFilter(e.target.value as RoleFilter)}
                className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm">
                <option value="all">{t('sm_filter_all')}</option>
                <option value="SM">{t('sm_filter_sm')}</option>
                <option value="PM">{t('sm_filter_pm')}</option>
              </select>
            </div>

            {/* Loading / error / empty states */}
            {loading && (
              <div className={`${card} p-10 text-center`}>
                <div className="inline-block w-6 h-6 border-2 border-[#0F9E8E] border-t-transparent rounded-full animate-spin" />
                <p className="text-slate-500 text-sm mt-3">{t('sm_loading')}</p>
              </div>
            )}
            {!loading && errorMsg && (
              <div className={`${card} p-10 text-center`}>
                <p className="text-red-600 font-semibold">{t('sm_error_title')}</p>
                <p className="text-slate-500 text-sm mt-1 mb-4">{t('sm_error_body')}</p>
                <button onClick={loadRegistry} className="bg-[#0F9E8E] hover:bg-[#0c8375] text-white text-sm font-semibold px-4 py-2 rounded-lg">{t('sm_error_retry')}</button>
              </div>
            )}
            {!loading && !errorMsg && !filteredSigners.length && (
              <div className={`${card} p-10 text-center`}>
                <UserCheck2 className="mx-auto text-slate-300 mb-2" size={36} />
                <p className="text-slate-700 font-semibold">{t('sm_empty_title')}</p>
                <p className="text-slate-500 text-sm mt-1">{t('sm_empty_body')}</p>
              </div>
            )}

            {/* Signers table */}
            {!loading && !errorMsg && filteredSigners.length > 0 && (
              <div className={`${card} overflow-hidden`}>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500 uppercase tracking-wide bg-slate-50">
                      <th className="px-4 py-3 font-semibold">{t('sm_col_name')}</th>
                      <th className="px-4 py-3 font-semibold">{t('sm_col_role')}</th>
                      <th className="px-4 py-3 font-semibold">{t('sm_col_vouchers')}</th>
                      <th className="px-4 py-3 font-semibold">{t('sm_col_status')}</th>
                      <th className="px-4 py-3 font-semibold">{t('sm_col_projects')}</th>
                      <th className="px-4 py-3 font-semibold text-right">{t('sm_col_actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSigners.map(s => (
                      <tr key={s.name} className="border-t border-slate-100 hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-[#00204A]">{s.name}</td>
                        <td className="px-4 py-3 text-slate-600">{s.role}</td>
                        <td className="px-4 py-3 text-slate-600">{s.voucherCount}</td>
                        <td className="px-4 py-3"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${pill(s.status)}`}>{s.status}</span></td>
                        <td className="px-4 py-3 text-slate-500 text-xs">{s.projects.join(', ') || '—'}</td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-2">
                            <button onClick={() => setClearTarget(s)} disabled={s.status === 'CLEARED'}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 disabled:opacity-40">
                              <Eraser size={13} /> {t('sm_action_clear')}
                            </button>
                            <button onClick={() => setResignTarget(s)} disabled={s.status === 'RESIGNED'}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 disabled:opacity-40">
                              <UserMinus size={13} /> {t('sm_action_resign')}
                            </button>
                            <button onClick={() => { setReassignTarget(s); setWizardStep(1); }} disabled={s.status === 'CLEARED'}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F9E8E] hover:bg-teal-50 border border-teal-200 rounded-lg px-2.5 py-1.5 disabled:opacity-40">
                              <ArrowRightLeft size={13} /> {t('sm_action_reassign')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {tab === 'audit' && (
          <>
            <div className="flex gap-2 mb-4 flex-wrap">
              {(['ALL', 'CLEAR', 'RESIGN', 'REASSIGN', 'UNDO', 'SETTINGS'] as AuditFilter[]).map(f => (
                <button key={f} onClick={() => setAuditFilter(f)}
                  className={auditFilter === f ? 'bg-[#00204A] text-white' : 'bg-white text-slate-600 border border-slate-200'}
                  style={{ borderRadius: 999, padding: '6px 14px', fontWeight: 600, fontSize: 12 }}>
                  {f === 'ALL' ? t('sm_audit_all') : t(('sm_audit_' + f.toLowerCase()) as keyof Translations)}
                </button>
              ))}
            </div>

            {auditLoading && (
              <div className={`${card} p-10 text-center`}>
                <div className="inline-block w-6 h-6 border-2 border-[#0F9E8E] border-t-transparent rounded-full animate-spin" />
              </div>
            )}
            {!auditLoading && !filteredAudit.length && (
              <div className={`${card} p-10 text-center`}>
                <p className="text-slate-700 font-semibold">{t('sm_audit_empty_title')}</p>
                <p className="text-slate-500 text-sm mt-1">{t('sm_audit_empty_body')}</p>
              </div>
            )}
            {!auditLoading && filteredAudit.length > 0 && (
              <div className={`${card} overflow-x-auto`}>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500 uppercase tracking-wide bg-slate-50">
                      <th className="px-4 py-3 font-semibold">{t('sm_audit_col_time')}</th>
                      <th className="px-4 py-3 font-semibold">{t('sm_audit_col_admin')}</th>
                      <th className="px-4 py-3 font-semibold">{t('sm_audit_col_action')}</th>
                      <th className="px-4 py-3 font-semibold">{t('sm_audit_col_signer')}</th>
                      <th className="px-4 py-3 font-semibold">{t('sm_audit_col_old')}</th>
                      <th className="px-4 py-3 font-semibold">{t('sm_audit_col_new')}</th>
                      <th className="px-4 py-3 font-semibold">{t('sm_audit_col_records')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAudit.map((e, i) => (
                      <tr key={i} className="border-t border-slate-100 hover:bg-slate-50">
                        <td className="px-4 py-3 text-slate-500 text-xs whitespace-nowrap">{e.time}</td>
                        <td className="px-4 py-3 text-slate-600">{e.admin}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                            e.action === 'CLEAR' ? 'bg-red-100 text-red-700'
                              : e.action === 'RESIGN' ? 'bg-amber-100 text-amber-700'
                                : e.action === 'REASSIGN' ? 'bg-blue-100 text-blue-700'
                                  : 'bg-slate-100 text-slate-600'}`}>
                            {e.action}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-medium text-[#00204A]">{e.signer}</td>
                        <td className="px-4 py-3 text-slate-500">{e.oldValue || '—'}</td>
                        <td className="px-4 py-3 text-slate-600">{e.newValue || '—'}</td>
                        <td className="px-4 py-3 text-slate-600">{e.records}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      {/* Clear Name confirm modal */}
      <AnimatePresence>
        {clearTarget && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <motion.div initial={{ scale: 0.96, y: 8 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96, opacity: 0 }}
              className="bg-white rounded-2xl max-w-md w-full overflow-hidden">
              <div className="p-6">
                <h3 className="text-lg font-bold text-[#00204A]">{t('sm_clear_title')}</h3>
                <p className="text-sm text-slate-600 mt-3">{t('sm_clear_body1')}</p>
                <p className="text-sm text-slate-600 mt-2">{t('sm_clear_body2')}</p>
                <p className="text-sm text-slate-600 mt-2">{t('sm_clear_body3')}</p>
              </div>
              <div className="bg-slate-50 px-6 py-4 flex justify-end gap-3">
                <button onClick={() => setClearTarget(null)} className="text-sm font-semibold text-slate-600 hover:text-slate-800">{t('sm_clear_cancel')}</button>
                <button disabled={clearing} onClick={() => runClear(clearTarget)}
                  className="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-semibold px-4 py-2 rounded-lg">{t('sm_clear_confirm')}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 8-second undo toast with countdown */}
      <AnimatePresence>
        {undoSeconds > 0 && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="fixed bottom-6 right-6 z-50 bg-[#00204A] text-white rounded-xl shadow-xl px-4 py-3 flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Undo2 size={16} className="text-[#7ee3d3]" />
              <span className="text-sm">{t('sm_clear_toast')}</span>
              <span className="text-sm font-bold text-[#7ee3d3]">{t('sm_clear_countdown', { n: undoSeconds })}</span>
            </div>
            <button onClick={undoClear} className="bg-[#0F9E8E] hover:bg-[#0c8375] text-white text-xs font-bold px-3 py-1.5 rounded-lg">
              {t('sm_clear_undo')}
            </button>
            <button onClick={() => setUndoSeconds(0)} className="text-white/60 hover:text-white"><X size={14} /></button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mark as Resigned modal */}
      <AnimatePresence>
        {resignTarget && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <motion.div initial={{ scale: 0.96, y: 8 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96, opacity: 0 }}
              className="bg-white rounded-2xl max-w-md w-full overflow-hidden">
              <div className="p-6">
                <h3 className="text-lg font-bold text-[#00204A]">{t('sm_resign_title')}</h3>
                <p className="text-sm text-slate-600 mt-3">{t('sm_resign_body1')}</p>
                <p className="text-sm text-slate-600 mt-2">{t('sm_resign_body2')}</p>
                <p className="text-sm text-slate-600 mt-2">{t('sm_resign_body3')}</p>
                <div className="mt-4 bg-slate-50 rounded-lg p-4">
                  <p className="text-xs text-slate-500 uppercase tracking-wide font-semibold">{t('sm_resign_preview')}</p>
                  <div className="flex items-center gap-3 mt-2 text-sm">
                    <span className="text-slate-700 line-through">{t('sm_resign_before')}</span>
                    <span>→</span>
                    <span className="font-semibold text-amber-700">{t('sm_resign_after')}</span>
                  </div>
                </div>
              </div>
              <div className="bg-slate-50 px-6 py-4 flex justify-end gap-3">
                <button onClick={() => setResignTarget(null)} className="text-sm font-semibold text-slate-600 hover:text-slate-800">{t('sm_resign_cancel')}</button>
                <button disabled={resigning} onClick={() => runResign(resignTarget)}
                  className="bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-sm font-semibold px-4 py-2 rounded-lg">{t('sm_resign_confirm')}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reassign 3-step wizard */}
      <AnimatePresence>
        {reassignTarget && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <motion.div initial={{ scale: 0.96, y: 8 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96, opacity: 0 }}
              className="bg-white rounded-2xl max-w-lg w-full overflow-hidden">
              <div className="p-6">
                {/* Step header */}
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-[#00204A]">
                    {wizardStep === 1 ? t('sm_reassign_step1_title') : wizardStep === 2 ? t('sm_reassign_step2_title') : t('sm_reassign_step3_title')}
                  </h3>
                  <span className="text-xs font-semibold text-[#0F9E8E]">
                    {wizardStep === 1 ? t('sm_reassign_step1_of') : wizardStep === 2 ? t('sm_reassign_step2_of') : t('sm_reassign_step3_of')}
                  </span>
                </div>
                <div className="flex gap-1 mb-5">
                  {[1, 2, 3].map(i => (
                    <div key={i} className={`h-1.5 flex-1 rounded-full ${i <= wizardStep ? 'bg-[#0F9E8E]' : 'bg-slate-200'}`} />
                  ))}
                </div>

                {wizardStep === 1 && (
                  <div>
                    <p className="text-sm text-slate-600 mb-3">{t('sm_reassign_from')} <span className="font-semibold text-[#00204A]">{reassignTarget.name}</span></p>
                    <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{t('sm_reassign_to')}</label>
                    <input value={successorName} onChange={e => setSuccessorName(e.target.value)} placeholder={t('sm_reassign_select_placeholder')}
                      className="mt-1 w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F9E8E]" />
                    <p className="text-xs text-slate-400 mt-2">{t('sm_reassign_helper')}</p>
                  </div>
                )}

                {wizardStep === 2 && (
                  <div>
                    {(['pending'] as const).map(s => (
                      <label key={s} className="flex items-start gap-3 border border-slate-200 rounded-lg p-3 mb-2 cursor-pointer hover:bg-slate-50">
                        <input type="radio" checked={scope === s} onChange={() => setScope(s)} className="mt-1 accent-[#0F9E8E]" />
                        <div>
                          <p className="text-sm font-semibold text-[#00204A]">{t(`sm_scope_${s}`)}</p>
                          <p className="text-xs text-slate-500">{t(`sm_scope_${s}_desc`)}</p>
                        </div>
                      </label>
                    ))}
                    {scope === 'project' && (
                      <div className="mt-2">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{t('sm_scope_project_label')}</label>
                        <input value={projectCode} onChange={e => setProjectCode(e.target.value.toUpperCase())} placeholder={t('sm_scope_project_label')}
                          className="mt-1 w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F9E8E]" />
                      </div>
                    )}
                  </div>
                )}

                {wizardStep === 3 && (
                  <div className="text-sm">
                    <div className="bg-slate-50 rounded-lg p-4 space-y-2">
                      <div className="flex justify-between"><span className="text-slate-500">{t('sm_review_from')}</span><span className="font-semibold text-[#00204A]">{reassignTarget.name}</span></div>
                      <div className="flex justify-between"><span className="text-slate-500">{t('sm_review_to')}</span><span className="font-semibold text-[#0F9E8E]">{successorName}</span></div>
                      <div className="flex justify-between"><span className="text-slate-500">{t('sm_review_scope')}</span><span className="font-semibold text-slate-700">{t(`sm_scope_${scope}`)}</span></div>
                      {scope === 'project' && <div className="flex justify-between"><span className="text-slate-500">{t('sm_scope_project_label')}</span><span className="font-semibold text-slate-700">{projectCode}</span></div>}
                      <div className="flex justify-between"><span className="text-slate-500">{t('sm_review_count')}</span><span className="font-semibold text-slate-700">{reassignTarget.voucherCount}</span></div>
                    </div>
                    <div className="flex gap-2 items-start bg-red-50 border border-red-200 rounded-lg p-3 mt-4">
                      <AlertTriangle className="text-red-500 mt-0.5 shrink-0" size={16} />
                      <p className="text-xs text-red-700">{t('sm_review_warning')}</p>
                    </div>
                  </div>
                )}
              </div>
              <div className="bg-slate-50 px-6 py-4 flex justify-between">
                <button onClick={() => (wizardStep === 1 ? setReassignTarget(null) : setWizardStep(w => (w - 1) as 1 | 2 | 3))}
                  className="text-sm font-semibold text-slate-600 hover:text-slate-800">{wizardStep === 1 ? t('sm_reassign_cancel') : t('sm_reassign_back')}</button>
                {wizardStep < 3 ? (
                  <button disabled={wizardStep === 1 && !successorName.trim()} onClick={() => setWizardStep(w => (w + 1) as 2 | 3)}
                    className="bg-[#0F9E8E] hover:bg-[#0c8375] disabled:opacity-50 text-white text-sm font-semibold px-5 py-2 rounded-lg">{t('sm_reassign_next')}</button>
                ) : (
                  <button disabled={reassigning} onClick={runReassign}
                    className="bg-[#00204A] hover:bg-[#001639] disabled:opacity-50 text-white text-sm font-semibold px-5 py-2 rounded-lg">{t('sm_reassign_confirm')}</button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

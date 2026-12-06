/**
 * GATE Frontend Phase 2 (v3.17.2) — CreateProjectModal.
 *
 * Super-Admin-only form behind the existing ProjectsList "Create Project"
 * button (Phase 1 wired the button to a toast handoff). Calls the real
 * webhook `create_project` action (authKey + session token + isSuperAdmin_
 * enforced server-side) and hands the created project back to the caller,
 * which refreshes the project registry.
 *
 * Design tokens: ZERO new — modal shell, inputs and footer buttons copy the
 * existing ProjectAssignmentModal patterns (#00204A/#002B7F, rounded-2xl,
 * slate scale). Backend status enum: ACTIVE / ARCHIVED / PENDING.
 */
import React, { useState } from 'react';
import { useLanguage } from '../utils/i18n';
import {
  ScopingProject,
  createProjectViaWebhook,
  validateProjectCodeClient
} from '../services/projectScopingService';
import { AnimatedModalBackdrop, AnimatedModalCard } from './MotionPrimitives';

const PROJECT_STATUS_OPTIONS = ['ACTIVE', 'ARCHIVED', 'PENDING'];

interface CreateProjectModalProps {
  onClose: () => void;
  /** Fired after the server confirms creation; caller refreshes the list. */
  onCreated: (project: ScopingProject) => void;
}

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({ onClose, onCreated }) => {
  const { t } = useLanguage();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [site, setSite] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const [adminEmail, setAdminEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const inputCls =
    'w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 outline-none focus:border-[#002B7F] focus:bg-white transition placeholder:text-slate-400';

  const handleSubmit = async () => {
    if (saving) return;
    setError('');
    const codeErr = validateProjectCodeClient(code);
    if (codeErr) { setError(codeErr); return; }
    if (!name.trim()) { setError('Nama proyek wajib diisi.'); return; }
    setSaving(true);
    const res = await createProjectViaWebhook({
      projectCode: code,
      projectName: name,
      site,
      status,
      adminEmail
    });
    setSaving(false);
    if (res.success && res.project) {
      onCreated(res.project);
      return;
    }
    setError(res.message || 'Pembuatan proyek gagal.');
  };

  return (
    <AnimatedModalBackdrop
      ariaLabelledBy="create-project-title"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={e => { if (e.target === e.currentTarget && !saving) onClose(); }}
    >
      <AnimatedModalCard className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 space-y-4 shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 text-[#00204A]">
            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center flex-shrink-0">
              {/* Inline Building icon (lucide shape) — no lucide-react import
                  in this file, keeping the tsc surface unchanged. */}
              <svg className="w-4 h-4 text-blue-700" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect width="16" height="20" x="4" y="2" rx="2" ry="2" />
                <path d="M9 22v-4h6v4" />
                <path d="M8 6h.01" /><path d="M16 6h.01" /><path d="M12 6h.01" />
                <path d="M12 10h.01" /><path d="M12 14h.01" />
                <path d="M16 10h.01" /><path d="M16 14h.01" />
                <path d="M8 10h.01" /><path d="M8 14h.01" />
              </svg>
            </div>
            <h3 id="create-project-title" className="font-bold text-sm">{t.createProject}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 transition"
            aria-label="Tutup"
          >
            {/* Inline X icon (lucide shape) — avoids adding a lucide-react
                import in this new file (keeps the tsc surface unchanged). */}
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{t.projCode}</label>
              <input
                value={code}
                onChange={e => setCode(e.target.value.toUpperCase())}
                placeholder="26IN07"
                maxLength={20}
                disabled={saving}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{t.projectStatus}</label>
              <select
                value={status}
                onChange={e => setStatus(e.target.value)}
                disabled={saving}
                className={inputCls}
              >
                {PROJECT_STATUS_OPTIONS.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{t.projectName}</label>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Tower B Jakarta"
              disabled={saving}
              className={inputCls}
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{t.projSite}</label>
            <input
              value={site}
              onChange={e => setSite(e.target.value)}
              placeholder="Jakarta"
              disabled={saving}
              className={inputCls}
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{t.projectAdmin} (email)</label>
            <input
              value={adminEmail}
              onChange={e => setAdminEmail(e.target.value)}
              placeholder="admin.proyek@geotekindo.com"
              disabled={saving}
              className={inputCls}
            />
          </div>

          {error && (
            <p className="text-[11px] font-semibold text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className={`btn-tactile px-4 py-2 rounded-xl font-bold text-xs shadow-xs flex items-center gap-1.5 ${
              saving
                ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                : 'bg-[#00204A] hover:bg-[#002B7F] text-white'
            }`}
          >
            {/* Inline Plus icon (lucide shape) — no lucide-react import in
                this file, keeping the tsc surface unchanged. */}
            <svg className="w-3.5 h-3.5 text-teal-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="M12 5v14" />
            </svg>
            <span>{saving ? 'Menyimpan…' : t.createProject}</span>
          </button>
        </div>
      </AnimatedModalCard>
    </AnimatedModalBackdrop>
  );
};

/**
 * GATE MVP Frontend Phase 1 — ProjectAssignmentModal (flag-gated surface 5 companion).
 *
 * Assign which projects a user can access, opened from the "Project Access"
 * column in Manage Users (only rendered when PROJECT_SCOPING_ENABLED is ON).
 *
 * Kit behavior contract:
 *   - ALL checkbox visible when canAssignAll; checking ALL disables the
 *     individual checkboxes (opacity-50) and clears individual selection.
 *   - Case-insensitive search on project code + name.
 *   - Save stays disabled until the selection actually changes.
 *   - canRemove=false → individual checkboxes are read-only.
 *
 * Phase 1 persistence is LOCAL ONLY (toast + close); the Phase 2 handoff is
 * the backend project-access fields via update_user. Design tokens: ZERO new
 * — modal shell, badges and buttons copied from the existing add/edit user
 * modal in UserManagementDashboard.
 */
import React, { useMemo, useState } from 'react';
import { Shield, Search, Check, X } from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { UserProfile } from '../types';
import { ScopingProject } from '../services/projectScopingService';
import { AnimatedModalBackdrop, AnimatedModalCard } from './MotionPrimitives';

interface ProjectAssignmentModalProps {
  user: UserProfile;
  projects: ScopingProject[];
  selectedProjects: string[] | 'ALL';
  canAssignAll: boolean;
  canRemove: boolean;
  onSave: (next: string[] | 'ALL') => void;
  onClose: () => void;
}

export const ProjectAssignmentModal: React.FC<ProjectAssignmentModalProps> = ({
  user,
  projects,
  selectedProjects,
  canAssignAll,
  canRemove,
  onSave,
  onClose
}) => {
  const { t } = useLanguage();

  const initialAll = selectedProjects === 'ALL';
  const initialSet = useMemo(
    () => new Set(selectedProjects === 'ALL' ? [] : selectedProjects),
    [selectedProjects]
  );

  const [allChecked, setAllChecked] = useState(initialAll);
  const [selected, setSelected] = useState<Set<string>>(initialSet);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      p => p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)
    );
  }, [projects, query]);

  // Dirty check — save is disabled until the selection actually changes.
  const dirty = allChecked !== initialAll || !setsEqual(selected, initialSet);

  const toggle = (code: string) => {
    if (allChecked || !canRemove) return;
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const handleSave = () => {
    if (!dirty) return;
    onSave(allChecked ? 'ALL' : Array.from(selected));
  };

  return (
    <AnimatedModalBackdrop
      ariaLabelledBy="um-project-access-title"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <AnimatedModalCard className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 space-y-4 shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 text-[#00204A]">
            <Shield className="w-5 h-5 text-teal-600" />
            <div>
              <h3 id="um-project-access-title" className="font-bold text-base">{t.assignProjectAccess}</h3>
              <p className="text-[11px] text-slate-500 font-normal">{user.name} · {user.email}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t.searchProjects}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-800 outline-none focus:border-teal-500 focus:bg-white font-medium"
          />
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {/* ALL option — always visible when canAssignAll */}
          {canAssignAll && (
            <label className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition ${allChecked ? 'border-teal-300 bg-teal-50/60' : 'border-slate-200 bg-slate-50/50'} ${canRemove ? 'cursor-pointer hover:border-teal-300' : 'cursor-default'}`}>
              <input
                type="checkbox"
                checked={allChecked}
                disabled={!canRemove}
                onChange={e => {
                  setAllChecked(e.target.checked);
                  if (e.target.checked) setSelected(new Set());
                }}
                className="rounded accent-[#0F9E8E] w-4 h-4"
              />
              <span className="text-xs font-bold text-[#00204A]">{t.allProjects}</span>
            </label>
          )}

          {filtered.map(p => (
            <label
              key={p.code}
              className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition ${
                allChecked ? 'opacity-50 ' : ''
              }${!allChecked && selected.has(p.code) ? 'border-teal-300 bg-teal-50/60' : 'border-slate-200 bg-slate-50/50'} ${
                allChecked || !canRemove ? 'cursor-default' : 'cursor-pointer hover:border-teal-300'
              }`}
            >
              <input
                type="checkbox"
                checked={allChecked ? false : selected.has(p.code)}
                disabled={allChecked || !canRemove}
                onChange={() => toggle(p.code)}
                className="rounded accent-[#0F9E8E] w-4 h-4"
              />
              <span className="font-mono font-bold text-xs text-slate-800">{p.code}</span>
              <span className="text-xs text-slate-500 truncate">{p.name}</span>
            </label>
          ))}

          {filtered.length === 0 && (
            <p className="text-[11px] text-slate-400 italic text-center py-3">{t.noProjectsYet}</p>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-500">
            {allChecked
              ? t.allProjects
              : t('selectedNProjects', { n: selected.size })}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!dirty}
              className={`btn-tactile px-4 py-2 rounded-xl font-bold text-xs shadow-xs flex items-center gap-1.5 ${
                dirty
                  ? 'bg-[#00204A] hover:bg-[#002B7F] text-white'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Check className="w-3.5 h-3.5 text-teal-300" />
              <span>Simpan</span>
            </button>
          </div>
        </div>
      </AnimatedModalCard>
    </AnimatedModalBackdrop>
  );
};

function setsEqual(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
}

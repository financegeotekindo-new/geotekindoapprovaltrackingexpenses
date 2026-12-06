/**
 * GATE MVP Frontend Phase 1 — ProjectsList (flag-gated surfaces 2 & 7).
 *
 * Project master table from the UI kit. Mounted by App.tsx in the dedicated
 * 'projects' tab (surface 2, Admin-or-above, flag ON) and embedded in the
 * Settings "Projects" section (surface 7: Super Admin full, Admin read-only,
 * Project Admin not rendered) — both ONLY when PROJECT_SCOPING_ENABLED is ON.
 *
 * Kit columns: Code / Name / Site / Status / Project Admin / Created / Actions.
 * Phase 1 Actions column is read-only (viewOnly badge); project creation is a
 * Super-Admin-only button whose handler is a Phase 2 handoff.
 *
 * Design tokens: ZERO new — table and badge patterns copied from the existing
 * transactions table and role badges.
 */
import React from 'react';
import { Building, Plus } from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { ScopingProject } from '../services/projectScopingService';

interface ProjectsListProps {
  projects: ScopingProject[];
  /** Super Admin only (kit). Phase 1: enables the Create Project button. */
  canCreate?: boolean;
  /** Phase 2 handoff — Phase 1 shows an info toast when wired. */
  onCreate?: () => void;
}

export const ProjectsList: React.FC<ProjectsListProps> = ({
  projects,
  canCreate = false,
  onCreate
}) => {
  const { t } = useLanguage();

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 border-b border-slate-200">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center flex-shrink-0">
            <Building className="w-4 h-4 text-blue-700" />
          </div>
          <div>
            <h4 className="font-bold text-xs text-[#00204A]">{t.projects}</h4>
            <p className="text-[11px] text-slate-500">{t('totalNProjects', { n: projects.length })}</p>
          </div>
        </div>
        {canCreate && onCreate ? (
          <button
            type="button"
            onClick={onCreate}
            className="btn-tactile px-3.5 py-2 rounded-lg bg-[#00204A] hover:bg-[#002B7F] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.createProject}</span>
          </button>
        ) : (
          <span className="px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-500 text-[10px] font-bold uppercase tracking-wider self-start sm:self-auto">
            {t.viewOnly}
          </span>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
            <tr>
              {/* projCode / projSite: kit keys projectCode / projectSite renamed —
                  those names already exist in v3.16.3 with different values
                  ('Proyek'/'Project') and existing keys are never modified. */}
              <th className="py-2.5 px-3">{t.projCode}</th>
              <th className="py-2.5 px-3">{t.projectName}</th>
              <th className="py-2.5 px-3">{t.projSite}</th>
              <th className="py-2.5 px-3">{t.projectStatus}</th>
              <th className="py-2.5 px-3">{t.projectAdmin}</th>
              <th className="py-2.5 px-3">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {projects.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-slate-400 italic">
                  {t.noProjectsYet}
                </td>
              </tr>
            ) : (
              projects.map(p => (
                <tr key={p.code} className="hover:bg-slate-50/80 transition">
                  <td className="py-2.5 px-3 font-mono font-bold text-[#00204A] whitespace-nowrap">{p.code}</td>
                  <td className="py-2.5 px-3 font-semibold text-slate-800">{p.name}</td>
                  <td className="py-2.5 px-3 text-slate-600">{p.site || '-'}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                        p.status === 'archived'
                          ? 'bg-slate-100 border-slate-200 text-slate-500'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${p.status === 'archived' ? 'bg-slate-400' : 'bg-emerald-500'}`} />
                      {p.status === 'archived' ? t.archived : t.active}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">{p.projectAdminEmail || '-'}</td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">{p.createdAt || '-'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

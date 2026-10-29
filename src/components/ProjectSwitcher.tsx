/**
 * GATE MVP Frontend Phase 1 — ProjectSwitcher (flag-gated surface 1).
 *
 * Top-bar project scope switcher from the UI kit. Rendered by App.tsx ONLY
 * when PROJECT_SCOPING_ENABLED resolves ON and more than one accessible
 * project exists; renders null otherwise (zero DOM when OFF or single-project).
 *
 * Design tokens: ZERO new — reuses existing #00204A navy, slate scale,
 * rounded-lg, font-mono patterns already present in the header.
 *
 * Phase 2 handoff: `projects` comes from the real Projects tab and the
 * chosen scope drives transaction filtering (Phase 1 is display-only).
 */
import React from 'react';
import { Layers, ChevronDown } from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { ScopingProject } from '../services/projectScopingService';

interface ProjectSwitcherProps {
  currentProject: string; // 'ALL' or a project code
  projects: ScopingProject[];
  onChange: (code: string) => void;
  variant?: 'full' | 'compact' | 'chip';
}

export const ProjectSwitcher: React.FC<ProjectSwitcherProps> = ({
  currentProject,
  projects,
  onChange,
  variant = 'full'
}) => {
  const { t } = useLanguage();

  // Kit rule: render only when there is more than one accessible project.
  if (!projects || projects.length <= 1) return null;

  const compact = variant !== 'full';

  return (
    <div className="relative flex items-center flex-shrink-0">
      <Layers className="pointer-events-none absolute left-2 w-3.5 h-3.5 text-[#0F9E8E]" />
      <select
        value={currentProject}
        onChange={e => onChange(e.target.value)}
        title={t.selectProject}
        aria-label={t.selectProject}
        className={`appearance-none pl-7 pr-7 rounded-lg bg-slate-100 border border-slate-200 text-[#00204A] font-bold font-mono outline-none focus:border-teal-500 focus:bg-white transition cursor-pointer max-w-[160px] sm:max-w-[200px] truncate ${
          compact ? 'h-8 text-[11px]' : 'h-8 sm:h-9 text-xs'
        }`}
      >
        <option value="ALL">{t.allProjects}</option>
        {projects.map(p => (
          <option key={p.code} value={p.code}>
            {p.code} · {p.name}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 w-3.5 h-3.5 text-slate-400" />
    </div>
  );
};

/**
 * GATE MVP Frontend Phase 1 — ProjectCashOnHandCard (flag-gated surface 3).
 *
 * Dashboard card showing cash on hand split by project (kit contract):
 *   - one emerald bar per project, width = (amount / maxAmount) * 100
 *   - one slate bar for the unassigned bucket
 *   - consolidated total in the header
 *
 * Rendered by App.tsx ONLY when PROJECT_SCOPING_ENABLED is ON and the active
 * scope is 'ALL'. Design tokens: ZERO new — card pattern copied from
 * SettingsPanel (rounded-xl border-slate-200 shadow-xs), bars use existing
 * emerald-500 / slate-300, amounts via existing formatRupiah.
 *
 * Phase 2 handoff: amounts come from the real per-project cash aggregation;
 * onProjectClick can then route to the project-filtered transaction list.
 */
import React from 'react';
import { Wallet } from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { formatRupiah } from '../utils/formatters';
import { isDemoViewerMaskActive } from '../utils/demoViewerMask';
import { ScopingCashEntry } from '../services/projectScopingService';

interface ProjectCashOnHandCardProps {
  cashByProject: ScopingCashEntry[];
  unassignedAmount: number;
  totalCash: number;
  onProjectClick?: (code: string) => void;
}

export const ProjectCashOnHandCard: React.FC<ProjectCashOnHandCardProps> = ({
  cashByProject,
  unassignedAmount,
  totalCash,
  onProjectClick
}) => {
  const { t } = useLanguage();

  const maxAmount = Math.max(
    1,
    ...cashByProject.map(p => p.amount),
    unassignedAmount
  );

  const bar = (amount: number) =>
    isDemoViewerMaskActive() ? '0%' : `${Math.max(2, Math.round((amount / maxAmount) * 100))}%`;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center flex-shrink-0">
            <Wallet className="w-4 h-4 text-emerald-600" />
          </div>
          <div>
            <h4 className="font-bold text-xs text-[#00204A]">{t.cashOnHandByProject}</h4>
            <p className="text-[11px] text-slate-500">{t('totalNProjects', { n: cashByProject.length })}</p>
          </div>
        </div>
        <span className="font-mono font-bold text-sm text-[#00204A] self-start sm:self-auto">
          {formatRupiah(totalCash)}
        </span>
      </div>

      <div className="space-y-3">
        {cashByProject.map(p => (
          <div key={p.code} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <button
                type="button"
                onClick={onProjectClick ? () => onProjectClick(p.code) : undefined}
                className={`flex items-center gap-1.5 min-w-0 ${onProjectClick ? 'cursor-pointer hover:text-[#002B7F]' : 'cursor-default'} transition`}
                title={p.name}
              >
                <span className="font-mono font-bold text-slate-800 flex-shrink-0">{p.code}</span>
                <span className="text-slate-400 truncate">{p.name}</span>
              </button>
              <span className="font-mono font-semibold text-slate-700 flex-shrink-0">{formatRupiah(p.amount)}</span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-2 rounded-full bg-emerald-500" style={{ width: bar(p.amount) }} />
            </div>
          </div>
        ))}

        {/* Unassigned bucket */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-400 italic">{t.unassigned}</span>
            <span className="font-mono font-semibold text-slate-500 flex-shrink-0">{formatRupiah(unassignedAmount)}</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-2 rounded-full bg-slate-300" style={{ width: bar(unassignedAmount) }} />
          </div>
        </div>
      </div>
    </div>
  );
};

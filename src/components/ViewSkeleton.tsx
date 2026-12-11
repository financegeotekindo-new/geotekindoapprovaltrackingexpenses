import React from 'react';

interface ViewSkeletonProps {
  variant?: 'panel' | 'table' | 'modal';
  label?: string;
}

/**
 * Calm structural skeleton fallback matching GATE card & financial table geometry
 * during React.lazy chunk loading.
 */
export const ViewSkeleton: React.FC<ViewSkeletonProps> = ({ variant = 'panel', label }) => {
  if (variant === 'modal') {
    return (
      <div
        className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        role="status"
        aria-live="polite"
      >
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="h-4 w-44 rounded bg-slate-200 animate-pulse" />
            <div className="h-6 w-6 rounded-lg bg-slate-100 animate-pulse" />
          </div>
          <div className="space-y-3">
            <div className="h-9 w-full rounded-lg bg-slate-100 animate-pulse" />
            <div className="grid grid-cols-2 gap-3">
              <div className="h-9 rounded-lg bg-slate-100 animate-pulse" />
              <div className="h-9 rounded-lg bg-slate-100 animate-pulse" />
            </div>
            <div className="h-24 w-full rounded-lg bg-slate-100 animate-pulse" />
          </div>
          {label && <p className="text-[11px] text-slate-500 text-center">{label}</p>}
        </div>
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div
        className="w-full bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden"
        role="status"
        aria-live="polite"
      >
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-4">
          <div className="h-3.5 w-40 rounded bg-slate-200 animate-pulse" />
          <div className="h-3.5 w-24 rounded bg-slate-200 animate-pulse" />
        </div>
        <div className="divide-y divide-slate-100">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="px-4 py-3 grid grid-cols-12 gap-3 items-center">
              <div className="col-span-2 h-3.5 rounded bg-slate-100 animate-pulse" />
              <div className="col-span-2 h-3.5 rounded bg-slate-200/80 animate-pulse" />
              <div className="col-span-4 space-y-1.5">
                <div className="h-3.5 w-4/5 rounded bg-slate-200/80 animate-pulse" />
                <div className="h-2.5 w-3/5 rounded bg-slate-100 animate-pulse" />
              </div>
              <div className="col-span-2 h-3.5 rounded bg-slate-100 animate-pulse" />
              <div className="col-span-2 h-3.5 rounded bg-slate-200/80 animate-pulse" />
            </div>
          ))}
        </div>
        {label && (
          <div className="px-4 py-2.5 border-t border-slate-100 text-[11px] text-slate-500">
            {label}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1400px] mx-auto space-y-4" role="status" aria-live="polite">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-5 w-52 rounded bg-slate-200 animate-pulse" />
          <div className="h-3 w-72 rounded bg-slate-100 animate-pulse" />
        </div>
        <div className="h-9 w-32 rounded-lg bg-slate-200/80 animate-pulse" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 shadow-2xs"
          >
            <div className="h-3 w-24 rounded bg-slate-100 animate-pulse" />
            <div className="h-6 w-36 rounded bg-slate-200 animate-pulse" />
            <div className="h-2.5 w-28 rounded bg-slate-100 animate-pulse" />
          </div>
        ))}
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-2xs">
        <div className="h-4 w-44 rounded bg-slate-200 animate-pulse" />
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="h-10 w-full rounded-lg bg-slate-100 animate-pulse" />
        ))}
        {label && <p className="text-[11px] text-slate-500 pt-1">{label}</p>}
      </div>
    </div>
  );
};

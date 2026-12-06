import React, { useState } from 'react';
import {
  X,
  PlusSquare,
  Printer,
  BarChart2,
  MessageSquare,
  CheckCircle,
  FolderOpen,
  QrCode,
  Calendar,
  Layers,
  Shield,
  ExternalLink
} from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { AnimatedModalShell } from './MotionPrimitives';

interface InstructionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab?: (tab: any) => void;
}

export const InstructionModal: React.FC<InstructionModalProps> = ({
  isOpen,
  onClose,
  onNavigateTab
}) => {
  const { t } = useLanguage();
  const [activeTopic, setActiveTopic] = useState<'input' | 'print' | 'laporan' | 'summary'>('input');

  const topics = [
    {
      id: 'input' as const,
      label: t.instrTabInput,
      icon: PlusSquare,
      color: 'teal'
    },
    {
      id: 'print' as const,
      label: t.instrTabPrint,
      icon: Printer,
      color: 'blue'
    },
    {
      id: 'laporan' as const,
      label: t.instrTabReport,
      icon: BarChart2,
      color: 'purple'
    },
    {
      id: 'summary' as const,
      label: t.instrTabSummary,
      icon: MessageSquare,
      color: 'emerald'
    }
  ];

  return (
    <AnimatedModalShell
      isOpen={isOpen}
      modalKey="instruction-modal"
      backdropClassName="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      cardClassName="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
      onBackdropClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-[#00204A] via-[#002B7F] to-[#00204A] text-white flex items-center justify-between flex-shrink-0">
          <div className="space-y-0.5">
            <span className="text-[10px] font-bold text-teal-300 uppercase tracking-widest block">
              {t.instrEyebrow}
            </span>
            <h3 className="text-base sm:text-lg font-bold flex items-center gap-2">
              <span>{t.instrTitle}</span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition"
            aria-label={t.instrCloseAria}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Topic Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50/80 p-1.5 gap-1.5 overflow-x-auto no-scrollbar flex-shrink-0">
          {topics.map(topic => {
            const Icon = topic.icon;
            const isActive = activeTopic === topic.id;
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => setActiveTopic(topic.id)}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition whitespace-nowrap ${
                  isActive
                    ? 'bg-white text-[#00204A] shadow-xs border border-slate-200'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-teal-600' : 'text-slate-400'}`} />
                <span>{topic.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs">
          {activeTopic === 'input' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-teal-50/60 border border-teal-200/80 flex items-start gap-3">
                <PlusSquare className="w-5 h-5 text-teal-700 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-[#00204A]">{t.instrInputTitle}</h4>
                  <p className="text-slate-600 leading-relaxed text-[11px]">
                    {t.instrInputSubtitle}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    1
                  </span>
                  <div>
                    <strong className="text-slate-900 block">{t.instrInputS1Title}</strong>
                    <span className="text-slate-600">
                      {t.instrInputS1Pre}<strong>{t.instrInputS1F1}</strong>{t.instrInputS1Sep1}<strong>{t.instrInputS1F2}</strong>{t.instrInputS1Sep2}<strong>{t.instrInputS1F3}</strong>{t.instrInputS1Sep3}<strong>{t.instrInputS1F4}</strong>{t.instrInputS1End}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    2
                  </span>
                  <div>
                    <strong className="text-slate-900 block">{t.instrInputS2Title}</strong>
                    <span className="text-slate-600">
                      {t.instrInputS2Pre}<strong>{t.instrInputS2F1}</strong>{t.instrInputS2Post}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    3
                  </span>
                  <div>
                    <strong className="text-slate-900 block">{t.instrInputS3Title}</strong>
                    <span className="text-slate-600">
                      {t.instrInputS3Pre}<strong>{t.instrInputS3F1}</strong>{t.instrInputS3M1}<strong>{t.instrInputS3F2}</strong>{t.instrInputS3M2}<strong>{t.instrInputS3F3}</strong>{t.instrInputS3M3}<strong>{t.instrInputS3F4}</strong>{t.instrInputS3Post}
                    </span>
                  </div>
                </div>
              </div>

              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateTab('tambah');
                  }}
                  className="btn-tactile w-full py-2.5 rounded-xl bg-[#00204A] hover:bg-[#002B7F] text-white font-bold flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <PlusSquare className="w-4 h-4 text-teal-300" />
                  <span>{t.instrInputOpenBtn}</span>
                </button>
              )}
            </div>
          )}

          {activeTopic === 'print' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/80 flex items-start gap-3">
                <Printer className="w-5 h-5 text-blue-700 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-[#00204A]">{t.instrPrintTitle}</h4>
                  <p className="text-slate-600 leading-relaxed text-[11px]">
                    {t.instrPrintSubtitle}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    1
                  </span>
                  <div>
                    <strong className="text-slate-900 block">{t.instrPrintS1Title}</strong>
                    <span className="text-slate-600">
                      {t.instrPrintS1Pre}<strong>{t.instrPrintS1F1}</strong>{t.instrPrintS1Post}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    2
                  </span>
                  <div>
                    <strong className="text-slate-900 block">{t.instrPrintS2Title}</strong>
                    <span className="text-slate-600">
                      {t.instrPrintS2Pre}<strong>{t.instrPrintS2F1}</strong>{t.instrPrintS2Post}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    3
                  </span>
                  <div>
                    <strong className="text-slate-900 block">{t.instrPrintS3Title}</strong>
                    <span className="text-slate-600">
                      {t.instrPrintS3Body}
                    </span>
                  </div>
                </div>
              </div>

              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateTab('cetak');
                  }}
                  className="btn-tactile w-full py-2.5 rounded-xl bg-[#00204A] hover:bg-[#002B7F] text-white font-bold flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <Printer className="w-4 h-4 text-teal-300" />
                  <span>{t.instrPrintOpenBtn}</span>
                </button>
              )}
            </div>
          )}

          {activeTopic === 'laporan' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-purple-50/60 border border-purple-200/80 flex items-start gap-3">
                <BarChart2 className="w-5 h-5 text-purple-700 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-[#00204A]">{t.instrReportTitle}</h4>
                  <p className="text-slate-600 leading-relaxed text-[11px]">
                    {t.instrReportSubtitle}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    1
                  </span>
                  <div>
                    <strong className="text-slate-900 block">{t.instrReportS1Title}</strong>
                    <span className="text-slate-600">
                      {t.instrReportS1Pre}<strong>{t.instrReportS1F1}</strong>{t.instrReportS1M1}<strong>{t.instrReportS1F2}</strong>{t.instrReportS1Sep}<strong>{t.instrReportS1F3}</strong>{t.instrReportS1End}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    2
                  </span>
                  <div>
                    <strong className="text-slate-900 block">{t.instrReportS2Title}</strong>
                    <span className="text-slate-600">
                      {t.instrReportS2Pre}<strong>{t.instrReportS2F1}</strong>{t.instrReportS2Sep1}<strong>{t.instrReportS2F2}</strong>{t.instrReportS2Sep2}<strong>{t.instrReportS2F3}</strong>{t.instrReportS2End}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    3
                  </span>
                  <div>
                    <strong className="text-slate-900 block">{t.instrReportS3Title}</strong>
                    <span className="text-slate-600">
                      {t.instrReportS3Body}
                    </span>
                  </div>
                </div>
              </div>

              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateTab('laporan');
                  }}
                  className="btn-tactile w-full py-2.5 rounded-xl bg-[#00204A] hover:bg-[#002B7F] text-white font-bold flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <BarChart2 className="w-4 h-4 text-teal-300" />
                  <span>{t.instrReportOpenBtn}</span>
                </button>
              )}
            </div>
          )}

          {activeTopic === 'summary' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80 flex items-start gap-3">
                <MessageSquare className="w-5 h-5 text-emerald-700 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-[#00204A]">{t.instrSummaryTitle}</h4>
                  <p className="text-slate-600 leading-relaxed text-[11px]">
                    {t.instrSummarySubtitle}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    1
                  </span>
                  <div>
                    <strong className="text-slate-900 block">{t.instrSummaryS1Title}</strong>
                    <span className="text-slate-600">
                      {t.instrSummaryS1Body}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    2
                  </span>
                  <div>
                    <strong className="text-slate-900 block">{t.instrSummaryS2Title}</strong>
                    <span className="text-slate-600">
                      {t.instrSummaryS2Body}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    3
                  </span>
                  <div>
                    <strong className="text-slate-900 block">{t.instrSummaryS3Title}</strong>
                    <span className="text-slate-600">
                      {t.instrSummaryS3Pre}<em>{t.instrSummaryS3Em}</em>{t.instrSummaryS3Post}
                    </span>
                  </div>
                </div>
              </div>

              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateTab('tanya_summary');
                  }}
                  className="btn-tactile w-full py-2.5 rounded-xl bg-[#00204A] hover:bg-[#002B7F] text-white font-bold flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <MessageSquare className="w-4 h-4 text-teal-300" />
                  <span>{t.instrSummaryOpenBtn}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 sm:p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between flex-shrink-0">
          <span className="text-[11px] text-slate-500">
            {t.instrFooterBrand}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition"
          >
            {t.instrCloseBtn}
          </button>
        </div>
    </AnimatedModalShell>
  );
};

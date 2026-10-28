import React, { useEffect, useState } from 'react';
import { WifiOff, CloudOff } from 'lucide-react';
import { useLanguage } from '../utils/i18n';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export const OfflineIndicator: React.FC<{ pendingCount?: number }> = ({ pendingCount = 0 }) => {
  const isOnline = useOnlineStatus();
  const { t } = useLanguage(); // v3.16.0 P1 — i18n

  if (isOnline && pendingCount === 0) return null;

  if (!isOnline) {
    return (
      <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xl animate-bounce">
        <WifiOff className="w-4 h-4 text-amber-200" />
        <span>
          {t.offlineModeActive}
        </span>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#00204A] px-3.5 py-2 text-xs font-semibold text-white shadow-xl border border-teal-500/30">
      <CloudOff className="w-4 h-4 text-teal-400 animate-pulse" />
      <span>
        {t('offlinePendingSync', { count: pendingCount })}
      </span>
    </div>
  );
};

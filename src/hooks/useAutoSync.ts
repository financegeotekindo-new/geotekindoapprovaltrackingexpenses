import { useEffect, useRef, useState } from 'react';

/**
 * useAutoSync: SWR wrapper for silentSync operations.
 * 
 * Cache transaction/project/cashOnHand data, render immediately,
 * fetch fresh in background, update smoothly (no flicker).
 * 
 * @param syncFn - The async sync function to wrap
 * @param intervalMs - Revalidation interval (default 12s)
 */
export function useAutoSync(
  syncFn: () => Promise<void>,
  intervalMs: number = 12000
) {
  const isMountedRef = useRef(true);
  const isRevalidatingRef = useRef(false);
  const [isFirstLoad, setIsFirstLoad] = useState(true);

  useEffect(() => {
    isMountedRef.current = true;

    // Execute sync immediately
    const performSync = async () => {
      if (isRevalidatingRef.current) return;
      isRevalidatingRef.current = true;

      try {
        await syncFn();
        if (isMountedRef.current) {
          if (isFirstLoad) setIsFirstLoad(false);
        }
      } catch (err) {
        console.warn('[useAutoSync] sync error:', err);
      } finally {
        isRevalidatingRef.current = false;
      }
    };

    // Initial sync
    performSync();

    // Periodic revalidation
    const timer = setInterval(() => {
      performSync();
    }, intervalMs);

    return () => {
      isMountedRef.current = false;
      clearInterval(timer);
    };
  }, [syncFn, intervalMs, isFirstLoad]);

  return { isFirstLoad, isRevalidating: isRevalidatingRef.current };
}

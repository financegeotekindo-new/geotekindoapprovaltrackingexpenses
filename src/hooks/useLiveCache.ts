import { useEffect, useRef, useState } from 'react';

/**
 * Stale-While-Revalidate (SWR) hook for smooth live updates without flicker.
 * 
 * Pattern:
 * 1. Show cached data immediately (stable UI)
 * 2. Fetch new data in background (silent, non-blocking)
 * 3. Update UI when new data arrives (smooth, no jumping)
 * 
 * @param fetchFn - Async function to fetch data
 * @param cacheKey - localStorage key for caching
 * @param ttl - Time-to-live in ms before revalidating
 * @returns Current data (cached or fresh)
 */
export function useLiveCache<T>(
  fetchFn: () => Promise<T>,
  cacheKey: string,
  ttl: number = 12000
): T | null {
  const [data, setData] = useState<T | null>(() => {
    // Hydrate from cache on mount
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch {
      localStorage.removeItem(cacheKey);
    }
    return null;
  });

  const isMountedRef = useRef(true);
  const isRevalidatingRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;

    // Initial fetch
    const performFetch = async () => {
      if (isRevalidatingRef.current) return;
      isRevalidatingRef.current = true;

      try {
        const newData = await fetchFn();
        if (isMountedRef.current) {
          localStorage.setItem(cacheKey, JSON.stringify(newData));
          setData(newData);
        }
      } catch (err) {
        // Silent fail: keep showing cached data
        console.warn(`[useLiveCache] fetch failed for ${cacheKey}:`, err);
      } finally {
        isRevalidatingRef.current = false;
      }
    };

    // Fetch immediately on mount
    performFetch();

    // Revalidate periodically
    const timer = setInterval(() => {
      performFetch();
    }, ttl);

    return () => {
      isMountedRef.current = false;
      clearInterval(timer);
    };
  }, [fetchFn, cacheKey, ttl]);

  return data;
}

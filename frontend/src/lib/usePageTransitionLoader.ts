import { useEffect, useState } from 'react';

/**
 * Starts visible on mount so route transitions always feel smooth.
 * Combine with PageLoader (which already enforces a full cycle) to prevent blink.
 */
export function usePageTransitionLoader(isBusy: boolean): boolean {
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    const id = setTimeout(() => setBooting(false), 0);
    return () => clearTimeout(id);
  }, []);

  return booting || isBusy;
}


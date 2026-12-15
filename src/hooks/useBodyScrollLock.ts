import { useEffect } from 'react';

let activeLockCount = 0;
let previousOverflow = '';

/**
 * Ref-counted body scroll lock for mobile drawers and modal dialogs.
 * Prevents background scroll bleed and double scrollbars while overlays are open.
 */
export function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked || typeof document === 'undefined') return;

    if (activeLockCount === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeLockCount += 1;

    return () => {
      activeLockCount = Math.max(0, activeLockCount - 1);
      if (activeLockCount === 0) {
        document.body.style.overflow = previousOverflow;
      }
    };
  }, [locked]);
}

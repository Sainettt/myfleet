'use client';

// A click on the ALREADY active navigation tab = «odśwież dane tej zakładki».
//
// Navigating to the same href does nothing in the Next router (the page is not
// mounted again, its data comes from the TanStack Query cache), so such a click
// looked like nothing happened. Instead of reloading the page (an extra round
// trip, the scroll position and form state lost) this hook invalidates exactly
// what is on screen:
//
//   queryClient.invalidateQueries({ type: 'active' })
//
// `type: 'active'` = only the queries with live observers, that is, what the
// current page renders (+ the header / sidebar badges). The cache of the other
// tabs is left alone, so switching to them stays instant. Invalidation refetches
// the active queries by itself, so the page shows its usual loading state.
//
// Every page of the app is a thin server shell and the data is loaded by client
// hooks, so no RSC refresh is needed.
//
// Returns `{ isRefreshing, onActiveNavClick }`:
//   * `onActiveNavClick` goes on a <Link> ONLY while it is active: it stops the
//     navigation and starts the invalidation. Modified clicks (Ctrl/Cmd/Shift/
//     Alt, the middle button) are left to the browser, so «open in a new tab»
//     works as usual.
//   * `isRefreshing` spins the icon of the active tab. It is the only feedback:
//     success is silent, an error is shown by the page itself.

import { useQueryClient } from '@tanstack/react-query';
import type { MouseEvent } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

/** The shortest spin: with a warm cache the icon would only blink. */
const MIN_SPIN_MS = 350;

export function useActiveNavRefresh(): {
  isRefreshing: boolean;
  onActiveNavClick: (e: MouseEvent<HTMLAnchorElement>) => void;
} {
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setIsRefreshing(true);
    try {
      await Promise.all([
        queryClient.invalidateQueries({ type: 'active' }),
        new Promise((resolve) => setTimeout(resolve, MIN_SPIN_MS)),
      ]);
    } catch {
      // A refetch error belongs to the query itself (its `isError` and the
      // error state in the UI); the navigation has nothing to show.
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) setIsRefreshing(false);
    }
  }, [queryClient]);

  const onActiveNavClick = useCallback(
    (e: MouseEvent<HTMLAnchorElement>) => {
      if (e.defaultPrevented) return;
      // A modified click or another button is left to the browser (new tab).
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      e.preventDefault();
      void refresh();
    },
    [refresh],
  );

  return { isRefreshing, onActiveNavClick };
}

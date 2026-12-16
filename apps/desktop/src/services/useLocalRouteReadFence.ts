import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { createLocalRouteReadFence } from "./localRouteEvidence";

/** Old event callbacks and async completions cannot write after a route change or unmount. */
export function useLocalRouteReadFence(route: string) {
  const token = useMemo(() => ({ route }), [route]);
  const scope = useRef<typeof token | null>(null);
  const fence = useRef(createLocalRouteReadFence());
  useLayoutEffect(() => {
    scope.current = token;
    return () => { scope.current = null; fence.current.invalidate(); };
  }, [token]);
  return useCallback((supersede = true) => scope.current === token ? fence.current.begin(supersede) : null, [token]);
}

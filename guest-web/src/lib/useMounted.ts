import { useEffect, useRef, type RefObject } from "react";

/** A ref that is true while the component is on screen, for work that outlives it (a photo upload after Back). */
export function useMounted(): RefObject<boolean> {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return mounted;
}

import { useQueryClient } from "@tanstack/react-query";

import { ApiError } from "@/api/client";
import { isVersionConflict } from "@/api/errors";
import { dentalKeys } from "../keys";

/**
 * After a write the appointment refused because it moved on (a newer version, or a state that no longer allows it),
 * reload the appointment and what hangs off it so the page shows the real state.
 */
export function useReloadOnStale() {
  const qc = useQueryClient();
  return (appointmentId: string, err: unknown) => {
    const staleState = err instanceof ApiError && err.code === "DENTAL_INVALID_STATE";
    if (staleState || isVersionConflict(err)) {
      void qc.invalidateQueries({ queryKey: dentalKeys.appointment(appointmentId) });
    }
  };
}

import { useQueryClient } from "@tanstack/react-query";

import { ApiError } from "@/api/client";
import { isVersionConflict } from "@/api/errors";
import { dentalKeys } from "../keys";

/**
 * After a decision the request refused because it moved on (already decided, or a newer version), reload the request
 * and the lists so the page shows who did what. Other refusals leave the request as it is.
 */
export function useReloadRequestOnStale() {
  const qc = useQueryClient();
  return (requestId: string, err: unknown) => {
    const closed = err instanceof ApiError && err.code === "DENTAL_REQUEST_CLOSED";
    if (closed || isVersionConflict(err)) {
      void qc.invalidateQueries({ queryKey: dentalKeys.bookingRequest(requestId) });
      void qc.invalidateQueries({ queryKey: dentalKeys.bookingRequestsAll() });
    }
  };
}

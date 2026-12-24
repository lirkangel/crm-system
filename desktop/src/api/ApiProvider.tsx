import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "@/auth/AuthContext";
import { refresh as refreshClient } from "@/auth/authClient";
import { createApiClient, type ApiClient } from "./client";
import { DEFAULT_BACKEND_BASE_URL, resolveBackendBaseUrl } from "./backendConfig";

const ApiContext = createContext<ApiClient | undefined>(undefined);

/**
 * Builds the API client from the auth context: attaches the current access
 * token, refreshes via the shell on 401, and clears the session on failure.
 *
 * The client is stable for the life of a backend URL and reads the token when it
 * sends: a token refresh is not a new client, so effects that depend on it (the
 * download of an identity photo) do not rerun.
 */
export function ApiProvider({ children }: { children: ReactNode }) {
  const { accessToken, adoptStatus, clearSession } = useAuth();

  // Layout effects run before any passive effect, so requests that children start in effects see the new token.
  const tokenRef = useRef(accessToken);
  useLayoutEffect(() => {
    tokenRef.current = accessToken;
  }, [accessToken]);

  const refreshAccessToken = useCallback(async () => {
    const status = await refreshClient();
    adoptStatus(status);
    const token = status.session?.accessToken;
    if (!token) {
      throw new Error("No access token after refresh");
    }
    return token;
  }, [adoptStatus]);

  const onAuthFailure = useCallback(() => clearSession(), [clearSession]);

  const [baseUrl, setBaseUrl] = useState(DEFAULT_BACKEND_BASE_URL);
  useEffect(() => {
    let active = true;
    void resolveBackendBaseUrl().then((url) => {
      if (active) setBaseUrl(url);
    });
    return () => {
      active = false;
    };
  }, []);

  const client = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs -- the client only stores getAccessToken; it runs when a request is sent
      createApiClient({
        baseUrl,
        getAccessToken: () => tokenRef.current,
        refreshAccessToken,
        onAuthFailure,
      }),
    [baseUrl, refreshAccessToken, onAuthFailure],
  );

  return <ApiContext.Provider value={client}>{children}</ApiContext.Provider>;
}

export function useApi(): ApiClient {
  const context = useContext(ApiContext);
  if (context === undefined) {
    throw new Error("useApi must be used within an ApiProvider");
  }
  return context;
}

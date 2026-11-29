import { QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { BrowserRouter } from "react-router";
import { Toaster } from "sonner";

import { ApiProvider } from "@/api/ApiProvider";
import { AuthProvider } from "@/auth/AuthContext";
import { SessionCacheGuard } from "@/auth/SessionCacheGuard";
import { createQueryClient } from "@/lib/queryClient";
import { AppRoutes } from "@/routes";

function App() {
  const [queryClient] = useState(createQueryClient);
  return (
    <AuthProvider>
      <ApiProvider>
        <QueryClientProvider client={queryClient}>
          <SessionCacheGuard />
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </QueryClientProvider>
        <Toaster richColors position="top-right" />
      </ApiProvider>
    </AuthProvider>
  );
}

export default App;

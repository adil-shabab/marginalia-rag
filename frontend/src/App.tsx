import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Spinner } from "@/components/ui";
import { AuthProvider, useAuth } from "@/lib/auth";
import AuthPage from "@/pages/AuthPage";
import Shell from "@/components/Shell";
import { ToastProvider } from "@/lib/toast";
import { UploadsProvider } from "@/lib/uploads";
import Library from "@/pages/Library";
import DocumentPage from "@/pages/DocumentPage";
import NewChat from "@/pages/NewChat";
import ChatPage from "@/pages/ChatPage";
import Account from "@/pages/Account";
import { ErrorBoundary } from "@/components/ErrorBoundary";

const qc = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: (n, e: any) => n < 2 && !(e?.status >= 400 && e?.status < 500) } },
});

function Protected({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (user === undefined) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  return <>{children}</>;
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user === undefined) return <FullPageSpinner />;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function FullPageSpinner() {
  return (
    <div className="grid h-dvh place-items-center">
      <Spinner className="h-6 w-6" />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
    <QueryClientProvider client={qc}>
      <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<PublicOnly><AuthPage mode="login" /></PublicOnly>} />
            <Route path="/signup" element={<PublicOnly><AuthPage mode="signup" /></PublicOnly>} />
            <Route
              path="/*"
              element={
                <Protected>
                  <UploadsProvider>
                  <Shell>
                    <Routes>
                      <Route path="/" element={<NewChat />} />
                      <Route path="/c/:id" element={<ChatPage key={location.pathname} />} />
                      <Route path="/documents" element={<Library />} />
                      <Route path="/documents/:id" element={<DocumentPage />} />
                      <Route path="/account" element={<Account />} />
                      <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                  </Shell>
                  </UploadsProvider>
                </Protected>
              }
            />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
    </ErrorBoundary>
  );
}

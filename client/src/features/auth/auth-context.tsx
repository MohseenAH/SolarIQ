import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  api,
  refresh,
  setAccessToken,
  setSessionExpiredHandler,
  unwrap
} from "../../services/api";
import type { User } from "../../types/api";
import { AuthContext } from "./use-auth";

type Session = { accessToken: string; user: User };

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const initPromiseRef = useRef<Promise<void> | null>(null);

  const clearClientSession = useCallback(async () => {
    setAccessToken(null);
    setUser(null);
    await queryClient.cancelQueries();
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      void clearClientSession();
    });
    return () => setSessionExpiredHandler(null);
  }, [clearClientSession]);

  const ensureInitialized = useCallback(async () => {
    if (ready) return;
    if (!initPromiseRef.current) {
      setInitializing(true);
      initPromiseRef.current = refresh()
        .then(async (token) => {
          if (token) {
            try {
              const me = unwrap<User>(await api.get("/api/auth/me"));
              setUser(me);
            } catch {
              await clearClientSession();
            }
          } else {
            await clearClientSession();
          }
        })
        .finally(() => {
          setReady(true);
          setInitializing(false);
          initPromiseRef.current = null;
        });
    }
    return initPromiseRef.current;
  }, [clearClientSession, ready]);

  const acceptSession = useCallback(
    async (data: Session) => {
      await queryClient.cancelQueries();
      queryClient.clear();
      setAccessToken(data.accessToken);
      setUser(data.user);
      setReady(true);
    },
    [queryClient]
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const session = unwrap<Session>(await api.post("/api/auth/login", { email, password }));
      await acceptSession(session);
    },
    [acceptSession]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const session = unwrap<Session>(
        await api.post("/api/auth/register", { name, email, password })
      );
      await acceptSession(session);
    },
    [acceptSession]
  );

  const logout = useCallback(async () => {
    try {
      await api.post("/api/auth/logout", {});
    } catch {
      /* Client state must still be cleared even when the logout request fails. */
    } finally {
      await clearClientSession();
      setReady(true);
    }
  }, [clearClientSession]);

  const updateUser = useCallback((nextUser: User) => {
    setUser(nextUser);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        ready,
        initializing,
        ensureInitialized,
        login,
        register,
        logout,
        updateUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

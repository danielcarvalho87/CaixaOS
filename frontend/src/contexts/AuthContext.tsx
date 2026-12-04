import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  authApi,
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  setAuthTokens,
  workspacesApi,
} from '@/lib/api';
import type { User, Workspace } from '@/types/api';

interface AuthContextValue {
  user: User | null;
  workspaces: Workspace[];
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  refreshWorkspaces: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const hasSession = Boolean(getAccessToken() || getRefreshToken());
    if (!hasSession) {
      setIsLoading(false);
      return;
    }

    authApi
      .me()
      .then((me) => {
        setUser({
          id: me.id,
          name: me.name,
          email: me.email,
          createdAt: me.createdAt,
        });
        setWorkspaces(me.workspaces);
      })
      .catch(() => {
        clearAuthTokens();
        setUser(null);
        setWorkspaces([]);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await authApi.login({ email, password });
      setAuthTokens(res.accessToken, res.refreshToken);
      setUser(res.user);
      setWorkspaces(res.workspaces);
      queryClient.clear();
    },
    [queryClient],
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const res = await authApi.register({ name, email, password });
      setAuthTokens(res.accessToken, res.refreshToken);
      setUser(res.user);
      setWorkspaces(res.workspaces);
      queryClient.clear();
    },
    [queryClient],
  );

  const logout = useCallback(() => {
    clearAuthTokens();
    setUser(null);
    setWorkspaces([]);
    queryClient.clear();
  }, [queryClient]);

  const refreshWorkspaces = useCallback(async () => {
    const next = await workspacesApi.list();
    setWorkspaces(next);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        workspaces,
        isAuthenticated: Boolean(user),
        isLoading,
        login,
        register,
        logout,
        refreshWorkspaces,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
}

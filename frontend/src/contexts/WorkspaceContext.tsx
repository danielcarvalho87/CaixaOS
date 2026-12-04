import { createContext, useContext, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import type { Workspace, WorkspaceScope } from '@/types/api';

interface WorkspaceContextValue {
  scope: WorkspaceScope;
  setScope: (scope: WorkspaceScope) => void;
  businessWorkspace: Workspace | null;
  personalWorkspace: Workspace | null;
  activeWorkspace: Workspace | null;
  targetWorkspaces: Workspace[];
  isBusiness: boolean;
  isPersonal: boolean;
  isConsolidated: boolean;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
const SCOPE_KEY = 'caixaos_workspace_scope';

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { workspaces } = useAuth();
  const [scope, setScopeState] = useState<WorkspaceScope>(() => {
    const saved = localStorage.getItem(SCOPE_KEY);
    if (
      saved === 'BUSINESS' ||
      saved === 'PERSONAL' ||
      saved === 'CONSOLIDATED'
    ) {
      return saved;
    }
    return 'BUSINESS';
  });

  const setScope = (next: WorkspaceScope) => {
    setScopeState(next);
    localStorage.setItem(SCOPE_KEY, next);
  };

  const value = useMemo<WorkspaceContextValue>(() => {
    const businessWorkspace =
      workspaces.find((ws) => ws.type === 'BUSINESS') ?? null;
    const personalWorkspace =
      workspaces.find((ws) => ws.type === 'PERSONAL') ?? null;

    const activeWorkspace =
      scope === 'BUSINESS'
        ? businessWorkspace
        : scope === 'PERSONAL'
          ? personalWorkspace
          : null;

    const targetWorkspaces =
      scope === 'CONSOLIDATED'
        ? workspaces
        : activeWorkspace
          ? [activeWorkspace]
          : [];

    return {
      scope,
      setScope,
      businessWorkspace,
      personalWorkspace,
      activeWorkspace,
      targetWorkspaces,
      isBusiness: scope === 'BUSINESS',
      isPersonal: scope === 'PERSONAL',
      isConsolidated: scope === 'CONSOLIDATED',
    };
  }, [scope, workspaces]);

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace deve ser usado dentro de WorkspaceProvider');
  }
  return ctx;
}

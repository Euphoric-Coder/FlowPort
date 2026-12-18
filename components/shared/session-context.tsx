'use client';

import { createContext, useContext } from 'react';
import type { SessionContext } from '@/lib/auth';

const AuthSessionContext = createContext<SessionContext | null>(null);

export function AuthSessionProvider({
  value,
  children,
}: {
  value: SessionContext;
  children: React.ReactNode;
}) {
  return (
    <AuthSessionContext.Provider value={value}>
      {children}
    </AuthSessionContext.Provider>
  );
}

export function useAuthSession(): SessionContext {
  const ctx = useContext(AuthSessionContext);
  if (!ctx) {
    throw new Error('useAuthSession must be used inside AuthSessionProvider');
  }
  return ctx;
}

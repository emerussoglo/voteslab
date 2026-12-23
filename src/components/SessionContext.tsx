'use client';

import React, { createContext, useContext, useMemo, useState } from 'react';

export type CookieChoice = 'accepted' | 'rejected' | 'custom';

interface SessionContextValue {
  dashboardHref: string | null;
  setDashboardHref: (href: string | null) => void;
  cookieChoice: CookieChoice | null;
  setCookieChoice: (choice: CookieChoice) => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({
  children,
  initialDashboardHref,
  initialCookieChoice,
}: {
  children: React.ReactNode;
  initialDashboardHref: string | null;
  initialCookieChoice: CookieChoice | null;
}) {
  const [dashboardHref, setDashboardHref] = useState(initialDashboardHref);
  const [cookieChoice, setChoice] = useState(initialCookieChoice);
  const value = useMemo<SessionContextValue>(() => ({
    dashboardHref,
    setDashboardHref,
    cookieChoice,
    setCookieChoice(choice) {
      const secure = window.location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `voteslab_cookie_consent=${choice}; Max-Age=31536000; Path=/; SameSite=Lax${secure}`;
      setChoice(choice);
    },
  }), [dashboardHref, cookieChoice]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSessionContext(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) throw new Error('SessionProvider is missing from the application tree.');
  return context;
}

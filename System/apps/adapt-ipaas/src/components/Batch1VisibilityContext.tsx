'use client';
import { createContext, useContext, useState, type ReactNode } from 'react';

interface Batch1VisibilityContextValue {
  hidden: boolean;
  setHidden: (next: boolean) => void;
}

const Batch1VisibilityContext = createContext<Batch1VisibilityContextValue>({
  hidden: false,
  setHidden: () => {},
});

export function Batch1VisibilityProvider({
  initialHidden,
  children,
}: {
  initialHidden: boolean;
  children: ReactNode;
}) {
  const [hidden, setHidden] = useState(initialHidden);
  return (
    <Batch1VisibilityContext.Provider value={{ hidden, setHidden }}>
      {children}
    </Batch1VisibilityContext.Provider>
  );
}

export function useBatch1Visibility() {
  return useContext(Batch1VisibilityContext);
}

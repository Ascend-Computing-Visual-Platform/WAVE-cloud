import { createContext, useContext, type ReactNode } from "react";

type MotionContextValue = {
  rippleEnabled: boolean;
};

const MotionContext = createContext<MotionContextValue>({ rippleEnabled: true });

export function MotionProvider({
  children,
  rippleEnabled = true,
}: {
  children: ReactNode;
  rippleEnabled?: boolean;
}) {
  return (
    <MotionContext.Provider value={{ rippleEnabled }}>{children}</MotionContext.Provider>
  );
}

export function useMotionRippleEnabled(): boolean {
  return useContext(MotionContext).rippleEnabled;
}

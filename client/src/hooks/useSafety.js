import { createContext, useContext } from "react";

export const SafetyContext = createContext(null);
export function useSafety() {
  return useContext(SafetyContext);
}
export function useBlocked(id) {
  const safety = useSafety();
  return Boolean(id && safety?.blocked.has(id));
}

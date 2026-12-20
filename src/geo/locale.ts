import { createContext, useContext } from "react";
export const Language = createContext(0);
export function useWords(local?: number) {
  const index = useContext(Language);
  return (en: string, gu: string, hi: string) => [en, gu, hi][local ?? index];
}

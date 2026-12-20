import { useContext } from "react";
import { Language } from "./geo/locale";
import messages from "./messages.json";
const terms: Record<string, string[]> = messages;
const phrase = new RegExp(
  "(?<![a-zA-Z0-9])(" +
    Object.keys(terms)
      .sort((a, b) => b.length - a.length)
      .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("|") +
    ")(?![a-zA-Z0-9])",
  "g",
);
export function useText(selected?: number) {
  const context = useContext(Language);
  const language = selected ?? context;
  return (value: string | number | undefined | null | false) => {
    if (value === undefined || value === null || value === false) return "";
    const str = String(value);
    return language
      ? str.replace(phrase, (match) => terms[match][language - 1])
      : str;
  };
}

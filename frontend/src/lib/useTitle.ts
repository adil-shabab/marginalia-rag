import { useEffect } from "react";

export function useTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} – Marginalia` : "Marginalia – ask your documents";
  }, [title]);
}

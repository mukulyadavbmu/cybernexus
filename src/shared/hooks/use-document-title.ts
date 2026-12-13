import { useEffect } from "react";
import { env } from "@/app/config/env";

/**
 * Updates the browser document title consistently with the application name.
 */
export function useDocumentTitle(pageTitle: string): void {
  useEffect(() => {
    document.title = pageTitle ? `${pageTitle} | ${env.VITE_APP_NAME}` : env.VITE_APP_NAME;
  }, [pageTitle]);
}

import { createBrowserRouter, RouterProvider } from "react-router";
import { appRoutes } from "@/app/router/routes";

const router = createBrowserRouter(appRoutes);

/**
 * Top-level browser router for the CyberNexus SPA.
 */
export function AppRouter(): React.JSX.Element {
  return <RouterProvider router={router} />;
}

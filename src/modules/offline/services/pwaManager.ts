import type { PwaLifecycleStatus } from "@/modules/offline/types/offline.types";

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export interface PwaRegistrationHandlers {
  onStatusChange: (status: PwaLifecycleStatus, waitingWorker: ServiceWorker | null) => void;
  onControllerChange?: () => void;
}

/**
 * Registers `/sw.js` cleanly in browser environments supporting Service Workers
 * and wires lifecycle update detection without blocking initial page rendering.
 */
export async function registerCyberNexusServiceWorker(
  handlers: PwaRegistrationHandlers
): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    handlers.onStatusChange("unsupported", null);
    return null;
  }

  handlers.onStatusChange("registering", null);

  try {
    const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });

    if (registration.waiting) {
      handlers.onStatusChange("update_available", registration.waiting);
    } else {
      handlers.onStatusChange("ready", null);
    }

    registration.addEventListener("updatefound", () => {
      const installing = registration.installing;
      if (!installing) return;

      installing.addEventListener("statechange", () => {
        if (installing.state === "installed" && navigator.serviceWorker.controller) {
          handlers.onStatusChange("update_available", registration.waiting ?? installing);
        }
      });
    });

    if (handlers.onControllerChange) {
      navigator.serviceWorker.addEventListener("controllerchange", handlers.onControllerChange);
    }

    return registration;
  } catch {
    handlers.onStatusChange("error", null);
    return null;
  }
}

export function activateWaitingServiceWorker(waitingWorker: ServiceWorker | null): boolean {
  if (!waitingWorker) return false;
  waitingWorker.postMessage({ type: "SKIP_WAITING" });
  return true;
}

export function clearServiceWorkerRuntimeCache(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return;
  }
  const controller = navigator.serviceWorker.controller;
  if (controller) {
    controller.postMessage({ type: "CLEAR_RUNTIME_CACHES" });
  }
}

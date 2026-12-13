import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, waitFor } from "@testing-library/react";
import { useContext, useEffect } from "react";
import { describe, expect, it, vi } from "vitest";
import type * as SupabaseModule from "@/lib/supabase";
import { AuthContext } from "@/modules/auth/context/AuthContext";
import { AuthProvider } from "@/modules/auth/providers/AuthProvider";
import * as pwaManager from "@/modules/offline/services/pwaManager";

const mockSignOut = vi.fn(() => Promise.resolve({ error: null }));

vi.mock("@/lib/supabase", async (importOriginal) => {
  const actual = await importOriginal<typeof SupabaseModule>();
  const fakeClient = {
    auth: {
      getSession: vi.fn(() => Promise.resolve({ data: { session: null }, error: null })),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
      signOut: () => mockSignOut(),
    },
  };
  return {
    ...actual,
    isSupabaseConfigured: () => true,
    getSupabaseClient: () => fakeClient,
  };
});

describe("Phase 11 auth/cache isolation on logout", () => {
  it("clears QueryClient in-memory caches and triggers Service Worker runtime cache cleanup when signing out", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(["private", "notes"], [{ id: "note-1", content: "secret" }]);
    const clearSpy = vi.spyOn(queryClient, "clear");
    const swClearSpy = vi
      .spyOn(pwaManager, "clearServiceWorkerRuntimeCache")
      .mockImplementation(() => undefined);

    function TriggerSignOut(): null {
      const auth = useContext(AuthContext);
      useEffect(() => {
        if (auth) {
          void auth.signOut();
        }
      }, [auth]);
      return null;
    }

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <TriggerSignOut />
        </AuthProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(mockSignOut).toHaveBeenCalledTimes(1);
    });
    expect(clearSpy).toHaveBeenCalled();
    expect(swClearSpy).toHaveBeenCalled();
    expect(queryClient.getQueryData(["private", "notes"])).toBeUndefined();
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { Breadcrumb } from "@/shared/components/breadcrumb";
import { EmptyState } from "@/shared/components/empty-state";
import { ErrorBoundary } from "@/shared/components/error-boundary";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
import { PageHeader } from "@/shared/components/page-header";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import { Input } from "@/shared/components/ui/input";

function ThrowingChild(): React.JSX.Element {
  throw new Error("Simulated render crash");
}

describe("shared UI components", () => {
  it("renders Button, Input, Card, and Badge primitives", () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>Sample Card</CardTitle>
          <CardDescription>Foundation UI check</CardDescription>
        </CardHeader>
        <CardContent>
          <Badge>Phase 4.1</Badge>
          <Input aria-label="Test input" placeholder="Enter value" />
          <Button type="button">Submit</Button>
        </CardContent>
      </Card>
    );

    expect(screen.getByRole("heading", { name: "Sample Card" })).toBeInTheDocument();
    expect(screen.getByText("Phase 4.1")).toBeInTheDocument();
    expect(screen.getByLabelText("Test input")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit" })).toBeInTheDocument();
  });

  it("renders PageHeader, Breadcrumb, EmptyState, LoadingState, and ErrorState", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(
      <MemoryRouter>
        <Breadcrumb items={[{ label: "CyberNexus", href: "/" }, { label: "Explore" }]} />
        <PageHeader title="Knowledge Base" description="Explore domains" badge="Draft" />
        <EmptyState title="No concepts yet" description="Scheduled for Phase 4.3" />
        <LoadingState label="Loading modules..." />
        <ErrorState title="Load error" message="Unable to reach service" onRetry={onRetry} />
      </MemoryRouter>
    );

    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Knowledge Base" })).toBeInTheDocument();
    expect(screen.getByText("No concepts yet")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Loading modules...");
    expect(screen.getByRole("alert")).toHaveTextContent("Load error");

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("opens Dialog and DropdownMenu interactions cleanly", async () => {
    const user = userEvent.setup();

    render(
      <div>
        <Dialog>
          <DialogTrigger asChild>
            <Button type="button">Open Modal</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Modal Title</DialogTitle>
              <DialogDescription>Modal details</DialogDescription>
            </DialogHeader>
          </DialogContent>
        </Dialog>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button">Open Menu</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>Menu Option</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );

    await user.click(screen.getByRole("button", { name: "Open Modal" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Modal Title")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close dialog" }));

    await user.click(screen.getByRole("button", { name: "Open Menu" }));
    expect(screen.getByRole("menuitem", { name: "Menu Option" })).toBeInTheDocument();
  });

  it("catches render errors in ErrorBoundary", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    render(
      <ErrorBoundary fallbackTitle="Boundary caught error">
        <ThrowingChild />
      </ErrorBoundary>
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Boundary caught error");
    expect(screen.getByRole("alert")).toHaveTextContent("Simulated render crash");

    consoleSpy.mockRestore();
  });
});

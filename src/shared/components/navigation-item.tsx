import type { ReactNode } from "react";
import { NavLink } from "react-router";
import { cn } from "@/lib/utils";
import type { NavItemConfig } from "@/shared/types/navigation";

export interface NavigationItemProps {
  item: NavItemConfig;
  onNavigate?: () => void;
  trailing?: ReactNode;
}

/**
 * Accessible navigation link used in the desktop sidebar and mobile navigation drawer.
 */
export function NavigationItem({
  item,
  onNavigate,
  trailing,
}: NavigationItemProps): React.JSX.Element {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.path}
      end={item.path === "/"}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          "group flex items-center justify-between gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          isActive
            ? "bg-primary/15 text-primary ring-1 ring-primary/30 ring-inset"
            : "text-muted-foreground hover:bg-accent hover:text-foreground"
        )
      }
    >
      {({ isActive }) => (
        <>
          <span className="flex min-w-0 items-center gap-2.5">
            <Icon
              className={cn(
                "h-4 w-4 shrink-0 transition-colors",
                isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
              )}
              aria-hidden="true"
            />
            <span className="truncate">{item.label}</span>
          </span>
          {trailing}
        </>
      )}
    </NavLink>
  );
}

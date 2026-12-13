import {
  Bookmark,
  CalendarClock,
  FolderKanban,
  LayoutDashboard,
  NotebookPen,
  Target,
  Timer,
} from "lucide-react";
import { Link, useLocation } from "react-router";
import { useActiveTimerQuery } from "@/modules/learning/hooks/useLearningQueries";
import { Badge } from "@/shared/components/ui/badge";
import { ROUTES } from "@/shared/constants/navigation";

const SUBNAV_ITEMS = [
  { label: "Dashboard", path: ROUTES.LEARNING, icon: LayoutDashboard, exact: true },
  { label: "Plans", path: ROUTES.LEARNING_PLANS, icon: FolderKanban, exact: false },
  { label: "Sessions", path: ROUTES.LEARNING_SESSIONS, icon: CalendarClock, exact: true },
  { label: "Goals", path: ROUTES.LEARNING_GOALS, icon: Target, exact: true },
  { label: "Notes", path: ROUTES.LEARNING_NOTES, icon: NotebookPen, exact: true },
  { label: "Bookmarks", path: ROUTES.LEARNING_BOOKMARKS, icon: Bookmark, exact: true },
] as const;

/**
 * Navigation tabs shared across Personal Learning Workspace sub-routes
 * plus a persistent indicator when an active study timer is running.
 */
export function LearningSubnav(): React.JSX.Element {
  const location = useLocation();
  const timerQuery = useActiveTimerQuery();
  const activeTimer = timerQuery.data;

  return (
    <div className="space-y-3">
      <nav
        aria-label="Learning workspace sections"
        className="flex flex-wrap gap-2 border-b border-border pb-3"
      >
        {SUBNAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = item.exact
            ? location.pathname === item.path
            : location.pathname === item.path || location.pathname.startsWith(`${item.path}/`);

          return (
            <Link
              key={item.path}
              to={item.path}
              aria-current={isActive ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                isActive
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:bg-accent hover:text-accent-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {activeTimer ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/40 bg-primary/10 px-4 py-2 text-xs"
        >
          <div className="flex items-center gap-2">
            <Timer className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>
              Active timer running for <strong>{activeTimer.conceptName}</strong>
              {activeTimer.planTitle ? ` (${activeTimer.planTitle})` : ""}
            </span>
            <Badge variant="outline" className="font-mono text-[10px]">
              Started {new Date(activeTimer.startedAt).toLocaleTimeString()}
            </Badge>
          </div>
          <Link
            to={ROUTES.LEARNING_SESSIONS}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Review or Stop Timer
          </Link>
        </div>
      ) : null}
    </div>
  );
}

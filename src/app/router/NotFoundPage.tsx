import { ArrowLeft, FileQuestion } from "lucide-react";
import { Link, useLocation } from "react-router";
import { EmptyState } from "@/shared/components/empty-state";
import { PageHeader } from "@/shared/components/page-header";
import { Button } from "@/shared/components/ui/button";
import { ROUTES } from "@/shared/constants/navigation";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

/**
 * Fallback route view for unrecognised paths.
 */
export function NotFoundPage(): React.JSX.Element {
  const location = useLocation();
  useDocumentTitle("Page Not Found");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Page Not Found"
        description="The requested route does not match an active CyberNexus page."
        badge="404"
      />

      <EmptyState
        icon={FileQuestion}
        title="No route registered for this path"
        description={`No view is configured for "${location.pathname}". Return to the platform overview or choose a route from the navigation menu.`}
        action={
          <Button variant="default" size="sm" asChild>
            <Link to={ROUTES.HOME}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Return to Overview
            </Link>
          </Button>
        }
      />
    </div>
  );
}

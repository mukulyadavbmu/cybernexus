import { ArrowLeft, Wrench } from "lucide-react";
import { Link, useParams } from "react-router";
import { UtilityPanelLayout } from "@/modules/toolkit/components/UtilityPanelLayout";
import { UtilityWorkbench } from "@/modules/toolkit/components/UtilityWorkbench";
import { getBuiltInUtilityBySlug } from "@/modules/toolkit/services/toolkitService";
import { EmptyState } from "@/shared/components/empty-state";
import { Button } from "@/shared/components/ui/button";
import { ROUTES } from "@/shared/constants/navigation";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

export function UtilityDetailPage(): React.JSX.Element {
  const { utilitySlug = "" } = useParams();
  const utility = getBuiltInUtilityBySlug(utilitySlug);

  useDocumentTitle(utility ? `${utility.title} — Toolkit` : "Utility Not Found");

  if (!utility) {
    return (
      <EmptyState
        icon={Wrench}
        title="Toolkit utility not found"
        description={`No built-in utility matches slug "${utilitySlug}".`}
        action={
          <Button asChild variant="outline" size="sm">
            <Link to={ROUTES.TOOLS}>
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Return to Toolkit
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <UtilityPanelLayout meta={utility}>
      <UtilityWorkbench slug={utility.slug} />
    </UtilityPanelLayout>
  );
}

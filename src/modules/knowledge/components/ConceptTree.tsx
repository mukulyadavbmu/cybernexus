import { ChevronDown, ChevronRight, FileText } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";
import type { ConceptTreeNode } from "@/modules/knowledge/types/knowledge.types";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { ROUTES } from "@/shared/constants/navigation";

export interface ConceptTreeProps {
  nodes: readonly ConceptTreeNode[];
  onSelectConcept?: (conceptId: string) => void;
  selectedConceptId?: string | null;
  showStatusBadge?: boolean;
  /** Depth threshold expanded on initial render (`1` opens roots so level-1 children show while deeper levels collapse). */
  defaultExpandedDepth?: number;
}

interface ConceptTreeItemProps {
  node: ConceptTreeNode;
  onSelectConcept?: (conceptId: string) => void;
  selectedConceptId?: string | null;
  showStatusBadge?: boolean;
  defaultExpandedDepth: number;
  resetToken: number;
}

function ConceptTreeItem({
  node,
  onSelectConcept,
  selectedConceptId,
  showStatusBadge = false,
  defaultExpandedDepth,
  resetToken,
}: ConceptTreeItemProps): React.JSX.Element {
  const [toggleState, setToggleState] = useState<{ token: number; expanded: boolean }>({
    token: resetToken,
    expanded: node.depth < defaultExpandedDepth,
  });
  const expanded =
    toggleState.token === resetToken ? toggleState.expanded : node.depth < defaultExpandedDepth;

  const hasChildren = node.children.length > 0;
  const isSelected = selectedConceptId === node.concept.id;

  return (
    <li className="space-y-1">
      <div
        className={cn(
          "flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-sm transition-colors",
          isSelected ? "bg-primary/15 text-primary ring-1 ring-primary/30" : "hover:bg-accent/60"
        )}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {hasChildren ? (
            <button
              type="button"
              aria-expanded={expanded}
              aria-label={
                expanded ? `Collapse ${node.concept.name}` : `Expand ${node.concept.name}`
              }
              onClick={() => {
                setToggleState({ token: resetToken, expanded: !expanded });
              }}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {expanded ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          ) : (
            <span className="flex h-6 w-6 shrink-0 items-center justify-center text-muted-foreground/60">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          )}

          {onSelectConcept ? (
            <button
              type="button"
              onClick={() => {
                onSelectConcept(node.concept.id);
              }}
              className="truncate text-left font-medium text-foreground hover:text-primary"
            >
              {node.concept.name}
            </button>
          ) : (
            <Link
              to={ROUTES.CONCEPT_DETAIL(node.concept.slug)}
              className="truncate font-medium text-foreground hover:text-primary"
            >
              {node.concept.name}
            </Link>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {node.membershipType === "secondary" ? (
            <Badge variant="outline" className="text-[10px]">
              cross-domain
            </Badge>
          ) : null}
          {node.concept.difficulty ? (
            <Badge variant="secondary" className="text-[10px] capitalize">
              {node.concept.difficulty}
            </Badge>
          ) : null}
          {showStatusBadge ? (
            <Badge variant="outline" className="text-[10px]">
              {node.concept.status}
            </Badge>
          ) : null}
        </div>
      </div>

      {hasChildren && expanded ? (
        <ul className="ml-4 space-y-1 border-l border-border pl-3">
          {node.children.map((child) => (
            <ConceptTreeItem
              key={child.concept.id}
              node={child}
              onSelectConcept={onSelectConcept}
              selectedConceptId={selectedConceptId}
              showStatusBadge={showStatusBadge}
              defaultExpandedDepth={defaultExpandedDepth}
              resetToken={resetToken}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/**
 * Renders an arbitrary-depth recursive concept tree without expanding deep nesting automatically.
 */
export function ConceptTree({
  nodes,
  onSelectConcept,
  selectedConceptId,
  showStatusBadge = false,
  defaultExpandedDepth = 1,
}: ConceptTreeProps): React.JSX.Element {
  const [depthLimit, setDepthLimit] = useState(defaultExpandedDepth);
  const [resetToken, setResetToken] = useState(0);

  const hasNestedNodes = nodes.some((node) => node.children.length > 0);

  return (
    <div className="space-y-2">
      {hasNestedNodes ? (
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => {
              setDepthLimit(Number.MAX_SAFE_INTEGER);
              setResetToken((prev) => prev + 1);
            }}
          >
            Expand All
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => {
              setDepthLimit(0);
              setResetToken((prev) => prev + 1);
            }}
          >
            Collapse All
          </Button>
        </div>
      ) : null}

      <ul className="space-y-1" role="tree">
        {nodes.map((node) => (
          <ConceptTreeItem
            key={node.concept.id}
            node={node}
            onSelectConcept={onSelectConcept}
            selectedConceptId={selectedConceptId}
            showStatusBadge={showStatusBadge}
            defaultExpandedDepth={depthLimit}
            resetToken={resetToken}
          />
        ))}
      </ul>
    </div>
  );
}

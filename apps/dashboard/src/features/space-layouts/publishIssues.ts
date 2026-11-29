import type { LayoutPublishIssue } from "@ticketing/contracts";

// What the user reads instead of one line per element: 40 seats sharing a
// label are one problem to fix, not 40.
export interface PublishIssueSummary {
  noSellable: boolean;
  emptyLabels: number;
  // In the order each label first clashes in the drawing.
  duplicates: { label: string; count: number }[];
}

export function summarizePublishIssues(
  issues: LayoutPublishIssue[],
): PublishIssueSummary {
  const counts = new Map<string, number>();
  let emptyLabels = 0;
  let noSellable = false;

  for (const issue of issues) {
    if (issue.code === "no-sellable-elements") noSellable = true;
    else if (issue.code === "empty-label") emptyLabels += 1;
    else counts.set(issue.label, (counts.get(issue.label) ?? 0) + 1);
  }

  return {
    noSellable,
    emptyLabels,
    duplicates: [...counts].map(([label, count]) => ({ label, count })),
  };
}

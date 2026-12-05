import React from "react";

/**
 * StatusBadge
 * Displays color-coded status pills:
 * - Pending: Yellow/Orange
 * - Approved: Green
 * - Rejected: Red
 */
export default function StatusBadge({ status }) {
  const normalized = (status || "").toLowerCase();
  let badgeClass = "status-badge";
  if (normalized === "pending") badgeClass += " status-pending";
  else if (normalized === "approved") badgeClass += " status-approved";
  else if (normalized === "rejected") badgeClass += " status-rejected";

  return <span className={badgeClass}>{status}</span>;
}

import type { ReactNode } from "react";

// Re-mounts on every navigation inside the app shell, giving each page an entrance transition.
export default function AppTemplate({ children }: { children: ReactNode }) {
  return <div className="animate-page">{children}</div>;
}

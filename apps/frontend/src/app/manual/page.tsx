import type { Metadata } from "next";
import { ManualContent } from "./ManualContent";

export const metadata: Metadata = { title: "Alpha Shield — Manual" };

export default function ManualPage() {
  return <ManualContent />;
}

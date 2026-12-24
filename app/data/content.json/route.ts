import { works } from "../../(portfolio)/catalog";
import content from "@/data/content.json";

export const dynamic = "force-static";
export function GET() {
  // The admin and PDF generator read the complete repository document separately.
  const cases = works;
  const ids = new Set(cases.map(item => item.id));
  return Response.json({
    cases,
    defaultOrder: content.defaultOrder.filter(id => ids.has(id)),
    photographyCaseOrder: content.photographyCaseOrder.filter(id => ids.has(id)),
  });
}

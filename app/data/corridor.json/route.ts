import corridor from "@/data/corridor.json";

export const dynamic = "force-static";
export function GET() {
  return Response.json(corridor);
}

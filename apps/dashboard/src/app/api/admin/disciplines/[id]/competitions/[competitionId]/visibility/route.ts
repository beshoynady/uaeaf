import { NextResponse } from "next/server";
import { forwardWrite } from "@/lib/api/admin-write";
import { readJson } from "@/lib/admin/hero-requests";
import { isMongoId } from "@/lib/admin/request-shapes";
import { readCompetitionVisibility } from "@/lib/admin/athletics/discipline-requests";

/**
 * Takes one competition off the site or puts it back (`disciplines:Publish`
 * upstream; at once, outside the draft). The competition switch writes only
 * through this route.
 */
export const PATCH = async (
  request: Request,
  { params }: { params: Promise<{ id: string; competitionId: string }> },
) => {
  const { id, competitionId } = await params;
  if (!isMongoId(id) || !isMongoId(competitionId)) {
    return NextResponse.json({ code: "notFound" }, { status: 404 });
  }
  const parsed = readCompetitionVisibility(await readJson(request));
  if (!parsed.ok) {
    return NextResponse.json({ code: "invalidRequest" }, { status: 400 });
  }
  return forwardWrite(`/disciplines/${id}/competitions/${competitionId}/visibility`, {
    method: "PATCH",
    body: parsed.body,
  });
};

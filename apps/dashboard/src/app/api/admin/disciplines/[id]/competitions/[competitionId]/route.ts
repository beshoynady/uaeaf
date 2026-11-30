import { NextResponse } from "next/server";
import { forwardWrite } from "@/lib/api/admin-write";
import { readJson } from "@/lib/admin/hero-requests";
import { isMongoId } from "@/lib/admin/request-shapes";
import { readPatchCompetition } from "@/lib/admin/athletics/discipline-requests";

type Params = { params: Promise<{ id: string; competitionId: string }> };

const notFound = () => NextResponse.json({ code: "notFound" }, { status: 404 });

/** Saves one competition (`disciplines:Update` upstream, and `assertCanEdit`). */
export const PATCH = async (request: Request, { params }: Params) => {
  const { id, competitionId } = await params;
  if (!isMongoId(id) || !isMongoId(competitionId)) return notFound();
  const parsed = readPatchCompetition(await readJson(request));
  if (!parsed.ok) {
    return NextResponse.json({ code: "invalidRequest" }, { status: 400 });
  }
  return forwardWrite(`/disciplines/${id}/competitions/${competitionId}`, { method: "PATCH", body: parsed.body });
};

/** Removes one competition from its discipline (`disciplines:Update`). */
export const DELETE = async (_request: Request, { params }: Params) => {
  const { id, competitionId } = await params;
  if (!isMongoId(id) || !isMongoId(competitionId)) return notFound();
  return forwardWrite(`/disciplines/${id}/competitions/${competitionId}`, { method: "DELETE" });
};

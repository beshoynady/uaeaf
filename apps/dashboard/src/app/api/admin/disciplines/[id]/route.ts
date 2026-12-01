import { NextResponse } from "next/server";
import { forwardWrite } from "@/lib/api/admin-write";
import { readJson } from "@/lib/admin/hero-requests";
import { isMongoId } from "@/lib/admin/request-shapes";
import { readPatchDiscipline } from "@/lib/admin/athletics/discipline-requests";

type Params = { params: Promise<{ id: string }> };

const notFound = () => NextResponse.json({ code: "notFound" }, { status: 404 });

/**
 * Saves a discipline's content (`disciplines:Update` upstream, and
 * `assertCanEdit` at the moment of the write). Not the generic editorial
 * save, which forwards a body as sent: this one is read field by field.
 */
export const PATCH = async (request: Request, { params }: Params) => {
  const { id } = await params;
  // The URL never chooses the upstream route: a malformed id names nothing.
  if (!isMongoId(id)) return notFound();
  const parsed = readPatchDiscipline(await readJson(request));
  if (!parsed.ok) {
    return NextResponse.json({ code: "invalidRequest" }, { status: 400 });
  }
  return forwardWrite(`/disciplines/${id}`, { method: "PATCH", body: parsed.body });
};

/**
 * Archives a discipline (`disciplines:Archive` upstream). Refused with
 * `disciplineInUse` while it holds competitions or people point at it; the
 * refusal's `competitions` and `referrers` are passed on (`failureDetails`).
 */
export const DELETE = async (_request: Request, { params }: Params) => {
  const { id } = await params;
  if (!isMongoId(id)) return notFound();
  return forwardWrite(`/disciplines/${id}`, { method: "DELETE" });
};

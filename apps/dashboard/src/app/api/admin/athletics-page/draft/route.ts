import { NextResponse } from "next/server";
import { forwardRead, forwardWrite } from "@/lib/api/admin-write";
import { readJson } from "@/lib/admin/hero-requests";
import { readPatchAthleticsPage } from "@/lib/admin/athletics/athletics-page-requests";

/**
 * The athletics page's draft (api-contracts §5). Its own handler because the
 * page saves at `/athletics-page/draft`, not at `/:id` where the generic
 * editorial save would send it.
 *
 * `GET` (`athleticsPage:Read`). Before the first save the API answers `null`,
 * which `forwardRead` turns into 404 `notFound` (gap 1); a caller reading
 * this treats that 404 as "nothing saved yet" — the empty form — never as a
 * missing page. The editor screen itself reads on the server, where `null`
 * is read as exactly that.
 */
export const GET = async () => forwardRead("/athletics-page/draft");

/**
 * `PATCH` (`athleticsPage:Update`, and `assertCanEdit` once the row exists).
 * The first save creates the row, switched off. Read field by field first,
 * so a malformed body is a 400 here and no stray key reaches the API.
 */
export const PATCH = async (request: Request) => {
  const parsed = readPatchAthleticsPage(await readJson(request));
  if (!parsed.ok) {
    return NextResponse.json({ code: "invalidRequest" }, { status: 400 });
  }
  return forwardWrite("/athletics-page/draft", { method: "PATCH", body: parsed.body });
};

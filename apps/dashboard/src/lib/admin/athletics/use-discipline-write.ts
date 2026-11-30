"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

/**
 * One disciplines-screen write, and what to say when it fails.
 *
 * `useSeasonWrite`'s contract — a refusal is never silent, the caller gets
 * the outcome back, and nothing the person typed is touched on failure (the
 * draft lives in the form's state, which this never resets). The difference
 * is the sentence: the disciplines' refusals carry what they name — the
 * repeated record slots, the season's codes, the competitions and kinds of
 * record still using a discipline — and the sentence says it.
 *
 * Words come from `Disciplines.errors` where the shared copy is wrong here
 * (`slugTaken` is worded for an article), and from `WriteErrors` for
 * everything else, so a missing permission reads as it does on every screen.
 */
export type DisciplineWriteOutcome = { ok: true; body: unknown } | { ok: false; code: string | null };

/** Which address a `slugTaken` is about. */
export type SlugOwner = "discipline" | "competition";

export const useDisciplineWrite = (slugOwner: SlugOwner = "discipline") => {
  const t = useTranslations("Disciplines");
  const writeErrors = useTranslations("WriteErrors");

  const [busy, setBusy] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const describe = (body: unknown): string => {
    const answer = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
    const code = typeof answer.code === "string" ? answer.code : "serviceUnavailable";
    const separator = t("listSeparator");

    if (code === "slugTaken") return t(slugOwner === "competition" ? "errors.competitionSlugTaken" : "errors.slugTaken");

    if (code === "disciplineInUse") {
      const parts: string[] = [];
      if (typeof answer.competitions === "number" && answer.competitions > 0) {
        parts.push(t("inUseCompetitions", { count: answer.competitions }));
      }
      if (Array.isArray(answer.referrers)) {
        answer.referrers.forEach((referrer) => {
          if (typeof referrer === "string") {
            parts.push(t.has(`referrers.${referrer}`) ? t(`referrers.${referrer}`) : referrer);
          }
        });
      }
      return parts.length > 0
        ? `${writeErrors("disciplineInUse")} ${t("failureNames", { names: parts.join(separator) })}`
        : writeErrors("disciplineInUse");
    }

    if (code === "competitionRecordDuplicate" && Array.isArray(answer.pairs)) {
      const names = answer.pairs.flatMap((pair) => {
        const entry = pair as { scope?: unknown; gender?: unknown };
        return typeof entry.scope === "string" && typeof entry.gender === "string"
          ? [t("recordSlot", { scope: t(`scope.${entry.scope}`), gender: t(`gender.${entry.gender}`) })]
          : [];
      });
      return names.length > 0
        ? `${writeErrors(code)} ${t("failureNames", { names: names.join(separator) })}`
        : writeErrors(code);
    }

    if (code === "ageCategoryUnknown" && Array.isArray(answer.codes)) {
      const codes = answer.codes.filter((entry): entry is string => typeof entry === "string");
      return codes.length > 0
        ? `${writeErrors(code)} ${t("availableCodes", { codes: codes.join(separator) })}`
        : `${writeErrors(code)} ${t("noCurrentCodes")}`;
    }

    return writeErrors.has(code) ? writeErrors(code) : writeErrors("serviceUnavailable");
  };

  /** `label` names the write in flight, so only its control shows progress. */
  const send = async (label: string, path: string, init: RequestInit): Promise<DisciplineWriteOutcome> => {
    setBusy(label);
    setFailure(null);
    try {
      const response = await fetch(path, init);
      const body: unknown = await response.json().catch(() => null);
      if (response.ok) return { ok: true, body };
      setFailure(describe(body));
      const code = (body as { code?: unknown } | null)?.code;
      return { ok: false, code: typeof code === "string" ? code : null };
    } catch {
      // Never reached the server: from the editor's side, the same situation
      // as an unreachable service.
      setFailure(writeErrors("serviceUnavailable"));
      return { ok: false, code: null };
    } finally {
      setBusy(null);
    }
  };

  const json = (body: unknown, method: "POST" | "PATCH" | "PUT" = "POST"): RequestInit => ({
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  return { busy, failure, setFailure, send, json };
};

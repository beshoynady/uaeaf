"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { TextField } from "@/components/auth/text-field";
import { EditorialStatusPanel } from "@/components/admin/editorial/status-panel";
import { Button } from "@/components/ui/button";
import { ChoiceCard, ChoiceCardGroup } from "@/components/ui/choice-card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormSection } from "@/components/ui/form-section";
import { InlineConfirm } from "@/components/ui/inline-confirm";
import { PageHeader } from "@/components/ui/page-header";
import { SelectField } from "@/components/ui/select-field";
import { useToast } from "@/components/ui/toast";
import { WriteFailure } from "@/components/ui/write-failure";
import { localized } from "@/lib/api/types";
import { useUnsavedGuard } from "@/lib/admin/use-unsaved-guard";
import {
  draftCopiedFrom,
  draftFromSet,
  draftProblems,
  hasProblems,
  toAgeCategorySet,
  toPatchBody,
} from "@/lib/admin/athletics/age-category-draft";
import type {
  AdminAgeCategorySet,
  AgeCategoryDraft,
  CategoryDraft,
  SeasonOption,
} from "@/lib/admin/athletics/age-category-draft";
import type { AgeCategoryPermissions } from "@/lib/admin/athletics/age-categories-screen";
import type { EditorialState } from "@/lib/admin/editorial-state";
import { CalculatorCard, ChecksCard, UsageCard } from "./age-category-cards";
import { AgeCategoryRows } from "./age-category-rows";

/**
 * The age categories of one season (dash-04 / dash-04b).
 *
 * -- One season at a time -------------------------------------------------------
 *
 * The season is in the address. Switching it is a navigation, and unsaved
 * work is asked about first — read when the switch is asked for, from the
 * state as it is then (CLAUDE.md §31), never from a flag set when the page
 * opened. The page remounts this component for the new season, which is what
 * throws the old draft away once that is confirmed.
 *
 * -- Save ---------------------------------------------------------------------
 *
 * Save sends the whole draft. An overlap between two rows disables it, with
 * the reason printed beside it (plan, Task 4): that is the one refusal the API
 * will certainly answer and the checks already know about. Every other
 * problem is judged at the press, from the draft as it is then, and drawn
 * beside the row that causes it. The API re-checks everything and its
 * refusals are named, with the rows or codes they carry.
 *
 * -- Publish ------------------------------------------------------------------
 *
 * The shared editorial status panel, unchanged: the server decides which
 * decisions this reader may take. It acts on the saved set, so while there is
 * unsaved work it is made inert and says why (PENDING FIGMA BACK-SYNC: the
 * design draws no publishing panel).
 */
export const AgeCategoryEditor = ({
  seasons,
  season,
  set,
  copySource,
  editorial,
  usage,
  permissions,
  trail,
  previewHref,
  locale,
  currentYear,
}: {
  seasons: SeasonOption[];
  season: SeasonOption | null;
  set: AdminAgeCategorySet | null;
  copySource: { season: SeasonOption; set: AdminAgeCategorySet } | null;
  editorial: EditorialState | null;
  usage: Record<string, number> | null;
  permissions: AgeCategoryPermissions;
  trail: string;
  previewHref: string | null;
  locale: "ar" | "en";
  currentYear: number;
}) => {
  const t = useTranslations("AgeCategories");
  const writeErrors = useTranslations("WriteErrors");
  const router = useRouter();
  const toast = useToast();

  const [saved, setSaved] = useState<AdminAgeCategorySet | null>(set);
  const [draft, setDraft] = useState<AgeCategoryDraft | null>(() => (set ? draftFromSet(set) : null));
  const [dirty, setDirty] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState<"save" | "create" | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [pendingSeason, setPendingSeason] = useState<string | null>(null);
  const [confirmingCopy, setConfirmingCopy] = useState(false);
  /** Counts the edits made, so a save marks the form saved only when nothing
   *  was typed while it was in flight (CLAUDE.md §31). */
  const edits = useRef(0);

  useUnsavedGuard(dirty);

  const seasonName = (option: SeasonOption) => localized(option.name, locale) || option.id;

  const change = (next: (current: AgeCategoryDraft) => AgeCategoryDraft) => {
    edits.current += 1;
    setDirty(true);
    setFailure(null);
    setDraft((current) => (current ? next(current) : current));
  };

  const problems = draft ? draftProblems(draft) : null;
  const overlapped = problems !== null && problems.overlaps.length > 0;
  const separator = t("listSeparator");
  const canEdit = permissions.canUpdate && busy === null;

  /** The API's refusal, in words, with the rows or codes it names. */
  const describeFailure = (body: unknown): string => {
    const answer = (typeof body === "object" && body !== null ? body : {}) as {
      code?: unknown;
      codes?: unknown;
      pairs?: unknown;
      row?: { code?: unknown };
    };
    const code = typeof answer.code === "string" && writeErrors.has(answer.code) ? answer.code : "serviceUnavailable";
    const names = Array.isArray(answer.pairs)
      ? answer.pairs.map((pair) => (Array.isArray(pair) ? pair.join(" / ") : "")).join(separator)
      : Array.isArray(answer.codes)
        ? answer.codes.join(separator)
        : typeof answer.row?.code === "string"
          ? answer.row.code
          : "";
    return names ? `${writeErrors(code)} ${t("failureNames", { names })}` : writeErrors(code);
  };

  // ── Season ──────────────────────────────────────────────────────────────

  const openSeason = (id: string) => router.push(`/athletics/age-categories?season=${encodeURIComponent(id)}`);

  const pickSeason = (id: string) => {
    if (!season || id === season.id) return;
    // Read now: work typed after the page opened counts.
    if (dirty) {
      setPendingSeason(id);
      return;
    }
    openSeason(id);
  };

  // ── Writes ──────────────────────────────────────────────────────────────

  const create = async (copyFrom: string | null) => {
    if (!season) return;
    setBusy("create");
    setFailure(null);
    try {
      const response = await fetch("/api/admin/age-category-sets", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(copyFrom ? { seasonId: season.id, copyFromSeasonId: copyFrom } : { seasonId: season.id }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setFailure(describeFailure(body));
        return;
      }
      toast.show({ tone: "success", title: t("createdToast"), description: seasonName(season), source: "api", dedupeKey: "ageCategorySets:created" });
      // The page reads the new set and remounts this form around it.
      router.refresh();
    } catch {
      setFailure(writeErrors("serviceUnavailable"));
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (!draft || !saved) return;
    // Judged at the press, from the draft as it is now.
    if (hasProblems(draftProblems(draft))) {
      setShowErrors(true);
      setFailure(t("fixBeforeSave"));
      return;
    }

    const sent = edits.current;
    setBusy("save");
    setFailure(null);
    try {
      const response = await fetch(`/api/admin/age-category-sets/${saved.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(toPatchBody(draft)),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setFailure(describeFailure(body));
        return;
      }
      const next = toAgeCategorySet(body);
      if (next) setSaved(next);
      // An edit typed after the press was not in that save: it stays unsaved,
      // and the draft is left as typed. Otherwise the stored rows (with the
      // ids new rows were given) become the draft.
      if (edits.current === sent) {
        setDirty(false);
        if (next) setDraft(draftFromSet(next));
      }
      setShowErrors(false);
      toast.show({ tone: "success", title: t("savedToast"), description: season ? seasonName(season) : undefined, source: "api", dedupeKey: "ageCategorySets:saved" });
      // The status panel's state (its `updatedAt`) changed with the save.
      router.refresh();
    } catch {
      setFailure(writeErrors("serviceUnavailable"));
    } finally {
      setBusy(null);
    }
  };

  const copyIntoDraft = () => {
    if (!copySource) return;
    change(() => draftCopiedFrom(copySource.set));
  };

  const pressCopy = () => {
    if (!copySource) return;
    if (!saved) {
      void create(copySource.season.id);
      return;
    }
    // Replacing rows that exist is asked about; read at the press.
    if (draft && draft.categories.length > 0) {
      setConfirmingCopy(true);
      return;
    }
    copyIntoDraft();
  };

  // ── Usage ───────────────────────────────────────────────────────────────

  const storedCode = (row: CategoryDraft): string | null =>
    row.id ? (saved?.categories.find((category) => category.id === row.id)?.code ?? null) : null;
  const lockedCount = (row: CategoryDraft): number => {
    const code = storedCode(row);
    return code && usage ? (usage[code] ?? 0) : 0;
  };
  const usageTotal =
    usage === null ? null : (saved?.categories ?? []).reduce((total, category) => total + (usage[category.code] ?? 0), 0);

  // ── Drawing ─────────────────────────────────────────────────────────────

  const canCopy = saved ? permissions.canUpdate : permissions.canCreate;
  const copyButton = copySource && canCopy ? (
    <Button variant="secondary" disabled={busy !== null} onClick={pressCopy}>
      {t("copyFrom", { season: seasonName(copySource.season) })}
    </Button>
  ) : null;

  const header = (
    <PageHeader
      title={t("title")}
      breadcrumb={[{ label: trail }, { label: t("title") }]}
      actions={
        saved ? (
          <>
            <p role="status" className="text-label text-[color:var(--color-text-secondary)]">
              {dirty ? t("unsaved") : t("allSaved")}
            </p>
            {copyButton}
            {permissions.canUpdate ? (
              <Button
                loading={busy === "save"}
                disabled={overlapped || busy !== null}
                aria-describedby={overlapped ? "age-save-blocked" : undefined}
                onClick={() => void save()}
              >
                {t("save")}
              </Button>
            ) : (
              <p className="text-label text-[color:var(--color-text-muted)]">{t("readOnly")}</p>
            )}
          </>
        ) : undefined
      }
    />
  );

  const seasonBar = season ? (
    <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[color:var(--color-border-default)] bg-[color:var(--color-surface-raised)] p-4 md:flex-row md:items-center md:gap-5">
      <div className="md:w-80 md:shrink-0">
        <SelectField
          id="age-season"
          label={t("seasonLabel")}
          value={season.id}
          disabled={busy !== null}
          onChange={(event) => pickSeason(event.target.value)}
          options={seasons.map((option) => ({
            value: option.id,
            label: option.isCurrent ? t("seasonCurrent", { season: seasonName(option) }) : seasonName(option),
          }))}
        />
      </div>
      <p className="text-caption text-[color:var(--color-text-secondary)]">{t("seasonHint")}</p>
    </div>
  ) : null;

  const switchConfirm =
    pendingSeason !== null ? (
      <InlineConfirm
        message={t("switchConfirm", {
          season: seasonName(seasons.find((option) => option.id === pendingSeason) ?? { id: pendingSeason, name: { ar: "", en: "" }, isCurrent: false, startDate: null }),
        })}
        confirmLabel={t("switchDiscard")}
        cancelLabel={t("switchStay")}
        onConfirm={() => {
          const target = pendingSeason;
          setPendingSeason(null);
          setDirty(false);
          openSeason(target);
        }}
        onCancel={() => setPendingSeason(null)}
      />
    ) : null;

  if (!season) {
    return (
      <div className="flex flex-col gap-5">
        {header}
        <EmptyState icon="inbox" title={t("noSeasonsTitle")} body={t("noSeasonsBody")} />
      </div>
    );
  }

  if (!saved || !draft || !problems) {
    return (
      <div className="flex flex-col gap-5">
        {header}
        {seasonBar}
        <WriteFailure message={failure} />
        <EmptyState
          icon="inbox"
          title={t("noSetTitle")}
          body={permissions.canCreate ? t("noSetBody") : t("noSetReadOnly")}
          action={
            permissions.canCreate ? (
              <div className="flex flex-wrap gap-3">
                <Button loading={busy === "create"} disabled={busy !== null} onClick={() => void create(null)}>
                  {t("startEmpty")}
                </Button>
                {copyButton}
              </div>
            ) : undefined
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {header}

      {overlapped ? (
        <p
          id="age-save-blocked"
          className="rounded-[var(--radius-md)] bg-[color-mix(in_srgb,var(--color-semantic-error)_10%,transparent)] px-4 py-3 text-label font-medium text-[color:var(--color-semantic-error-text)]"
        >
          {t("saveBlocked", { pairs: problems.overlaps.map(([a, b]) => t("pair", { a, b })).join(separator) })}
        </p>
      ) : null}

      {seasonBar}
      {switchConfirm}

      {confirmingCopy && copySource ? (
        <InlineConfirm
          message={t("copyConfirm", { season: seasonName(copySource.season) })}
          confirmLabel={t("copyConfirmReplace")}
          cancelLabel={t("copyConfirmKeep")}
          onConfirm={() => {
            setConfirmingCopy(false);
            copyIntoDraft();
          }}
          onCancel={() => setConfirmingCopy(false)}
        />
      ) : null}

      <WriteFailure message={failure} />

      <FormSection number={1} title={t("sectionBasis")}>
        <ChoiceCardGroup legend={t("basisLegend")}>
          <ChoiceCard
            name="age-basis"
            value="AgeAtDate"
            checked={draft.basis === "AgeAtDate"}
            disabled={!canEdit}
            onSelect={() => change((current) => ({ ...current, basis: "AgeAtDate" }))}
            title={t("basisAgeTitle")}
            description={t("basisAgeBody")}
          />
          <ChoiceCard
            name="age-basis"
            value="BirthDateRange"
            checked={draft.basis === "BirthDateRange"}
            disabled={!canEdit}
            onSelect={() => change((current) => ({ ...current, basis: "BirthDateRange" }))}
            title={t("basisDatesTitle")}
            description={t("basisDatesBody")}
          />
        </ChoiceCardGroup>
        {draft.basis === "AgeAtDate" ? (
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              id="age-reference"
              label={t("referenceLabel")}
              type="date"
              required
              value={draft.referenceDate}
              disabled={!canEdit}
              onChange={(event) => {
                const value = event.target.value;
                change((current) => ({ ...current, referenceDate: value }));
              }}
              hint={t("referenceHint")}
              error={showErrors && problems.referenceRequired ? t("referenceRequired") : null}
            />
          </div>
        ) : null}
      </FormSection>

      <FormSection number={2} title={t("sectionCategories")}>
        <p className="text-caption text-[color:var(--color-text-secondary)]">{t("orderHint")}</p>
        <AgeCategoryRows
          draft={draft}
          problems={problems}
          showErrors={showErrors}
          disabled={!canEdit}
          lockedCount={lockedCount}
          locale={locale}
          onChange={(rows) => change((current) => ({ ...current, categories: rows }))}
        />
      </FormSection>

      <div className="grid items-start gap-5 xl:grid-cols-3">
        <ChecksCard draft={draft} problems={problems} locale={locale} />
        <CalculatorCard draft={draft} locale={locale} currentYear={currentYear} previewHref={previewHref} />
        <UsageCard count={usageTotal} />
      </div>

      {editorial ? (
        <section aria-label={t("publishingLabel")} className="flex flex-col gap-3">
          {dirty ? (
            <p className="rounded-[var(--radius-md)] bg-[color-mix(in_srgb,var(--color-semantic-warning)_10%,transparent)] px-4 py-3 text-label text-[color:var(--color-semantic-warning-text)]">
              {t("publishNeedsSave")}
            </p>
          ) : null}
          {/* Inert while there is unsaved work: every decision here acts on
              the saved set, and a publish pressed now would publish less
              than the screen shows. */}
          <div inert={dirty} className={dirty ? "opacity-[var(--opacity-disabled)]" : undefined}>
            <EditorialStatusPanel
              entityType="ageCategorySets"
              entityId={saved.id}
              state={editorial}
              fieldLabels={{ categories: t("sectionCategories"), referenceDate: t("referenceLabel") }}
            />
          </div>
        </section>
      ) : (
        <p className="text-caption text-[color:var(--color-text-muted)]">{t("publishStateUnavailable")}</p>
      )}
    </div>
  );
};

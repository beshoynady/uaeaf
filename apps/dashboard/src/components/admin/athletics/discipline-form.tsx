"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { BilingualField } from "@/components/admin/bilingual-field";
import { EditorialStatusPanel } from "@/components/admin/editorial/status-panel";
import { SeoFields } from "@/components/admin/editorial-editor/seo-fields";
import { MediaPicker } from "@/components/admin/pages/media-picker";
import { TextField } from "@/components/auth/text-field";
import { Button } from "@/components/ui/button";
import { CharCounter } from "@/components/ui/char-counter";
import { FormSection } from "@/components/ui/form-section";
import { InlineConfirm } from "@/components/ui/inline-confirm";
import { BUTTON_GHOST, BUTTON_SECONDARY } from "@/components/ui/interactive";
import { RequiredHint } from "@/components/ui/required-field";
import { SettingsCard } from "@/components/ui/settings-card";
import { StickyFormActions } from "@/components/ui/sticky-form-actions";
import { SwitchField } from "@/components/ui/switch-field";
import { useToast } from "@/components/ui/toast";
import { WriteFailure } from "@/components/ui/write-failure";
import { UiIcon } from "@/lib/icons/ui-icons";
import { localized } from "@/lib/api/types";
import { suggestSlug } from "@/lib/admin/articles";
import { formatSeasonDay } from "@/lib/admin/seasons/season-dates";
import { useUnsavedGuard } from "@/lib/admin/use-unsaved-guard";
import {
  DISCIPLINE_DESCRIPTION_MAX,
  disciplineProblems,
  draftFromDiscipline,
  toAdminDiscipline,
  toDisciplineBody,
} from "@/lib/admin/athletics/discipline-draft";
import { useDisciplineWrite } from "@/lib/admin/athletics/use-discipline-write";
import type { AdminDiscipline, DisciplineDraft, DisciplineProblem } from "@/lib/admin/athletics/discipline-draft";
import type { DisciplinePermissions } from "@/lib/admin/athletics/disciplines-screen";
import type { EditorialState } from "@/lib/admin/editorial-state";
import type { MediaAssetOption } from "@/components/admin/pages/media-picker";
import { IconPicker } from "./icon-picker";
import { DragGrip, MeasurementChip, MoveButtons, WarningNote, moved } from "./discipline-parts";

/**
 * Adding a discipline, and changing one (dash-02) — one component for both,
 * as the season form is.
 *
 * -- Three kinds of write, kept apart ------------------------------------------
 *
 * - **Save** writes the content (`PATCH /disciplines/:id`): the names, the
 *   address, the icon, the short description, the pictures, the about text
 *   and the SEO fields. A refusal leaves every field as typed.
 * - **The two switches** in the status card (owner Decision 1) write only to
 *   `PATCH /disciplines/:id/visibility`, at once, and are never part of the
 *   save. `disciplines:Publish`; without it they are disabled with the reason.
 * - **The competitions' order** writes `PUT /disciplines/:id/competitions/order`
 *   the moment a row moves (`disciplines:Update`).
 *
 * Archiving is a secondary action of the usage card (owner Decision 6), behind
 * the shared inline confirmation; a `disciplineInUse` refusal says how many
 * competitions and which records still use it.
 *
 * -- Save is never disabled ------------------------------------------------------
 *
 * The press is answered with the problems, beside their fields, judged from
 * the draft as it is then (CLAUDE.md §31). A save marks the form clean only
 * when nothing was typed while it was in flight.
 *
 * -- Publishing ------------------------------------------------------------------
 *
 * The shared editorial status panel, unchanged (the age categories' choice):
 * the server decides what this reader may do. It acts on the saved version,
 * so it is inert while there is unsaved work (PENDING FIGMA BACK-SYNC: dash-02
 * draws no publishing panel).
 */
export const DisciplineForm = ({
  record,
  position,
  images: initialImages,
  canReadMedia,
  editorial,
  permissions,
  previewHref,
  locale,
}: {
  record: AdminDiscipline | null;
  position: { at: number; of: number } | null;
  images: readonly MediaAssetOption[];
  canReadMedia: boolean;
  editorial: EditorialState | null;
  permissions: DisciplinePermissions;
  previewHref: string | null;
  locale: "ar" | "en";
}) => {
  const t = useTranslations("Disciplines");
  const router = useRouter();
  const toast = useToast();
  const { busy, failure, setFailure, send, json } = useDisciplineWrite();

  const creating = record === null;
  const [saved, setSaved] = useState<AdminDiscipline | null>(record);
  const [draft, setDraft] = useState<DisciplineDraft>(() => draftFromDiscipline(record));
  const [images, setImages] = useState<MediaAssetOption[]>([...initialImages]);
  const [dirty, setDirty] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [slugEdited, setSlugEdited] = useState(!creating);
  const [leaving, setLeaving] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  /** Counts the edits made, so a save marks the form saved only when nothing
   *  was typed while it was in flight (CLAUDE.md §31). */
  const edits = useRef(0);

  useUnsavedGuard(dirty);

  const set = <K extends keyof DisciplineDraft>(key: K, value: DisciplineDraft[K]) => {
    edits.current += 1;
    setDirty(true);
    setFailure(null);
    setDraft((current) => {
      const next = { ...current, [key]: value };
      // The address follows the English name until the editor writes one.
      if (key === "nameEn" && !slugEdited) next.slug = suggestSlug(String(value));
      return next;
    });
  };

  const problems = disciplineProblems(draft, saved?.slug ?? null);
  const problem = (codes: DisciplineProblem | DisciplineProblem[]): string | null => {
    if (!showErrors) return null;
    const found = (Array.isArray(codes) ? codes : [codes]).find((code) => problems.includes(code));
    return found ? t(`problem.${found}`) : null;
  };
  const disabled = !permissions.canUpdate || busy !== null;
  const canSwitch = permissions.canPublish && busy === null && saved !== null;
  const name = localized({ ar: draft.nameAr, en: draft.nameEn }, locale);

  // ── Save ──────────────────────────────────────────────────────────────────

  const save = async () => {
    // Judged at the press, from the draft as it is now.
    if (disciplineProblems(draft, saved?.slug ?? null).length > 0) {
      setShowErrors(true);
      setFailure(t("fixBeforeSave"));
      return;
    }
    const sent = edits.current;
    const outcome = creating
      ? await send("save", "/api/admin/disciplines", json(toDisciplineBody(draft)))
      : await send("save", `/api/admin/disciplines/${saved?.id}`, json(toDisciplineBody(draft), "PATCH"));
    if (!outcome.ok) return;

    if (edits.current === sent) setDirty(false);
    setShowErrors(false);
    toast.show({
      tone: "success",
      title: t(creating ? "createdToast" : "savedToast"),
      description: name,
      source: "api",
      dedupeKey: `disciplines:${creating ? "created" : "saved"}`,
    });
    const stored = toAdminDiscipline(outcome.body);
    if (creating) {
      router.push(stored ? `/athletics/disciplines/${stored.id}/edit` : "/athletics/disciplines");
      return;
    }
    if (stored) setSaved(stored);
    // The publishing panel and the trail read the saved version.
    router.refresh();
  };

  // ── Operational writes ────────────────────────────────────────────────────

  const setSwitch = async (key: "isVisible" | "isAvailableInClubs", value: boolean) => {
    // Read at the press: the saved record as it stands now.
    if (!saved || !permissions.canPublish) return;
    const outcome = await send(key, `/api/admin/disciplines/${saved.id}/visibility`, json({ [key]: value }, "PATCH"));
    if (!outcome.ok) return;
    const stored = toAdminDiscipline(outcome.body);
    if (stored) setSaved((current) => (current ? { ...current, isVisible: stored.isVisible, isAvailableInClubs: stored.isAvailableInClubs } : current));
    toast.show({
      tone: "success",
      title: t(`${key}${value ? "On" : "Off"}Toast`),
      description: name,
      source: "api",
      dedupeKey: `disciplines:${key}`,
    });
  };

  const moveCompetition = async (id: string, target: number) => {
    if (!saved || !permissions.canUpdate) return;
    const list = saved.competitions;
    const next = moved(list, list.findIndex((entry) => entry.id === id), target);
    if (!next) return;
    const outcome = await send(
      "order",
      `/api/admin/disciplines/${saved.id}/competitions/order`,
      json({ ids: next.map((entry) => entry.id) }, "PUT"),
    );
    if (!outcome.ok) return;
    const stored = toAdminDiscipline(outcome.body);
    setSaved((current) => (current ? { ...current, competitions: stored?.competitions ?? next } : current));
    setAnnouncement(t("movedTo", { name: localized(next[target].name, locale), position: target + 1 }));
  };

  const archive = async () => {
    if (!saved) return;
    const outcome = await send("archive", `/api/admin/disciplines/${saved.id}`, { method: "DELETE" });
    setArchiving(false);
    if (!outcome.ok) return;
    setDirty(false);
    toast.show({ tone: "success", title: t("archivedToast"), description: name, source: "api", dedupeKey: "disciplines:archived" });
    router.push("/athletics/disciplines");
  };

  const leave = () => {
    // Read now, so work typed after this handler was wired still counts.
    if (dirty) {
      setLeaving(true);
      return;
    }
    router.push("/athletics/disciplines");
  };

  const counter = (value: string, lang: "ar" | "en") => {
    const count = value.trim().length;
    const over = count > DISCIPLINE_DESCRIPTION_MAX;
    return (
      <CharCounter
        lang={lang}
        over={over}
        text={t(over ? "counterOver" : "counter", { count, limit: DISCIPLINE_DESCRIPTION_MAX })}
      />
    );
  };

  const addImage = (image: MediaAssetOption) => setImages((current) => [image, ...current]);
  const competitions = saved?.competitions ?? [];

  return (
    <div className="flex flex-col gap-5">
      <Link href="/athletics/disciplines" className={`${BUTTON_GHOST} w-fit gap-1.5`}>
        <UiIcon name="chevron-right" className="size-[var(--icon-size-xs)] rotate-180 rtl:rotate-0" />
        {t("backToList")}
      </Link>

      <StickyFormActions
        status={
          showErrors && problems.length > 0 ? t(`problem.${problems[0]}`) : dirty ? t("unsaved") : t("formReady")
        }
        statusProps={{ "aria-live": "polite" }}
      >
        <Button variant="ghost" onClick={leave}>
          {t("cancel")}
        </Button>
        {previewHref && saved ? (
          <a href={previewHref} target="_blank" rel="noreferrer" className={BUTTON_SECONDARY}>
            {t("previewPage")}
          </a>
        ) : null}
        {permissions.canUpdate ? (
          <Button loading={busy === "save"} disabled={busy !== null && busy !== "save"} onClick={() => void save()}>
            {creating ? t("createDiscipline") : t("saveChanges")}
          </Button>
        ) : null}
      </StickyFormActions>

      {leaving ? (
        <InlineConfirm
          message={t("leaveConfirmBody")}
          confirmLabel={t("leaveConfirmLeave")}
          cancelLabel={t("leaveConfirmStay")}
          onConfirm={() => {
            setLeaving(false);
            setDirty(false);
            router.push("/athletics/disciplines");
          }}
          onCancel={() => setLeaving(false)}
        />
      ) : null}

      <WriteFailure message={failure} />

      <div className="flex flex-col gap-5 xl:grid xl:grid-cols-3 xl:items-start">
        <div className="flex flex-col gap-5 xl:col-span-2">
          <RequiredHint />

          <FormSection number={1} title={t("sectionIdentity")}>
            <BilingualField
              id="discipline-name"
              labelAr={t("nameAr")}
              labelEn={t("nameEn")}
              valueAr={draft.nameAr}
              valueEn={draft.nameEn}
              onChangeAr={(value) => set("nameAr", value)}
              onChangeEn={(value) => set("nameEn", value)}
              required
              disabled={disabled}
              error={problem("nameRequired")}
            />
            <TextField
              id="discipline-slug"
              label={t("slugLabel")}
              dir="ltr"
              value={draft.slug}
              required
              disabled={disabled}
              onChange={(event) => {
                setSlugEdited(true);
                set("slug", event.target.value.trim().toLowerCase());
              }}
              hint={t("slugHint", { slug: draft.slug || "…" })}
              error={problem("slugInvalid")}
            />
            <IconPicker
              value={draft.iconKey}
              disabled={disabled}
              error={problem("iconRequired")}
              onChange={(key) => set("iconKey", key)}
            />
            <BilingualField
              id="discipline-description"
              labelAr={t("descriptionAr")}
              labelEn={t("descriptionEn")}
              valueAr={draft.descriptionAr}
              valueEn={draft.descriptionEn}
              onChangeAr={(value) => set("descriptionAr", value)}
              onChangeEn={(value) => set("descriptionEn", value)}
              multiline
              required
              disabled={disabled}
              hint={t("descriptionHint")}
              footerAr={counter(draft.descriptionAr, "ar")}
              footerEn={counter(draft.descriptionEn, "en")}
              error={problem(["descriptionRequired", "descriptionTooLong"])}
            />
          </FormSection>

          <FormSection number={2} title={t("sectionImages")}>
            <MediaPicker
              label={t("coverLabel")}
              value={draft.coverImage}
              images={images}
              canRead={canReadMedia}
              disabled={disabled}
              locale={locale}
              minSourcePx={900}
              onChange={(id) => set("coverImage", id)}
              onUploaded={addImage}
            />
            <p className="text-caption text-[color:var(--color-text-muted)]">{t("coverHint")}</p>
            {/* Owner Decision 4: the share picture is `seo.ogImageId`. */}
            <MediaPicker
              label={t("shareLabel")}
              value={draft.seo.ogImageId}
              images={images}
              canRead={canReadMedia}
              disabled={disabled}
              locale={locale}
              minSourcePx={630}
              onChange={(id) => set("seo", { ...draft.seo, ogImageId: id })}
              onUploaded={addImage}
            />
            <p className="text-caption text-[color:var(--color-text-muted)]">{t("shareHint")}</p>
          </FormSection>

          <FormSection number={3} title={t("sectionContent")}>
            <BilingualField
              id="discipline-about"
              labelAr={t("aboutAr")}
              labelEn={t("aboutEn")}
              valueAr={draft.aboutAr}
              valueEn={draft.aboutEn}
              onChangeAr={(value) => set("aboutAr", value)}
              onChangeEn={(value) => set("aboutEn", value)}
              multiline
              disabled={disabled}
              hint={t("pairHint")}
              error={problem("aboutPair")}
            />
          </FormSection>

          <FormSection number={4} title={t("sectionCompetitions")}>
            {saved ? (
              <div className="flex flex-col gap-3">
                <p className="text-caption text-[color:var(--color-text-muted)]">{t("competitionsOrderHint")}</p>
                {competitions.length === 0 ? (
                  <p className="text-body-sm text-[color:var(--color-text-secondary)]">{t("noCompetitions")}</p>
                ) : (
                  <ol className="m-0 flex list-none flex-col gap-2 p-0">
                    {competitions.map((competition, at) => {
                      const competitionName = localized(competition.name, locale);
                      return (
                        <li
                          key={competition.id}
                          onDragOver={(event) => {
                            if (dragId) event.preventDefault();
                          }}
                          onDrop={(event) => {
                            event.preventDefault();
                            if (dragId) void moveCompetition(dragId, at);
                            setDragId(null);
                          }}
                          className={`flex flex-wrap items-center gap-3 rounded-[var(--radius-md)] border border-[color:var(--color-border-default)] px-3 py-2 ${dragId === competition.id ? "bg-[color:var(--color-surface-sunken)]" : ""}`}
                        >
                          <DragGrip
                            disabled={!permissions.canUpdate || busy !== null}
                            onStart={() => setDragId(competition.id)}
                            onEnd={() => setDragId(null)}
                          />
                          <span className="min-w-0 flex-1 text-body-sm font-bold text-[color:var(--color-text-primary)]">
                            {competitionName}
                          </span>
                          <MeasurementChip measurement={competition.measurement} />
                          <MoveButtons
                            name={competitionName}
                            at={at}
                            count={competitions.length}
                            disabled={!permissions.canUpdate || busy !== null}
                            onMove={(target) => void moveCompetition(competition.id, target)}
                          />
                          <Link
                            href={`/athletics/disciplines/${saved.id}/competitions/${competition.id}/edit`}
                            aria-label={t("editNamed", { name: competitionName })}
                            className={BUTTON_SECONDARY}
                          >
                            {t("edit")}
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                )}
                {permissions.canUpdate ? (
                  <Link
                    href={`/athletics/disciplines/${saved.id}/competitions/new`}
                    className={`${BUTTON_SECONDARY} w-fit gap-2`}
                  >
                    <UiIcon name="plus" className="size-[var(--icon-size-xs)]" />
                    {t("addCompetition")}
                  </Link>
                ) : null}
                <p className="sr-only" aria-live="polite">
                  {announcement}
                </p>
              </div>
            ) : (
              <p className="text-body-sm text-[color:var(--color-text-secondary)]">{t("competitionsAfterCreate")}</p>
            )}
          </FormSection>

          <FormSection number={5} title={t("sectionSeo")}>
            <SeoFields
              seo={draft.seo}
              onChange={(seo) => set("seo", seo)}
              disabled={disabled}
              images={images}
              canReadMedia={canReadMedia}
              locale={locale}
              onUploaded={addImage}
              shareImage={false}
            />
            {problem(["seoTitlePair", "seoDescriptionPair"]) ? (
              <p role="alert" className="text-caption font-medium text-[color:var(--color-text-primary)]">
                {problem(["seoTitlePair", "seoDescriptionPair"])}
              </p>
            ) : null}
          </FormSection>
        </div>

        <aside className="flex flex-col gap-5">
          {saved ? (
            <SettingsCard title={t("statusTitle")} as="h3">
              <div className="flex flex-col gap-3">
                {permissions.canPublish ? null : <WarningNote>{t("needsPublishNote")}</WarningNote>}
                <SwitchField
                  id="discipline-visible"
                  label={t("switchVisible")}
                  checked={saved.isVisible}
                  disabled={!canSwitch}
                  onChange={(checked) => void setSwitch("isVisible", checked)}
                  hint={t("switchImmediate")}
                />
                <SwitchField
                  id="discipline-clubs"
                  label={t("switchClubs")}
                  checked={saved.isAvailableInClubs}
                  disabled={!canSwitch}
                  onChange={(checked) => void setSwitch("isAvailableInClubs", checked)}
                  hint={t("switchClubsHint")}
                />
                <dl className="m-0 flex flex-col gap-2 text-body-sm">
                  {position ? (
                    <div className="flex justify-between gap-3">
                      <dt className="text-[color:var(--color-text-secondary)]">{t("orderLabel")}</dt>
                      <dd className="m-0 font-bold text-[color:var(--color-text-primary)]">
                        {t("orderOf", { at: position.at, of: position.of })}
                      </dd>
                    </div>
                  ) : null}
                </dl>
                {saved.updatedAt ? (
                  <p className="text-caption text-[color:var(--color-text-muted)]">
                    {t("lastEdited", { date: formatSeasonDay(saved.updatedAt, locale) })}
                  </p>
                ) : null}
              </div>
            </SettingsCard>
          ) : null}

          {saved ? (
            <SettingsCard title={t("usageTitle")} as="h3">
              <div className="flex flex-col gap-3">
                <p className="text-body-sm font-bold text-[color:var(--color-text-primary)]">
                  {t("competitionsCount", { count: competitions.length })}
                </p>
                <p className="text-caption text-[color:var(--color-text-muted)]">{t("usageNote")}</p>
                {permissions.canArchive ? (
                  archiving ? (
                    <InlineConfirm
                      message={t("archiveConfirm", { name })}
                      confirmLabel={t("archiveConfirmYes")}
                      cancelLabel={t("archiveConfirmNo")}
                      busy={busy === "archive"}
                      onConfirm={() => void archive()}
                      onCancel={() => setArchiving(false)}
                    />
                  ) : (
                    <Button variant="ghost" disabled={busy !== null} onClick={() => setArchiving(true)}>
                      {t("archive")}
                    </Button>
                  )
                ) : null}
              </div>
            </SettingsCard>
          ) : null}

          {saved && editorial ? (
            <section aria-label={t("publishingLabel")} className="flex flex-col gap-3">
              {dirty ? <WarningNote>{t("publishNeedsSave")}</WarningNote> : null}
              {/* Inert while there is unsaved work: every decision here acts
                  on the saved version. */}
              <div inert={dirty} className={dirty ? "opacity-[var(--opacity-disabled)]" : undefined}>
                <EditorialStatusPanel
                  entityType="disciplines"
                  entityId={saved.id}
                  state={editorial}
                  fieldLabels={{
                    name: t("field.name"),
                    slug: t("slugLabel"),
                    description: t("field.description"),
                    about: t("field.about"),
                    iconKey: t("iconLabel"),
                    coverImage: t("coverLabel"),
                    competitions: t("sectionCompetitions"),
                    seo: t("sectionSeo"),
                  }}
                />
              </div>
            </section>
          ) : saved ? (
            <p className="text-caption text-[color:var(--color-text-muted)]">{t("publishStateUnavailable")}</p>
          ) : null}
        </aside>
      </div>
    </div>
  );
};

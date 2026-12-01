"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { PageActivationBar } from "@/components/admin/activation/page-activation-bar";
import { BilingualField } from "@/components/admin/bilingual-field";
import { EditorialRevisionsPanel } from "@/components/admin/editorial/revisions-panel";
import { EditorialStatusPanel } from "@/components/admin/editorial/status-panel";
import { SeoFields } from "@/components/admin/editorial-editor/seo-fields";
import { MediaPicker } from "@/components/admin/pages/media-picker";
import { TextField } from "@/components/auth/text-field";
import { Button } from "@/components/ui/button";
import { FormSection } from "@/components/ui/form-section";
import { InlineConfirm } from "@/components/ui/inline-confirm";
import { BUTTON_SECONDARY } from "@/components/ui/interactive";
import { SettingsCard } from "@/components/ui/settings-card";
import { StickyFormActions } from "@/components/ui/sticky-form-actions";
import { useToast } from "@/components/ui/toast";
import { WriteFailure } from "@/components/ui/write-failure";
import { UiIcon } from "@/lib/icons/ui-icons";
import { formatSeasonDay } from "@/lib/admin/seasons/season-dates";
import { useUnsavedGuard } from "@/lib/admin/use-unsaved-guard";
import {
  athleticsPageProblems,
  draftFromPage,
  newFaqKey,
  toAthleticsPage,
  toAthleticsPageBody,
} from "@/lib/admin/athletics/athletics-page-draft";
import { useDisciplineWrite } from "@/lib/admin/athletics/use-discipline-write";
import type {
  AthleticsPageAdmin,
  AthleticsPageDraft,
  AthleticsPageProblem,
  FaqDraft,
  PairDraft,
} from "@/lib/admin/athletics/athletics-page-draft";
import type { AthleticsPagePermissions } from "@/lib/admin/athletics/athletics-page-screen";
import type { EditorialState } from "@/lib/admin/editorial-state";
import type { MediaAssetOption } from "@/components/admin/pages/media-picker";
import { MoveButtons, WarningNote, moved } from "./discipline-parts";
import { PageSectionOrder } from "./page-section-order";

const ENTITY = "athleticsPage";

/** One bilingual pair, labelled from the page messages. A component, not a
 *  render helper, so its change handler is never read during render. */
const PairField = ({
  id,
  label,
  value,
  onChange,
  multiline,
  hint,
  error,
  disabled,
}: {
  id: string;
  label: "title" | "description" | "body";
  value: PairDraft;
  onChange: (next: PairDraft) => void;
  multiline?: boolean;
  hint?: string;
  error?: string | null;
  disabled: boolean;
}) => {
  const t = useTranslations("AthleticsPage");
  return (
    <BilingualField
      id={id}
      labelAr={t(`${label}Ar`)}
      labelEn={t(`${label}En`)}
      valueAr={value.ar}
      valueEn={value.en}
      onChangeAr={(ar) => onChange({ ...value, ar })}
      onChangeEn={(en) => onChange({ ...value, en })}
      multiline={multiline}
      disabled={disabled}
      hint={hint}
      error={error}
    />
  );
};

/**
 * The «تعرّف على ألعاب القوى» page (dash-06).
 *
 * -- Three kinds of write, kept apart ------------------------------------------
 *
 * - **Save** writes the draft (`PATCH /athletics-page/draft`): the hero, the
 *   "what is" section with its founding year (owner Decision 5), the three
 *   steps, the questions, the section order and the hidden sections, and the
 *   SEO fields with the share image (`seo.ogImageId`, Decision 4). The first
 *   save creates the page, switched off. A refusal leaves every field as typed.
 * - **Activation** is the shared page-activation bar: immediate, confirmed,
 *   `athleticsPage:Publish`; without that grant it states the page's
 *   condition and the reason instead of offering the control.
 * - **Publishing and restoring** are the shared editorial panels, through the
 *   generic editorial routes. Both act on the saved version, so the status
 *   panel is inert while there is unsaved work, and the versions panel asks
 *   to save or discard first — at the confirming press (CLAUDE.md §31).
 *
 * -- Leaving with unsaved work ----------------------------------------------------
 *
 * The browser's own guard covers a closed tab or a reload (`useUnsavedGuard`,
 * the shared hook every editor uses). The quick links are in-app navigation,
 * which that guard cannot see, so each asks first — judged when it is
 * pressed, from the state as it is then.
 *
 * -- After a save or a restore -------------------------------------------------
 *
 * The page re-reads the record. A draft with no unsaved work takes the
 * record as it now stands — which is how a new question gets the id the API
 * gave it, and how a restored version reaches the form. Work typed while a
 * save was in flight is kept.
 */
export const AthleticsPageEditor = ({
  record,
  images: initialImages,
  canReadMedia,
  editorial,
  permissions,
  previewHref,
  locale,
}: {
  record: AthleticsPageAdmin | null;
  images: readonly MediaAssetOption[];
  canReadMedia: boolean;
  editorial: EditorialState | null;
  permissions: AthleticsPagePermissions;
  previewHref: string | null;
  locale: "ar" | "en";
}) => {
  const t = useTranslations("AthleticsPage");
  const router = useRouter();
  const toast = useToast();
  const { busy, failure, setFailure, send, json } = useDisciplineWrite();

  const [stored, setStored] = useState<AthleticsPageAdmin | null>(record);
  const [draft, setDraft] = useState<AthleticsPageDraft>(() => draftFromPage(record));
  const [images, setImages] = useState<MediaAssetOption[]>([...initialImages]);
  const [dirty, setDirty] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [leavingTo, setLeavingTo] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  /** Counts the edits made, so a save marks the form saved only when nothing
   *  was typed while it was in flight (CLAUDE.md §31). */
  const edits = useRef(0);

  useUnsavedGuard(dirty);

  // A re-read record (save, restore, activation) replaces the form only when nothing is unsaved.
  const version = record ? `${record.updatedAt}|${record.isActive}` : null;
  const [seenVersion, setSeenVersion] = useState(version);
  if (version !== seenVersion) {
    setSeenVersion(version);
    if (record) {
      setStored(record);
      if (!dirty) setDraft(draftFromPage(record));
    }
  }

  const change = (next: (current: AthleticsPageDraft) => AthleticsPageDraft) => {
    edits.current += 1;
    setDirty(true);
    setFailure(null);
    setDraft(next);
  };

  const set = <K extends keyof AthleticsPageDraft>(key: K, value: AthleticsPageDraft[K]) =>
    change((current) => ({ ...current, [key]: value }));

  const problems = athleticsPageProblems(draft, stored);
  const problem = (codes: AthleticsPageProblem | AthleticsPageProblem[]): string | null => {
    if (!showErrors) return null;
    const found = (Array.isArray(codes) ? codes : [codes]).find((code) => problems.codes.includes(code));
    return found ? t(`problem.${found}`) : null;
  };
  const disabled = !permissions.canUpdate || busy !== null;

  // ── Save ──────────────────────────────────────────────────────────────────

  const save = async (): Promise<boolean> => {
    // Judged at the press, from the draft as it is now.
    if (athleticsPageProblems(draft, stored).codes.length > 0) {
      setShowErrors(true);
      setFailure(t("fixBeforeSave"));
      return false;
    }
    const sent = edits.current;
    const outcome = await send("save", "/api/admin/athletics-page/draft", json(toAthleticsPageBody(draft), "PATCH"));
    if (!outcome.ok) return false;

    const saved = toAthleticsPage(outcome.body);
    if (saved) setStored(saved);
    if (edits.current === sent) {
      setDirty(false);
      if (saved) setDraft(draftFromPage(saved));
    }
    setShowErrors(false);
    toast.show({
      tone: "success",
      title: t(stored ? "savedToast" : "createdToast"),
      source: "api",
      dedupeKey: "athleticsPage:saved",
    });
    // The activation bar and the publishing panel read the saved row.
    router.refresh();
    return true;
  };

  const discard = () => {
    setDirty(false);
    setShowErrors(false);
    setFailure(null);
    setDraft(draftFromPage(stored));
  };

  const go = (href: string) => {
    // Read at the press: work typed after the page opened counts.
    if (dirty) {
      setLeavingTo(href);
      return;
    }
    router.push(href);
  };

  // ── Pieces ────────────────────────────────────────────────────────────────

  const setStep = (index: number, key: "title" | "body", value: PairDraft) =>
    set(
      "steps",
      draft.steps.map((step, at) => (at === index ? { ...step, [key]: value } : step)),
    );

  const setFaq = (items: FaqDraft[]) => set("faq", items);
  const patchFaq = (key: string, patch: Partial<FaqDraft>) =>
    setFaq(draft.faq.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  const moveFaq = (key: string, target: number) => {
    const next = moved(draft.faq, draft.faq.findIndex((item) => item.key === key), target);
    if (!next) return;
    setFaq(next);
    setAnnouncement(t("questionMovedTo", { position: target + 1 }));
  };

  const addImage = (image: MediaAssetOption) => setImages((current) => [image, ...current]);
  const fieldLabels = {
    hero: t("sectionHero"),
    whatIs: t("sectionWhatIs"),
    startSteps: t("sectionStart"),
    faq: t("sectionFaq"),
    sectionOrder: t("sectionSections"),
    hiddenSections: t("sectionSections"),
    seo: t("sectionSeo"),
  };

  return (
    <div className="flex flex-col gap-5">
      <StickyFormActions
        status={
          showErrors && problems.codes.length > 0
            ? t(`problem.${problems.codes[0]}`)
            : dirty
              ? t("unsaved")
              : stored
                ? t("formReady")
                : t("notSavedYet")
        }
        statusProps={{ "aria-live": "polite" }}
      >
        {previewHref ? (
          <a href={previewHref} target="_blank" rel="noreferrer" className={BUTTON_SECONDARY}>
            {t("previewPage")}
          </a>
        ) : null}
        {permissions.canUpdate ? (
          <Button loading={busy === "save"} onClick={() => void save()}>
            {t("saveChanges")}
          </Button>
        ) : null}
      </StickyFormActions>

      <PageActivationBar
        entity={ENTITY}
        pageName={t("pageName")}
        recordId={stored?.id ?? null}
        isActive={stored?.isActive === true}
        canPublish={permissions.canPublish}
        saved={stored !== null}
      />

      {leavingTo ? (
        <InlineConfirm
          message={t("leaveConfirmBody")}
          confirmLabel={t("leaveConfirmLeave")}
          cancelLabel={t("leaveConfirmStay")}
          onConfirm={() => {
            const href = leavingTo;
            setLeavingTo(null);
            setDirty(false);
            router.push(href);
          }}
          onCancel={() => setLeavingTo(null)}
        />
      ) : null}

      <WriteFailure message={failure} />

      <div className="flex flex-col gap-5 xl:grid xl:grid-cols-3 xl:items-start">
        <div className="flex flex-col gap-5 xl:col-span-2">
          <FormSection number={1} title={t("sectionHero")}>
            <PairField id="athletics-hero-title" label="title" value={draft.heroTitle} disabled={disabled} onChange={(value) => set("heroTitle", value)} />
            <PairField
              id="athletics-hero-description"
              label="description"
              value={draft.heroDescription}
              multiline
              disabled={disabled}
              error={problem("heroIncomplete")}
              onChange={(value) => set("heroDescription", value)}
            />
            <MediaPicker
              label={t("heroImage")}
              value={draft.heroImageId}
              images={images}
              canRead={canReadMedia}
              disabled={disabled}
              locale={locale}
              minSourcePx={900}
              onChange={(id) => set("heroImageId", id)}
              onUploaded={addImage}
            />
            <p className="text-caption text-[color:var(--color-text-muted)]">{t("imageHint")}</p>
          </FormSection>

          <FormSection number={2} title={t("sectionWhatIs")}>
            <PairField id="athletics-what-is-title" label="title" value={draft.whatIsTitle} disabled={disabled} onChange={(value) => set("whatIsTitle", value)} />
            <PairField
              id="athletics-what-is-body"
              label="body"
              value={draft.whatIsBody}
              multiline
              disabled={disabled}
              error={problem("whatIsIncomplete")}
              onChange={(value) => set("whatIsBody", value)}
            />
            {/* Owner Decision 5: the founding year lives with the text it dates. */}
            <TextField
              id="athletics-founding-year"
              label={t("foundingYear")}
              dir="ltr"
              inputMode="numeric"
              maxLength={4}
              value={draft.foundingYear}
              disabled={disabled}
              hint={t("foundingYearHint")}
              error={problem("foundingYearInvalid")}
              onChange={(event) => set("foundingYear", event.target.value)}
            />
            <MediaPicker
              label={t("whatIsImage")}
              value={draft.whatIsImageId}
              images={images}
              canRead={canReadMedia}
              disabled={disabled}
              locale={locale}
              minSourcePx={900}
              onChange={(id) => set("whatIsImageId", id)}
              onUploaded={addImage}
            />
            <p className="text-caption text-[color:var(--color-text-muted)]">{t("imageHint")}</p>
          </FormSection>

          <FormSection number={3} title={t("sectionSections")}>
            <PageSectionOrder
              order={draft.sectionOrder}
              hidden={draft.hiddenSections}
              disabled={disabled}
              onChange={(next) =>
                change((current) => ({
                  ...current,
                  sectionOrder: next.order ?? current.sectionOrder,
                  hiddenSections: next.hidden ?? current.hiddenSections,
                }))
              }
            />
          </FormSection>

          <FormSection number={4} title={t("sectionStart")}>
            <p className="text-caption text-[color:var(--color-text-muted)]">{t("stepsHint")}</p>
            {draft.steps.map((step, index) => (
              <fieldset
                key={`step-${index}`}
                className="flex flex-col gap-4 rounded-[var(--radius-md)] border border-[color:var(--color-border-default)] p-4"
              >
                <legend className="px-1 text-label font-bold text-[color:var(--color-text-primary)]">
                  {t("stepTitle", { position: index + 1 })}
                </legend>
                <PairField
                  id={`athletics-step-${index}-title`}
                  label="title"
                  value={step.title}
                  disabled={disabled}
                  // The site draws the calculator link under the first step only.
                  hint={index === 0 ? t("stepOneHint") : undefined}
                  onChange={(value) => setStep(index, "title", value)}
                />
                <PairField
                  id={`athletics-step-${index}-body`}
                  label="description"
                  value={step.body}
                  multiline
                  disabled={disabled}
                  onChange={(value) => setStep(index, "body", value)}
                />
              </fieldset>
            ))}
            {problem("stepsIncomplete") ? (
              <p role="alert" className="text-caption font-medium text-[color:var(--color-text-primary)]">
                {problem("stepsIncomplete")}
              </p>
            ) : null}
          </FormSection>

          <FormSection number={5} title={t("sectionFaq")}>
            {draft.faq.length === 0 ? (
              <p className="text-body-sm text-[color:var(--color-text-secondary)]">{t("faqEmpty")}</p>
            ) : null}
            <ol className="m-0 flex list-none flex-col gap-3 p-0">
              {draft.faq.map((item, at) => {
                const name = t("questionTitle", { position: at + 1 });
                const incomplete = showErrors && problems.faq.has(item.key);
                return (
                  <li
                    key={item.key}
                    aria-label={name}
                    className="flex flex-col gap-4 rounded-[var(--radius-md)] border border-[color:var(--color-border-default)] p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-label font-bold text-[color:var(--color-text-primary)]">{name}</span>
                      <span className="flex items-center gap-0.5">
                        <MoveButtons
                          name={name}
                          at={at}
                          count={draft.faq.length}
                          disabled={disabled}
                          onMove={(target) => moveFaq(item.key, target)}
                        />
                        <Button
                          variant="icon"
                          aria-label={t("removeQuestion", { position: at + 1 })}
                          title={t("removeQuestion", { position: at + 1 })}
                          disabled={disabled}
                          onClick={() => setFaq(draft.faq.filter((entry) => entry.key !== item.key))}
                        >
                          <UiIcon name="x" className="size-[var(--icon-size-sm)]" />
                        </Button>
                      </span>
                    </div>
                    <BilingualField
                      id={`athletics-${item.key}-question`}
                      labelAr={t("questionAr")}
                      labelEn={t("questionEn")}
                      valueAr={item.question.ar}
                      valueEn={item.question.en}
                      onChangeAr={(ar) => patchFaq(item.key, { question: { ...item.question, ar } })}
                      onChangeEn={(en) => patchFaq(item.key, { question: { ...item.question, en } })}
                      disabled={disabled}
                    />
                    <BilingualField
                      id={`athletics-${item.key}-answer`}
                      labelAr={t("answerAr")}
                      labelEn={t("answerEn")}
                      valueAr={item.answer.ar}
                      valueEn={item.answer.en}
                      onChangeAr={(ar) => patchFaq(item.key, { answer: { ...item.answer, ar } })}
                      onChangeEn={(en) => patchFaq(item.key, { answer: { ...item.answer, en } })}
                      multiline
                      disabled={disabled}
                      error={incomplete ? t("problem.faqIncomplete") : null}
                    />
                  </li>
                );
              })}
            </ol>
            <div>
              <Button
                variant="secondary"
                disabled={disabled}
                onClick={() =>
                  setFaq([
                    ...draft.faq,
                    { key: newFaqKey(), id: null, question: { ar: "", en: "" }, answer: { ar: "", en: "" } },
                  ])
                }
              >
                <span className="inline-flex items-center gap-1.5">
                  <UiIcon name="plus" className="size-[var(--icon-size-xs)]" />
                  {t("addQuestion")}
                </span>
              </Button>
            </div>
            <p className="sr-only" aria-live="polite">
              {announcement}
            </p>
          </FormSection>

          <FormSection number={6} title={t("sectionSeo")}>
            {/* Owner Decision 4: the share image is `seo.ogImageId`, drawn by
                the shared SEO fields' own picker. */}
            <SeoFields
              seo={draft.seo}
              onChange={(seo) => set("seo", seo)}
              disabled={disabled}
              images={images}
              canReadMedia={canReadMedia}
              locale={locale}
              onUploaded={addImage}
            />
            {problem(["seoTitlePair", "seoDescriptionPair"]) ? (
              <p role="alert" className="text-caption font-medium text-[color:var(--color-text-primary)]">
                {problem(["seoTitlePair", "seoDescriptionPair"])}
              </p>
            ) : null}
          </FormSection>
        </div>

        <aside className="flex flex-col gap-5">
          {permissions.canReadDisciplines || permissions.canReadAgeCategories ? (
            <SettingsCard title={t("quickLinks")} as="h3">
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {permissions.canReadDisciplines ? (
                  <li>
                    <Link
                      href="/athletics/disciplines"
                      onClick={(event) => {
                        event.preventDefault();
                        go("/athletics/disciplines");
                      }}
                      className="inline-flex min-h-11 items-center text-label text-[color:var(--color-text-link)] underline-offset-4 hover:underline"
                    >
                      {t("linkDisciplines")}
                    </Link>
                  </li>
                ) : null}
                {permissions.canReadAgeCategories ? (
                  <li>
                    <Link
                      href="/athletics/age-categories"
                      onClick={(event) => {
                        event.preventDefault();
                        go("/athletics/age-categories");
                      }}
                      className="inline-flex min-h-11 items-center text-label text-[color:var(--color-text-link)] underline-offset-4 hover:underline"
                    >
                      {t("linkAgeCategories")}
                    </Link>
                  </li>
                ) : null}
              </ul>
            </SettingsCard>
          ) : null}

          <SettingsCard title={t("pathTitle")} as="h3">
            <div className="flex flex-col gap-2">
              <span
                dir="ltr"
                className="inline-flex w-fit min-h-6 items-center rounded-[var(--radius-full)] bg-[color:var(--color-surface-sunken)] px-2.5 text-caption font-medium text-[color:var(--color-text-primary)]"
              >
                /athletics
              </span>
              {stored?.updatedAt ? (
                <p className="text-caption text-[color:var(--color-text-muted)]">
                  {t("lastEdited", { date: formatSeasonDay(stored.updatedAt, locale) })}
                </p>
              ) : null}
            </div>
          </SettingsCard>

          {stored && editorial ? (
            <section aria-label={t("publishingLabel")} className="flex flex-col gap-3">
              {dirty ? <WarningNote>{t("publishNeedsSave")}</WarningNote> : null}
              {/* Inert while there is unsaved work: every decision here acts
                  on the saved version. */}
              <div inert={dirty} className={dirty ? "opacity-[var(--opacity-disabled)]" : undefined}>
                <EditorialStatusPanel entityType={ENTITY} entityId={stored.id} state={editorial} fieldLabels={fieldLabels} />
              </div>
            </section>
          ) : stored ? (
            <p className="text-caption text-[color:var(--color-text-muted)]">{t("publishStateUnavailable")}</p>
          ) : null}

          {stored ? (
            <EditorialRevisionsPanel
              entityType={ENTITY}
              entityId={stored.id}
              canRestore={permissions.canUpdate && (editorial?.canEdit ?? true)}
              hasUnsavedChanges={dirty}
              onSaveFirst={save}
              onDiscard={discard}
              fieldLabels={fieldLabels}
            />
          ) : null}
        </aside>
      </div>
    </div>
  );
};

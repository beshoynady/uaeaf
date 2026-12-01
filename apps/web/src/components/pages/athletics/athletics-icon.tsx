/**
 * One of the athletics line icons (`@uaeaf/content/athletics`), drawn the way
 * that module asks: a 24×24 box, no fill, `currentColor` stroke, round caps
 * and joins. Decorative: the label beside it carries the meaning.
 *
 * `path` is `null` for an `iconKey` the list does not know, and then nothing
 * is drawn rather than a wrong icon. Shared by the discipline page and the
 * `/athletics` explorer.
 */
export const AthleticsIcon = ({ path, className }: { path: string | null; className?: string }) =>
  path === null ? null : (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={["shrink-0", className].filter(Boolean).join(" ")}
    >
      <path d={path} />
    </svg>
  );

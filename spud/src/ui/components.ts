// Shared UI components (design/handover HANDOFF §2). Plain DOM, styled by ui.css on the tokens.
import type { BannerModel } from "./logic";
import { ANNOTATION_COLORS } from "../companion/colors";

type Child = Node | string | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, any> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false || v === null) continue;
    if (k.startsWith("on")) (el as any)[k.toLowerCase()] = v;
    else if (k === "class") el.className = v;
    else if (k === "value") (el as any).value = v;
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const k of kids) if (k) el.append(k);
  return el;
}

// ---------- icons (inline SVG from the screens, colour via currentColor) ----------
const PATHS = {
  doc: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8",
  download: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
  cloud: "M17.5 19a4.5 4.5 0 1 0-1.2-8.8A6 6 0 1 0 5 14.5 4 4 0 0 0 6.5 19z",
  arrow: "M5 12h14M12 5l7 7-7 7",
  external: "M7 17 17 7M7 7h10v10",
  info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01",
  success: "M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4 12 14l-3-3",
  warning: "M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01",
  error: "M7.9 2h8.2L22 7.9v8.2L16.1 22H7.9L2 16.1V7.9zM15 9l-6 6M9 9l6 6",
  refresh: "M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0 1 14.8-3.4L23 10M1 14l4.7 4.4A9 9 0 0 0 20.5 15",
  branch: "M6 3v12M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9a9 9 0 0 1-9 9",
  chevron: "m9 18 6-6-6-6",
  plus: "M12 5v14M5 12h14",
  book: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5A2.5 2.5 0 0 0 6.5 22H20V2H6.5A2.5 2.5 0 0 0 4 4.5z",
  lock: "M19 11H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2zM7 11V7a5 5 0 0 1 10 0v4",
  key: "M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4",
  folder: "M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z",
  close: "M18 6 6 18M6 6l12 12",
  chevronDown: "m6 9 6 6 6-6",
  check: "M20 6 9 17l-5-5",
  chevronUp: "m6 15 6-6 6 6",
  trash: "M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2",
  filePlus: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M12 12v6M9 15h6",
  tag: "M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01",
  reload: "M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5",
  tick: "M5 12.5l4.5 4.5L19 7.5",
  link: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7",
  github:
    "M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21",
} as const;
/** Filled status shapes (status colours spec): shape in currentColor, glyph in --on-accent. */
const STATUS_SVG = {
  success: '<circle cx="12" cy="12" r="11" class="shape"/><path d="M7 12.5l3.2 3.2L17 9" class="glyph" stroke-linejoin="round"/>',
  info: '<circle cx="12" cy="12" r="11" class="shape"/><path d="M12 11v5.5M12 7.5h.01" class="glyph"/>',
  warning: '<path d="M12 2.5 22.2 20.5H1.8z" class="shape" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 9.5v5M12 17.5h.01" class="glyph"/>',
  error: '<polygon points="8,1.5 16,1.5 22.5,8 22.5,16 16,22.5 8,22.5 1.5,16 1.5,8" class="shape" stroke-width="1" stroke-linejoin="round"/><path d="M9 9l6 6M15 9l-6 6" class="glyph"/>',
} as const;
export type StatusKind = keyof typeof STATUS_SVG;
export type IconName = keyof typeof PATHS | "done" | "missing";

const NS = "http://www.w3.org/2000/svg";
export function icon(name: IconName, size = 16, stroke = 1.8, extraClass = ""): SVGSVGElement {
  const svg = document.createElementNS(NS, "svg");
  for (const [k, v] of Object.entries({ width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": "true", class: `icon ${extraClass}`.trim() }))
    svg.setAttribute(k, String(v));
  if (name === "done" || name === "missing") {
    svg.innerHTML =
      name === "done"
        ? '<circle cx="12" cy="12" r="11" class="disc"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" class="tick" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'
        : '<circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 3"/>';
    return svg;
  }
  for (const [k, v] of Object.entries({ fill: "none", stroke: "currentColor", "stroke-width": stroke, "stroke-linecap": "round", "stroke-linejoin": "round" }))
    svg.setAttribute(k, String(v));
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", PATHS[name]);
  svg.append(p);
  return svg;
}

// ---------- buttons ----------
/** `md`: 36px instead of the 44px footer size. `title`: tooltip, e.g. why it is disabled. */
type BtnOpts = { onClick?: () => void; disabled?: boolean; busy?: boolean; id?: string; iconBefore?: IconName; iconAfter?: IconName; md?: boolean; title?: string };
function button(cls: string, label: string, o: BtnOpts = {}): HTMLButtonElement {
  const b = h(
    "button",
    {
      type: "button",
      class: `btn ${cls}${o.md ? " btn-md" : ""}`,
      id: o.id,
      title: o.title,
      // Disabled = aria-disabled + out of the tab order (HANDOFF §2), not the native attribute.
      "aria-disabled": o.disabled ? "true" : undefined,
      tabindex: o.disabled ? "-1" : undefined,
      "aria-busy": o.busy ? "true" : undefined,
    },
    o.iconBefore ? icon(o.iconBefore, 16, 1.8, o.busy && o.iconBefore === "refresh" ? "spin" : "") : null,
    label,
    o.iconAfter ? icon(o.iconAfter, 16, 2, o.busy && o.iconAfter === "refresh" ? "spin" : "") : null,
  );
  b.onclick = () => {
    if (b.getAttribute("aria-disabled") === "true" || b.getAttribute("aria-busy") === "true") return;
    o.onClick?.();
  };
  return b;
}
export const primaryBtn = (label: string, o?: BtnOpts) => button("btn-primary", label, o);
export const secondaryBtn = (label: string, o?: BtnOpts) => button("btn-secondary", label, o);
export const inlineBtn = (label: string, o?: BtnOpts) => button("btn-inline", label, o);

/** Toggle the disabled look and behaviour of a primary button in place (keeps focus elsewhere intact). */
export function setDisabled(b: HTMLElement, disabled: boolean): void {
  if (disabled) {
    b.setAttribute("aria-disabled", "true");
    b.setAttribute("tabindex", "-1");
  } else {
    b.removeAttribute("aria-disabled");
    b.removeAttribute("tabindex");
  }
}

// ---------- links ----------
/** External link: opens the browser, gets the ↗ arrow. */
export const extLink = (label: string, href: string, small = false) =>
  h("a", { class: "link" + (small ? " sm" : ""), href, target: "_blank", rel: "noreferrer" }, h("span", {}, label), icon("external", 13, 1.8));
/** In-plugin link: no arrow. */
export const inLink = (label: string, onClick: () => void, small = false) =>
  h("button", { type: "button", class: "link" + (small ? " sm" : ""), onclick: onClick }, label);

// ---------- text field ----------
export type FieldOpts = {
  id: string;
  label: string;
  value?: string;
  placeholder?: string;
  type?: "text" | "password";
  required?: boolean;
  optional?: boolean;
  help?: Child;
  error?: string;
  /** shown after the label, e.g. the autosave "Saved" tick (decorative; announce separately) */
  after?: Child;
  onInput?: (v: string) => void;
  /** autosave: called on blur and on Enter */
  onCommit?: (v: string) => void;
};
export function field(o: FieldOpts): HTMLDivElement {
  const helpId = o.help ? o.id + "-help" : undefined;
  const errId = o.error ? o.id + "-err" : undefined;
  const input = h("input", {
    id: o.id,
    type: o.type ?? "text",
    value: o.value ?? "",
    placeholder: o.placeholder,
    required: o.required,
    "aria-required": o.required ? "true" : undefined,
    "aria-invalid": o.error ? "true" : undefined,
    "aria-describedby": [errId, helpId].filter(Boolean).join(" ") || undefined,
    autocomplete: "off",
    spellcheck: "false",
  });
  input.oninput = () => o.onInput?.(input.value);
  if (o.onCommit) {
    input.onblur = () => o.onCommit!(input.value);
    input.onkeydown = (e: KeyboardEvent) => e.key === "Enter" && (e.preventDefault(), o.onCommit!(input.value));
  }
  return h(
    "div",
    { class: "field" },
    h(
      "label",
      { for: o.id },
      o.label,
      o.required ? h("span", { class: "req", "aria-hidden": "true" }, "*") : null,
      o.optional && !o.required ? h("span", { class: "opt" }, "(optional)") : null,
      o.after ?? null,
    ),
    input,
    o.error ? h("div", { class: "field-error", id: errId, role: "alert" }, icon("error", 14, 2), o.error) : null,
    o.help ? h("div", { class: "help", id: helpId }, o.help) : null,
  );
}

// ---------- banner ----------
const BANNER_ICON = { success: "success", info: "info", warning: "warning", error: "error" } as const;
/** `role: null`: no live role (banners the user opens themselves inside a details group). */
export function banner(m: BannerModel, onAction: (action: string) => void, opts: { id?: string; titleId?: string; role?: null } = {}): HTMLDivElement {
  const role = opts.role === null ? undefined : m.kind === "success" || m.kind === "info" ? "status" : "alert";
  return h(
    "div",
    { class: `banner ${m.kind}`, role, id: opts.id },
    h(
      "div",
      { class: "banner-strip" },
      icon(BANNER_ICON[m.kind], 16, 2),
      h("span", { class: "banner-title", id: opts.titleId }, m.title),
      m.dismiss
        ? h("button", { type: "button", class: "banner-close", "aria-label": `Dismiss: ${m.title}`, onclick: () => onAction(m.dismiss!) }, icon("close", 14, 2.2))
        : null,
    ),
    h(
      "div",
      { class: "banner-body" },
      h("div", {}, m.body),
      m.link ? (m.link.href ? extLink(m.link.label, m.link.href) : inLink(m.link.label, () => onAction(m.link!.action!))) : null,
    ),
  );
}

// ---------- notice dialog (banner as modal) ----------
export type DialogButton = { label: string; primary?: boolean; onClick: () => void };
/** Focus goes to the primary button, Tab is trapped, Esc = the first (dismiss) button. Returns a close function. */
export function dialog(m: { kind: BannerModel["kind"]; title: string; body: Child }, buttons: DialogButton[], restoreFocus?: () => void): () => void {
  const titleId = "dlg-title";
  const btns = buttons.map((b) => (b.primary ? primaryBtn : secondaryBtn)(b.label, { onClick: () => (close(), b.onClick()) }));
  const box = h(
    "div",
    { class: `banner ${m.kind}` },
    h("div", { class: "banner-strip" }, icon(BANNER_ICON[m.kind], 16, 2), h("span", { class: "banner-title", id: titleId }, m.title)),
    h("div", { class: "banner-body" }, h("div", {}, m.body), h("div", { class: "btn-row" }, ...btns)),
  );
  const scrim = h("div", { class: "scrim", role: "dialog", "aria-modal": "true", "aria-labelledby": titleId }, box);
  const prev = document.activeElement as HTMLElement | null;
  scrim.onkeydown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      btns[0].click();
    } else if (e.key === "Tab") {
      const f = [...scrim.querySelectorAll<HTMLElement>("button:not([tabindex='-1']), a[href], input")];
      const i = f.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : i === f.length - 1 ? 0 : i + 1;
      e.preventDefault();
      f[next].focus();
    }
  };
  document.body.append(scrim);
  (btns.find((_, i) => buttons[i].primary) ?? btns[0]).focus();
  let open = true;
  function close() {
    if (!open) return;
    open = false;
    scrim.remove();
    if (restoreFocus) restoreFocus();
    else if (prev && document.contains(prev)) prev.focus();
    else document.querySelector<HTMLElement>(".tab[aria-current], h1")?.focus(); // trigger was re-rendered away
  }
  return close;
}

// ---------- headers ----------
export function progressHeader(n: number): HTMLDivElement {
  return h(
    "div",
    { class: "progress-hdr" },
    h("div", { class: "progress-row" }, h("span", { class: "label" }, "Setup progress"), h("span", { class: "label" }, `${n} / 4`)),
    h(
      "div",
      { class: "bar", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "4", "aria-valuenow": String(n), "aria-label": "Setup progress" },
      h("div", { class: "bar-fill", style: `width:${n * 25}%` }),
    ),
  );
}

export type Tab = "docs" | "companion" | "settings";
export function tabs(active: Tab, go: (t: Tab) => void): HTMLDivElement {
  const tab = (t: Tab, label: string) =>
    h("button", { type: "button", class: "tab", id: "tab-" + t, "aria-current": active === t ? "page" : undefined, onclick: () => go(t) }, label);
  return h("div", { class: "tabs-hdr" }, h("nav", { class: "tabs", "aria-label": "Sections" }, tab("docs", "Docs"), tab("companion", "Companion"), tab("settings", "Settings")));
}

/** `##` (screen) or `###` (setup step) heading. tabindex -1 so focus can move here after a screen change. */
export function heading(level: 1 | 2, text: string, optional = false): HTMLHeadingElement {
  return h(
    "h1",
    { class: level === 1 ? "h1" : "h2", tabindex: "-1" },
    h("span", { class: "marker", "aria-hidden": "true" }, level === 1 ? "## " : "### "),
    text,
    optional ? h("span", { class: "h-opt" }, "(optional)") : null,
  );
}

// ---------- round 2: section heading, status label, frame link, show more ----------
/** `### Title` as h2. */
export const sectionHeading = (text: string, id?: string) =>
  h("div", { class: "section-head" }, h("h2", { class: "h2", id }, h("span", { class: "marker", "aria-hidden": "true" }, "### "), text));

export function statusIcon(kind: StatusKind, size = 16): SVGSVGElement {
  const svg = document.createElementNS(NS, "svg");
  for (const [k, v] of Object.entries({ width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": "true", class: "icon status-icon" })) svg.setAttribute(k, String(v));
  svg.innerHTML = STATUS_SVG[kind];
  return svg;
}
/** Icon shape + word + colour, never colour alone. */
export const statusLabel = (kind: StatusKind, text: string) => h("span", { class: "status-label " + kind }, statusIcon(kind), h("span", {}, text));

/** Jumps to the frame on the canvas (leaves the plugin UI, so it gets the ↗ arrow). Truncates on one line. */
export function frameLink(text: string, name: string, onClick: (() => void) | null): HTMLElement {
  if (!onClick) return h("span", { class: "frame-link gone", title: text }, h("span", { class: "frame-t" }, text));
  return h(
    "button",
    { type: "button", class: "frame-link", title: text, "aria-label": `Go to frame ${name} on the canvas`, onclick: onClick },
    h("span", { class: "frame-t" }, text),
    icon("external", 13, 1.8),
  );
}

export const showMore = (open: boolean, controls: string, onClick: () => void) =>
  h(
    "button",
    { type: "button", class: "show-more", "aria-expanded": String(open), "aria-controls": controls, onclick: onClick },
    open ? "Show less" : "Show more",
    icon(open ? "chevronUp" : "chevronDown", 14, 2),
  );

// ---------- status word ----------
export function statusWord(kind: "done" | "missing" | "warn" | "muted", text: string, iconName?: IconName): HTMLSpanElement {
  const ic = iconName ?? (kind === "done" ? "done" : "missing");
  return h("span", { class: "status " + kind }, icon(ic, 16, 2), h("span", { class: "label" + (kind === "done" ? " done" : kind === "warn" ? " warn" : "") }, text));
}

// ---------- key/value + tag ----------
export const kv = (label: string, value: string) => h("div", { class: "kv" }, h("span", { class: "label" }, label), h("span", { class: "kv-v" }, value));
export const tag = (text: string, accent = false) => h("span", { class: "tag" + (accent ? " accent" : "") }, text);

// ---------- guide layout ----------
export type GhRow = { label: string; value: string; ring?: boolean; badge?: number };
export function ghWindow(url: string, rows: GhRow[], button?: { label: string; ring?: boolean }, ariaLabel = `Schematic of the GitHub page: ${url}`): HTMLDivElement {
  return h(
    "div",
    { class: "ghwin", role: "img", "aria-label": ariaLabel },
    h("div", { class: "ghwin-bar" }, h("span", { class: "dot" }), h("span", { class: "dot" }), h("span", { class: "dot" }), h("span", { class: "ghwin-url" }, url)),
    h(
      "div",
      { class: "ghwin-body" },
      ...rows.map((r) =>
        h(
          "div",
          { class: "ghrow" },
          h("span", { class: "ghrow-l" }, r.label),
          h("span", { class: "ghfield" + (r.ring ? " ring" : "") }, r.value),
          r.badge ? h("span", { class: "badge" }, String(r.badge)) : null,
        ),
      ),
      button ? h("div", { class: "ghbtn-row" }, h("span", { class: "ghbtn" + (button.ring ? " ring" : "") }, button.label)) : null,
    ),
  );
}

export function steps(items: Child[], tight = false): HTMLOListElement {
  return h("ol", { class: "steps" + (tight ? " tight" : "") }, ...items.map((t, i) => h("li", {}, h("span", { class: "step-n", "aria-hidden": "true" }, String(i + 1).padStart(2, "0")), h("span", {}, t))));
}

export const code = (s: string) => h("span", { class: "mono" }, s);

/** One screen: optional fixed header, scrolling body, optional fixed footer. */
export function screen(parts: { header?: Node; body: Child[]; bodyTop?: boolean; footer?: Child[] }): HTMLDivElement {
  return h(
    "div",
    { class: "screen" },
    parts.header ?? null,
    h("main", { class: "screen-body" + (parts.bodyTop ? " top" : "") }, ...parts.body),
    parts.footer ? h("footer", { class: "screen-footer" }, ...parts.footer) : null,
  );
}

// ---------- round 3 (handoff 03 §3): switch, collapsible card, colour picker, note card ----------
/** Switch with a clickable label as its accessible name. Native button: Space/Enter toggle. */
export function switchCtl(o: { id: string; label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }): HTMLDivElement {
  const toggle = () => !o.disabled && o.onChange(!o.checked);
  return h(
    "div",
    { class: "switch-row" },
    h(
      "button",
      {
        type: "button",
        role: "switch",
        id: o.id,
        class: "switch",
        "aria-checked": String(o.checked),
        "aria-labelledby": o.id + "-l",
        "aria-disabled": o.disabled ? "true" : undefined,
        tabindex: o.disabled ? "-1" : undefined,
        onclick: toggle,
      },
      h("span", { class: "thumb", "aria-hidden": "true" }),
    ),
    h("span", { class: "switch-l", id: o.id + "-l", onclick: toggle }, o.label),
    o.hint ? h("span", { class: "switch-hint" }, o.hint) : null,
  );
}

/** Collapsible card: the whole header is the toggle button. Collapsed = header only. */
export function collapsibleCard(o: { id: string; title: string; open: boolean; onToggle: () => void; description?: Child; content: Child[] }): HTMLElement {
  const panel = "cc-" + o.id;
  return h(
    "section",
    { class: "card ccard" },
    h(
      "h2",
      { class: "ccard-h" },
      h(
        "button",
        { type: "button", id: "cch-" + o.id, class: "ccard-head", "aria-expanded": String(o.open), "aria-controls": panel, onclick: o.onToggle },
        h("span", { class: "title3" }, o.title),
        icon(o.open ? "chevronUp" : "chevronDown", 16, 1.8),
      ),
    ),
    o.open ? h("div", { class: "ccard-body", id: panel }, o.description ? h("p", { class: "ccard-desc" }, o.description) : null, ...o.content) : null,
  );
}

/** `### Title` list heading that collapses the list below it. */
export function listHeading(o: { id: string; text: string; open: boolean; controls: string; onToggle: () => void }): HTMLHeadingElement {
  return h(
    "h2",
    { class: "list-h" },
    h(
      "button",
      { type: "button", id: o.id, class: "list-toggle", "aria-expanded": String(o.open), "aria-controls": o.controls, onclick: o.onToggle },
      h("span", { class: "h2" }, h("span", { class: "marker", "aria-hidden": "true" }, "### "), o.text),
      icon(o.open ? "chevronUp" : "chevronDown", 16, 1.8),
    ),
  );
}

/** Radio group of the six annotation colours; arrow keys move the selection (roving tabindex). */
export function colorPicker(o: { id: string; selected: string; onSelect: (name: string) => void }): HTMLDivElement {
  const names = ANNOTATION_COLORS.map((c) => c.name);
  const pickAt = (i: number) => {
    const name = names[(i + names.length) % names.length];
    o.onSelect(name);
    document.getElementById(`${o.id}-${name}`)?.focus();
  };
  return h(
    "div",
    { class: "field" },
    h("span", { class: "field-l", id: o.id + "-l" }, "Color"),
    h(
      "div",
      { role: "radiogroup", "aria-labelledby": o.id + "-l", class: "swatches" },
      ...ANNOTATION_COLORS.map((c, i) => {
        const on = c.name === o.selected;
        const b = h(
          "button",
          { type: "button", role: "radio", id: `${o.id}-${c.name}`, class: "swatch", "aria-checked": String(on), "aria-label": c.name, title: c.name, tabindex: on ? "0" : "-1", onclick: () => pickAt(i) },
          h("span", { class: "swatch-dot", style: `background:${c.hex}` }, on ? icon("check", 14, 3, "swatch-tick") : null),
        );
        b.onkeydown = (e: KeyboardEvent) => {
          const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
          if (d) (e.preventDefault(), pickAt(i + d));
        };
        return b;
      }),
    ),
  );
}

export function textArea(o: { id: string; value: string; placeholder: string; height: number; label?: string; onInput: (v: string) => void }): HTMLTextAreaElement {
  const t = h("textarea", { id: o.id, class: "area", value: o.value, placeholder: o.placeholder, style: `height:${o.height}px`, "aria-label": o.label });
  t.oninput = () => o.onInput(t.value);
  return t;
}

/** Note card: date/time, then "Annotated" marker + delete icon button on the right, text, optional full-width action. */
export const noteCard = (o: { id: string; when: string; text: string; annotated: boolean; onDelete: () => void; action?: HTMLElement }) =>
  h(
    "li",
    { class: "note" },
    h(
      "div",
      { class: "note-head" },
      h("span", { class: "label" }, o.when),
      h(
        "span",
        { class: "note-tools" },
        o.annotated ? h("span", { class: "note-mark" }, icon("link", 14, 1.8), "Annotated") : null,
        h("button", { type: "button", id: "del-" + o.id, class: "icon-btn", "aria-label": `Delete note from ${o.when}`, title: "Delete note", onclick: o.onDelete }, icon("trash", 16, 1.8)),
      ),
    ),
    h("p", { class: "note-t" }, o.text),
    o.action ?? null,
  );

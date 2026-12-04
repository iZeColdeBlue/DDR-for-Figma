// Plugin UI (runs in the iframe, which has `fetch`). Screens from design/handover (HANDOFF.md); Home and
// Settings from design/handover-02 (HANDOFF.md there wins where the two differ),
// plus the network + sync side: GitHub client, diff, statuses, zip download. No Figma API access here.
import { zipSync } from "fflate";
import {
  DEFAULT_COMPANION_PREFS,
  DEFAULT_FILE_CONFIG,
  DEFAULT_USER_CONFIG,
  EMPTY_DETAILS,
  type BuiltPayload,
  type DocDetails,
  type Layout,
  type CompanionPrefs,
  type QuickNote,
  type SelectionCounts,
  type DocInfo,
  type FileConfig,
  type MainToUI,
  type SelectionInfo,
  type UIToMain,
  type UserConfig,
} from "../messages";
import { normalizeFolder } from "../paths";
import { uuid } from "../uuid";
import { ANNOTATION_COLORS } from "../companion/colors";
import { computeDiff, type DiffResult, type DocStatus } from "../sync/diff";
import { GitHubClient, GitHubError } from "../sync/github";
import { emptyManifest } from "../sync/manifest";
import { loadRemoteState, runSync, type RemoteState, type SyncDoc } from "../sync/sync";
import {
  banner,
  code,
  collapsibleCard,
  colorPicker,
  listHeading,
  noteCard,
  switchCtl,
  textArea,
  type Tab,
  dialog,
  extLink,
  field,
  frameLink,
  ghWindow,
  h,
  heading,
  icon,
  inLink,
  inlineBtn,
  kv,
  primaryBtn,
  progressHeader,
  screen,
  secondaryBtn,
  sectionHeading,
  setDisabled,
  showMore,
  statusLabel,
  statusWord,
  steps,
  tabs,
  tag,
  type StatusKind,
} from "./components";
import {
  LINKS,
  archivedBanner,
  daysUntil,
  docState,
  effective,
  errorBanner,
  expiryBanner,
  maskToken,
  noteTime,
  parseRepoLink,
  repoLink,
  savesTo,
  type BannerModel,
  type IssueKind,
} from "./logic";

type Route =
  | "loading" | "splash" | "choice" | "need" | "account" | "repo" | "token" | "connect" | "branch" | "saved"
  | "home" | "companion" | "settings" | "fileSetUp" | "docForm";
type TestState = "untested" | "testing" | "ok" | "error";

const S = {
  route: "loading" as Route,
  file: { ...DEFAULT_FILE_CONFIG } as FileConfig,
  user: { ...DEFAULT_USER_CONFIG } as UserConfig,
  /** onboarding / "Change for everyone" draft; Back keeps it */
  draft: { link: "", token: "", folder: "docs", branch: "", branchSaved: false, branchGuide: "design-docs" },
  test: "untested" as TestState,
  testBanners: [] as BannerModel[],
  linkError: "",
  tokenExpires: undefined as Date | undefined,
  /** last GitHub call with the token: true ok, false rejected, undefined unknown */
  tokenValid: undefined as boolean | undefined,
  /** default branch of the effective repository (`defaultBranchOf`) */
  defaultBranch: "",
  defaultBranchOf: "",
  // 15 and the Settings token card (24)
  tokenEdit: false,
  newToken: "",
  tokenTest: "untested" as TestState,
  tokenBanner: null as BannerModel | null,
  // Settings (23): autosaved "This file" fields, typed values until committed
  set: { link: "", branch: "", folder: "", linkError: "" },
  /** id of the field that shows "Saved" for ~2 s (Q4) */
  saved: "",
  fileBanners: [] as BannerModel[],
  branchNew: false,
  // Settings (25): personal overrides, saved with "Save overrides" (Q1)
  ovOpen: false,
  ov: { repo: "", branch: "", folder: "" },
  ovError: "",
  // home: expanded cards (memory only) and per-doc errors of the last sync
  expanded: new Set<string>(),
  syncErrors: new Map<string, BannerModel>(),
  syncing: false,
  /** what the busy state is for: the Refresh icon spins only for a refresh */
  refreshing: false,
  /** New doc / Edit details (HANDOFF-04 §5); null when closed */
  form: null as DocForm | null,
  // home
  docs: [] as DocInfo[],
  built: [] as BuiltPayload[],
  remote: null as RemoteState | null,
  remoteBanner: null as BannerModel | null,
  branchMissing: false,
  diff: null as DiffResult | null,
  selection: null as SelectionInfo,
  busy: "",
  notice: null as BannerModel | null,
  overwrite: new Set<string>(),
  fileKey: undefined as string | undefined,
  fileId: "",
  // Companion (handoff 03)
  prefs: { ...DEFAULT_COMPANION_PREFS } as CompanionPrefs,
  notes: [] as QuickNote[],
  noteDraft: "",
  ann: { title: "", text: "", color: ANNOTATION_COLORS[0].name },
  /** the Annotation card's own Create is waiting for main, so its fields clear on success */
  annPending: false,
  counts: { objects: 0, frames: 0 } as SelectionCounts,
  /** the note whose "Add as annotation" is waiting for main */
  notePending: "",
  /** Q-F2: "already connected" note under Connect */
  flowNote: "",
};
let pending: null | "status" | "sync" | "zip" = null;

type FormFields = DocDetails & { title: string; layout: Layout };
type DocForm = FormFields & {
  /** edit: the doc being edited and its fields as loaded (Save is disabled until something changes) */
  docId?: string;
  initial?: string;
  issueDraft: string;
  infoOpen: boolean;
  listOpen: boolean;
};
let focusHeading = false;

const app = document.getElementById("app") as HTMLElement;
const send = (m: UIToMain) => parent.postMessage({ pluginMessage: m }, "*");

// ---------- config helpers ----------
const eff = () => effective(S.file, S.user);
const isLocal = () => S.file.mode !== "github";
const canSync = () => S.file.mode === "github" && !!(eff().owner && eff().repo && S.user.token);
const syncBranch = () => eff().branch || S.defaultBranch;
const client = (o: { owner: string; repo: string; token: string; branch?: string }) =>
  new GitHubClient({ owner: o.owner, repo: o.repo, branch: o.branch ?? "", token: o.token.trim() });
const fileClient = () => client({ owner: eff().owner, repo: eff().repo, token: S.user.token, branch: syncBranch() });

/** Keep the token's expiry with the token (clientStorage), so Settings can show it before any GitHub call. */
function noteExpiry(d: Date | undefined) {
  if (!d) return;
  S.tokenExpires = d;
  if (d.toISOString() !== S.user.tokenExpires) saveUser({ tokenExpires: d.toISOString() });
}

/** Screen-reader announcement that survives re-renders (the live region sits outside #app). */
const live = document.body.appendChild(h("div", { class: "sr-only", role: "status", "aria-live": "polite" }));
function announce(text: string) {
  live.textContent = "";
  setTimeout(() => (live.textContent = text), 50);
}

function saveFile(c: FileConfig) {
  S.file = c;
  send({ type: "saveFileConfig", config: c });
}
function saveUser(patch: Partial<UserConfig>) {
  S.user = { ...S.user, ...patch };
  send({ type: "saveUserConfig", config: S.user });
}

// ---------- navigation ----------
function go(r: Route) {
  S.route = r;
  focusHeading = true;
  render();
}

function entryCheck() {
  if (S.file.mode === "github") {
    if (S.user.token) {
      go("home");
      startBuild("status");
    } else go("fileSetUp");
    return;
  }
  if (S.file.mode === "local") {
    go("home");
    startBuild("status");
    if (!S.user.noticeDismissed) showLocalNotice();
    return;
  }
  go("splash");
}

function useLocal() {
  if (S.file.mode !== "github") saveFile({ ...S.file, mode: "local" });
  // The person who chose local mode doesn't need the teammate notice (19).
  saveUser({ noticeDismissed: true });
  go("home");
  startBuild("status");
}

function startSetup() {
  go("choice");
}

function showLocalNotice() {
  dialog(
    { kind: "info", title: "Sync is not set up", body: "Syncing is not set up in this file. Everything is saved locally on your computer." },
    [
      { label: "Dismiss", onClick: () => (saveUser({ noticeDismissed: true }), focusFirstTab()) },
      { label: "Set up sync", primary: true, onClick: startSetup },
    ],
    () => {},
  );
}
const focusFirstTab = () => document.getElementById("tab-docs")?.focus();

// ---------- render ----------
function render(): void {
  const focused = document.activeElement as HTMLInputElement | null;
  const focusId = focused?.id ?? "";
  const FOCUSABLE = "button, a[href], input";
  const focusIdx = focused && !focusId && app.contains(focused) ? [...app.querySelectorAll(FOCUSABLE)].indexOf(focused) : -1;
  const sel = focused && "selectionStart" in focused ? [focused.selectionStart, focused.selectionEnd] : null;
  // Auto connect only while its switch is in view: leaving Companion or collapsing Flow turns it off.
  if (S.prefs.autoConnect && (S.route !== "companion" || !isOpen("flow"))) {
    S.prefs = { ...S.prefs, autoConnect: false };
    send({ type: "savePrefs", prefs: S.prefs });
  }
  const scroll = app.querySelector(".screen-body")?.scrollTop ?? 0;
  const route = app.dataset.route;
  const view = VIEWS[S.route]();
  app.replaceChildren(view);
  app.dataset.route = S.route;
  const body = app.querySelector(".screen-body");
  if (body && route === S.route) body.scrollTop = scroll;
  if (focusHeading) {
    focusHeading = false;
    const h1 = app.querySelector<HTMLElement>("h1");
    if (h1) h1.focus();
    else focusFirstTab();
    return;
  }
  if (focusId && !document.activeElement?.closest(".scrim")) {
    const el = document.getElementById(focusId) as HTMLInputElement | null;
    if (el) {
      el.focus();
      if (sel && sel[0] !== null && el.setSelectionRange) try { el.setSelectionRange(sel[0], sel[1]); } catch { /* not a text input */ }
    }
  } else if (focusIdx >= 0) app.querySelectorAll<HTMLElement>(FOCUSABLE)[focusIdx]?.focus();
}

const footerRow = (...btns: HTMLElement[]) => h("div", { class: "btn-row" }, ...btns);
const backBtn = (to: () => void, label = "Back") => secondaryBtn(label, { onClick: to });

/** Primary button that stays disabled while any of the required values is empty (trimmed). */
function guardedPrimary(label: string, required: () => string[], onClick: () => void, extra: Parameters<typeof primaryBtn>[1] = {}) {
  const b = primaryBtn(label, { ...extra, onClick, disabled: required().some((v) => !v.trim()) });
  const update = () => setDisabled(b, required().some((v) => !v.trim()) || !!extra.disabled);
  return { b, update };
}

function onBannerAction(a: string) {
  if (a === "retry") return S.route === "home" ? refresh() : undefined;
  if (a === "replaceToken") {
    // On Connect and screen 15 the token field is right there: go to it instead of the Settings token card.
    const t = document.querySelector<HTMLInputElement>("#c-token, #fs-token");
    return t ? (t.focus(), t.select()) : openTokenEdit();
  }
  if (a === "openSettings") return openSettings();
  if (a === "changeBranch") return S.route === "connect" ? openBranchGuide() : (openSettings(), document.getElementById("s-branch")?.focus());
  if (a === "setupGitHub") return startSetup();
}

// ---------- 01 splash ----------
function vSplash() {
  return h(
    "div",
    { class: "screen" },
    h(
      "main",
      { class: "splash" },
      h("div", { class: "logo", role: "img", "aria-label": "Plugin logo (placeholder)" }, h("span", { "aria-hidden": "true" }, "##")),
      h(
        "div",
        { class: "splash-text" },
        heading(1, "Spud"),
        h("p", { class: "lead" }, "Create handovers and documentation faster."),
        h("p", { class: "lead" }, "Turn frames into Markdown docs and keep them in step with your repository."),
      ),
    ),
    h(
      "footer",
      { class: "splash-footer" },
      primaryBtn("Start setup", { onClick: startSetup, iconAfter: "arrow" }),
      h("button", { type: "button", class: "btn-text", onclick: useLocal }, "Skip setup"),
    ),
  );
}

// ---------- 02 storage choice ----------
function vChoice() {
  return screen({
    bodyTop: true,
    body: [
      heading(1, "Where should docs go?"),
      banner({ kind: "info", title: "GitHub only, for now", body: "Other sync options may follow later." }, onBannerAction),
      h(
        "div",
        { class: "card choice" },
        h("div", { class: "card-head" }, h("span", { class: "card-title" }, icon("cloud", 18, 1.7), h("h2", { class: "title3", style: "margin:0" }, "Save to GitHub")), tag("Recommended", true)),
        h("p", { class: "lead" }, "Docs sync to a repository you own, so nothing lives only in this Figma file."),
        primaryBtn("Set up GitHub sync", { onClick: () => go("need"), iconAfter: "arrow" }),
      ),
      h(
        "div",
        { class: "card choice" },
        h("span", { class: "card-title" }, icon("download", 18, 1.7), h("h2", { class: "title3", style: "margin:0" }, "Download only")),
        h("p", { class: "lead" }, "No account needed. Download your docs as .md files whenever you want."),
        secondaryBtn("Use without GitHub", { onClick: useLocal }),
      ),
    ],
  });
}

// ---------- 03 what you'll need ----------
function vNeed() {
  const item = (n: string, title: string, text?: string) =>
    h("li", { class: "card need" }, h("span", { class: "need-n", "aria-hidden": "true" }, n), h("div", {}, h("h2", { class: "title3", style: "margin:0" }, title), text && h("p", { class: "lead" }, text)));
  return screen({
    bodyTop: true,
    body: [
      heading(1, "What you'll need"),
      h(
        "ol",
        { style: "margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:16px" },
        item("01", "A GitHub account"),
        item("02", "A repository", "A folder on GitHub that keeps every version of your docs. "),
        item("03", "An access token", "A password-like key. It lets this plugin write to your repository, and nothing else."),
      ),
    ],
    footer: [footerRow(backBtn(() => go("choice")), primaryBtn("Start with step 1", { onClick: () => go("account") }))],
  });
}

// ---------- 04 step 1 account ----------
function vAccount() {
  return screen({
    header: progressHeader(1),
    body: [
      heading(2, "Create a GitHub account"),
      h("p", { class: "lead" }, "GitHub is a website that stores your files and their history. A free account is enough."),
      ghWindow(
        "github.com/signup",
        [
          { label: "Email", value: "you@example.com", badge: 2 },
          { label: "Username", value: "your-name", ring: true },
          { label: "Password", value: "••••••••••" },
        ],
        { label: "Create account", ring: true },
      ),
      steps(["Open github.com/signup", "Enter an email, a password and a username", "Confirm the email GitHub sends you"]),
      extLink("Open github.com/signup", LINKS.signup),
    ],
    footer: [footerRow(backBtn(() => go("need")), primaryBtn("I have an account", { onClick: () => go("repo") }))],
  });
}

// ---------- 05 step 2 repository ----------
function vRepo() {
  const p = guardedPrimary("I added the repository", () => [S.draft.link], () => go("token"));
  return screen({
    header: progressHeader(2),
    body: [
      heading(2, "Create a repository"),
      h("p", { class: "lead" }, "A repository, or repo, is a folder on GitHub that keeps every version of your docs. Make it private if the docs are internal."),
      ghWindow(
        "github.com/new",
        [
          { label: "Repository name", value: "design-docs", ring: true, badge: 2 },
          { label: "Visibility", value: "◉ Private   ○ Public" },
        ],
        { label: "Create repository" },
      ),
      steps([
        "On GitHub, click + (Create new) at the top right, next to your profile picture, then New repository",
        h("span", {}, "Name it, for example ", code("design-docs"), ". As description you can write: Test repository, can be deleted later"),
        "Set visibility to Private. Leave README, .gitignore and license off, and everything else as it is",
        "Click Create repository, then copy the page address from your browser",
      ]),
      extLink("Full guide with screenshots", LINKS.guideRepo),
    ],
    footer: [
      field({ id: "repo-link", label: "Repository link", required: true, value: S.draft.link, placeholder: "https://github.com/your-name/design-docs", onInput: (v) => ((S.draft.link = v), p.update()) }),
      footerRow(backBtn(() => go("account")), p.b),
    ],
  });
}

// ---------- 06 step 3 token ----------
function vToken() {
  const p = guardedPrimary("I added my token", () => [S.draft.token], () => go("connect"));
  return screen({
    header: progressHeader(3),
    body: [
      heading(2, "Create an access token"),
      h("p", { class: "lead" }, "The plugin needs a key to write to your repository. Create a fine-grained token that can only touch that repo."),
      ghWindow("github.com/settings/personal-access-tokens/new", [
        { label: "Token name", value: "Figma access token", badge: 2 },
        { label: "Expiration", value: "7 days", badge: 2 },
        { label: "Repo access", value: "Only select repositories", ring: true, badge: 3 },
        { label: "Contents", value: "Read and write", ring: true, badge: 4 },
      ]),
      steps(
        [
          "On GitHub, click your profile picture (top right), then Settings. Open Credentials, then Fine-grained personal access tokens, then Generate new token. Confirm it's you if GitHub asks",
          h("span", {}, "Name it, for example ", code("Figma access token"), ", and set an expiration, for example 7 days for a test"),
          "Repository access: Only select repositories, then pick the repository you created",
          "Permissions: click Add permission (top right), search Contents, add it, then set its access to Read and write",
          "Click Generate token, confirm in the pop-up, and copy the token. GitHub shows it only once.",
        ],
        true,
      ),
      extLink("Full guide with screenshots", LINKS.guideToken),
      banner({ kind: "info", title: "Only saved on your device", body: "Your access token stays on this computer. It is never saved in the Figma file." }, onBannerAction),
    ],
    footer: [
      field({ id: "token", label: "Fine-grained token", type: "password", required: true, value: S.draft.token, placeholder: "•••••••••••••••••••", onInput: (v) => ((S.draft.token = v), p.update()) }),
      footerRow(backBtn(() => go("repo")), p.b),
    ],
  });
}

// ---------- 07–10 step 4 connect ----------
function resetTest() {
  if (S.test === "untested" && !S.linkError) return;
  S.test = "untested";
  S.testBanners = [];
  S.linkError = "";
  render();
}

async function testConnection(): Promise<boolean> {
  if (S.test === "testing") return false;
  const parsed = parseRepoLink(S.draft.link);
  if (!parsed) {
    S.linkError = "That doesn't look like a repository link. Use github.com/owner/name.";
    S.test = "error";
    S.testBanners = [];
    render();
    document.getElementById("c-link")?.focus();
    return false;
  }
  S.linkError = "";
  S.test = "testing";
  render();
  const c = client({ ...parsed, token: S.draft.token });
  try {
    const info = await c.checkRepo();
    if (info.archived) {
      S.test = "error";
      S.testBanners = [{ ...archivedBanner, link: { label: "Open GitHub", href: `https://github.com/${parsed.owner}/${parsed.repo}` } }];
      return false;
    }
    S.defaultBranch = info.defaultBranch;
    S.defaultBranchOf = `${parsed.owner}/${parsed.repo}`;
    S.tokenExpires = c.tokenExpires;
    S.tokenValid = true;
    const days = c.tokenExpires ? ` Token expires in ${daysUntil(c.tokenExpires)} days.` : "";
    S.testBanners = [{ kind: "success", title: "Connected", body: `Can read and write ${parsed.owner}/${parsed.repo}.${days}` }];
    const br = S.draft.branch.trim();
    if (br && !(await c.branchExists(br)))
      S.testBanners.push({ kind: "info", title: "Branch will be created", body: `${br} does not exist yet. It is created on your first sync.` });
    S.test = "ok";
    return true;
  } catch (e) {
    S.test = "error";
    if (e instanceof GitHubError && e.kind === "auth") S.tokenValid = false;
    S.testBanners = [errorBanner(e)];
    return false;
  } finally {
    render();
  }
}

async function continueFromConnect() {
  if (S.test !== "ok" && !(await testConnection())) return;
  const parsed = parseRepoLink(S.draft.link)!;
  saveFile({ mode: "github", owner: parsed.owner, repo: parsed.repo, branch: S.draft.branch.trim(), docsFolder: normalizeFolder(S.draft.folder) || "docs" });
  saveUser({ token: S.draft.token.trim(), tokenExpires: S.tokenExpires?.toISOString() ?? "" });
  go("saved");
}

function openBranchGuide() {
  S.draft.branchGuide = S.draft.branchSaved ? S.draft.branch : S.draft.branchGuide;
  go("branch");
}

function vConnect() {
  const testing = S.test === "testing";
  const cont = guardedPrimary("Continue", () => [S.draft.link, S.draft.token], continueFromConnect, { busy: testing });
  const changed = (k: "link" | "token" | "folder" | "branch") => (v: string) => {
    S.draft[k] = v;
    cont.update();
    resetTest();
  };
  return screen({
    header: progressHeader(4),
    body: [
      heading(2, "Test your connection"),
      h("p", { class: "lead" }, "It stays on this computer. It is never saved in the Figma file."),
      field({ id: "c-link", label: "Repository link", required: true, value: S.draft.link, error: S.linkError, onInput: changed("link") }),
      field({ id: "c-token", label: "Fine-grained token", type: "password", required: true, value: S.draft.token, onInput: changed("token") }),
      field({
        id: "c-folder",
        label: "Folder",
        optional: true,
        value: S.draft.folder,
        placeholder: "docs",
        help: "The folder in your repository where all docs are saved, so you can find them later.",
        onInput: changed("folder"),
      }),
      S.draft.branchSaved
        ? field({
            id: "c-branch",
            label: "Branch",
            optional: true,
            value: S.draft.branch,
            help: h("span", {}, "The branch your docs are saved on. ", inLink("More about branches", openBranchGuide, true)),
            onInput: changed("branch"),
          })
        : h(
            "button",
            { type: "button", class: "row-link", onclick: openBranchGuide },
            h("span", {}, icon("branch", 16, 1.7), h("span", { class: "row-link-t" }, "Set up a branch"), h("span", { class: "opt", style: "margin:0" }, "(optional)")),
            icon("chevron", 16, 1.7),
          ),
      h(
        "div",
        { class: "test-row" },
        inlineBtn(testing ? "Testing…" : "Test connection", { id: "c-test", iconBefore: "refresh", busy: testing, onClick: () => void testConnection() }),
      ),
      ...S.testBanners.map((b) => banner(b, onBannerAction)),
    ],
    footer: [footerRow(backBtn(() => go("token")), cont.b)],
  });
}

// ---------- 11 branch guide ----------
function vBranch() {
  return screen({
    header: progressHeader(4),
    body: [
      heading(2, "Create a branch", true),
      h(
        "p",
        { class: "lead" },
        "A branch is a parallel copy of your repository. Docs saved on their own branch stay apart from other work until you merge them. If you work alone, skip this and docs go to the default branch.",
      ),
      ghWindow(
        (({ owner, repo }) => repoLink(owner, repo))(parseRepoLink(S.draft.link) ?? { owner: "your-name", repo: "design-docs" }),
        [
          { label: "Branches", value: "⎇ Branches", ring: true, badge: 1 },
          { label: "New branch", value: "design-docs", ring: true, badge: 2 },
        ],
        { label: "Create branch" },
        "Schematic of the GitHub page: your repository, branch menu",
      ),
      steps([
        h("span", {}, "Open your repository on GitHub and click ", h("span", { style: "display:inline-flex;vertical-align:-2px" }, icon("branch", 14, 1.7)), " Branches at the top, right next to the button that says main"),
        h("span", {}, "Click New branch, give it a name, for example ", code("design-docs"), ", and create it"),
        "Type the same name in the field below. Skipping GitHub is fine too: a new name is created on your first sync",
      ]),
      extLink("Full guide with screenshots", LINKS.guideBranch),
    ],
    footer: [
      field({
        id: "b-name",
        label: "Branch name",
        value: S.draft.branchGuide,
        placeholder: "design-docs",
        help: "Leave it empty to save to the default branch.",
        onInput: (v) => (S.draft.branchGuide = v),
      }),
      footerRow(
        backBtn(() => go("connect")),
        primaryBtn("Save branch", {
          onClick: () => {
            const v = S.draft.branchGuide.trim();
            if (v !== S.draft.branch.trim()) S.testBanners = S.testBanners.filter((b) => b.title !== "Branch will be created");
            S.draft.branch = v;
            S.draft.branchSaved = true;
            go("connect");
          },
        }),
      ),
    ],
  });
}

// ---------- 12 how it is saved ----------
function vSaved() {
  return screen({
    bodyTop: true,
    body: [
      heading(1, "How it is saved"),
      h(
        "div",
        { class: "card" },
        h("div", { class: "card-head" }, h("span", { class: "card-title" }, icon("doc", 16, 1.7), h("h2", { class: "title3", style: "margin:0" }, "In this file")), tag("Shared")),
        kv("Repository", `${S.file.owner}/${S.file.repo}`),
        kv("Branch", S.file.branch || S.defaultBranch || "default"),
        kv("folder", S.file.docsFolder + "/"),
        h("p", { class: "lead" }, "Everyone who opens this file saves to the same repository."),
      ),
      h(
        "div",
        { class: "card" },
        h("div", { class: "card-head" }, h("span", { class: "card-title" }, icon("lock", 16, 1.7), h("h2", { class: "title3", style: "margin:0" }, "On this computer")), tag("Only you")),
        kv("Access token", maskToken(S.user.token)),
        h("p", { class: "lead" }, "Never saved in the file. Teammates add their own token."),
      ),
      banner({ kind: "info", title: "Nothing is final", body: "Change any of this later in Settings.", link: { label: "Open Settings", action: "openSettings" } }, (a) => {
        if (a === "openSettings") {
          openSettings();
          startBuild("status");
        }
      }),
    ],
    footer: [
      footerRow(
        backBtn(() => go("connect")),
        primaryBtn("Done", {
          onClick: () => {
            go("home");
            startBuild("status");
          },
        }),
      ),
    ],
  });
}

// ---------- 20 / 21 / 22 home ----------
function vHome() {
  const empty = !S.docs.length && !orphans().length;
  return h(
    "div",
    { class: "screen" },
    tabs("docs", switchTab),
    h("main", { class: "screen-body" }, ...homeBody(empty)),
    h("footer", { class: "screen-footer home" }, ...homeFooter()),
  );
}

function switchTab(t: Tab) {
  if (t === "settings") resetSettingsDrafts();
  S.form = null; // a tab leaves New doc / Edit details without saving (§5.1)
  S.route = t === "docs" ? "home" : t;
  render();
  document.getElementById("tab-" + t)?.focus();
}

const orphans = () => (S.diff?.orphans ?? []).filter((o) => o.removed.length || o.conflicts.length);

/** Mark as doc follows the canvas selection (HANDOFF-04 §4.2); the reason it is disabled is in the tooltip. */
function markBtn(): HTMLButtonElement {
  const sel = S.selection;
  const why = !sel?.markable ? (sel?.docId ? "This frame is already a doc" : sel?.inDoc ? "This frame is inside a doc" : "Select a frame on the canvas first") : undefined;
  return secondaryBtn("Mark as doc", { id: "mark-btn", iconBefore: "tag", disabled: !!why, title: why, onClick: () => !S.busy && send({ type: "mark" }) });
}

function listHead(): HTMLElement {
  const busy = S.refreshing && !!S.busy;
  return h(
    "div",
    { class: "list-head" },
    heading(1, `Docs (${S.docs.length})`),
    h(
      "div",
      { class: "list-tools" },
      isLocal() ? null : inLink("Download all", () => startBuild("zip")),
      h(
        "button",
        { type: "button", id: "refresh-btn", class: "icon-btn hdr", "aria-label": "Refresh docs", title: "Refresh", "aria-busy": busy ? "true" : undefined, onclick: () => !S.busy && refresh() },
        icon("reload", 16, 1.8, busy ? "spin" : ""),
      ),
    ),
  );
}

function homeBody(empty: boolean): Node[] {
  const out: Node[] = [];
  out.push(listHead());
  if (isLocal()) {
    out.push(
      banner(
        { kind: "info", title: "No repository connected", body: "Docs are only saved locally, you have to download them.", link: { label: "Connect GitHub", action: "setupGitHub" } },
        onBannerAction,
      ),
    );
  } else {
    const box = banner({ kind: "info", title: "This file saves to", body: savesTo(eff(), S.defaultBranch) }, onBannerAction);
    box.classList.add("saves-to");
    out.push(box);
    if (!S.user.token)
      out.push(banner({ kind: "info", title: "Add your token to sync", body: "Your token is personal and stays on this computer.", link: { label: "Add token", action: "replaceToken" } }, onBannerAction));
    if (S.remoteBanner) out.push(banner(S.remoteBanner, onBannerAction));
    const exp = expiryBanner(S.tokenExpires);
    if (exp) out.push(banner(exp, onBannerAction));
    if (S.branchMissing) out.push(banner({ kind: "info", title: "Branch will be created", body: `${syncBranch()} does not exist yet. It is created on your first sync.` }, onBannerAction));
  }
  if (S.notice) out.push(banner({ ...S.notice, dismiss: "dismissNotice" }, (a) => (a === "dismissNotice" ? ((S.notice = null), render()) : onBannerAction(a))));
  out.push(h("div", { class: S.busy ? "small" : "sr-only", role: "status" }, S.busy || ""));

  if (empty) {
    out.push(h("div", { class: "empty" }, h("p", { class: "empty-title" }, "No docs yet."), h("p", { class: "lead" }, "Select a frame and choose Mark as doc.")));
    return out;
  }
  for (const d of S.docs) out.push(docCard(d));
  for (const o of orphans()) {
    const issues: Issue[] = [];
    if (o.removed.length)
      issues.push({ kind: "warning", banner: { kind: "warning", title: "Frame is gone", body: `Its frame no longer exists. ${plural(o.removed.length, "file")} will be deleted on the next sync, after you confirm.` } });
    if (o.conflicts.length) issues.push({ kind: "warning", banner: { kind: "warning", title: `${plural(o.conflicts.length, "file")} edited in GitHub`, body: "It will be kept." } });
    out.push(card("orphan-" + o.docId, o.path.split("/").pop() ?? o.path, frameLink("Frame no longer exists", "", null), issues, false));
  }
  return out;
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** kind info: an explanation under Show more that doesn't change the status label */
type Issue = { kind: IssueKind | "info"; banner: BannerModel; onAction?: (a: string) => void };
const STATE_KIND: Record<ReturnType<typeof docState>["kind"], StatusKind> = { synced: "success", notSynced: "info", warning: "warning", conflict: "warning", error: "error" };

/**
 * Doc card (HANDOFF-02 §3, HANDOFF-04 §4.3): name + status, description, frame link + Show more (on every card),
 * then the issue banners and the read-only details when open.
 */
function card(key: string, name: string, frame: HTMLElement, issues: Issue[], synced: boolean, extra: Node[] = [], o: { desc?: string; details?: Node[] } = {}): HTMLElement {
  const st = docState(issues.flatMap((i) => (i.kind === "info" ? [] : [i.kind])), synced);
  const id = key.replace(/[^A-Za-z0-9_-]/g, "-");
  const open = S.expanded.has(key);
  const toggle = showMore(open, "d-" + id, () => {
    if (open) S.expanded.delete(key);
    else S.expanded.add(key);
    render();
  });
  toggle.setAttribute("id", "more-" + id);
  return h(
    "div",
    { class: "card doc" },
    h("div", { class: "doc-head" }, h("div", { class: "doc-name", id: "n-" + id }, name), statusLabel(STATE_KIND[st.kind], st.label)),
    o.desc ? h("div", { class: "doc-desc", title: o.desc }, o.desc) : null,
    h("div", { class: "doc-row" }, frame, toggle),
    open
      ? h(
          "div",
          { class: "doc-details", id: "d-" + id, role: "group", "aria-labelledby": "n-" + id },
          ...issues.map((i) => banner(i.banner, i.onAction ?? onBannerAction, { role: null })),
          ...(o.details ?? []),
        )
      : null,
    ...extra,
  );
}

const issueHref = (u: string) => (/^[a-z]+:\/\//i.test(u) ? u : "https://" + u);

/** The filled-in details, read-only, then Edit details / Add details (§4.3). */
function detailRows(d: DocInfo): Node[] {
  const row = (label: string, value: Node | string) => h("div", { class: "detail" }, h("span", { class: "label" }, label), h("div", { class: "detail-v" }, value));
  const { issues, what, why } = d.details;
  const rows = [
    issues.length ? row("Related issue", h("span", {}, ...issues.map((u) => h("a", { class: "detail-link", href: issueHref(u), target: "_blank", rel: "noreferrer" }, u)))) : null,
    what.trim() ? row("What are we changing?", what) : null,
    why.trim() ? row("Why are we changing it?", why) : null,
  ].filter((r): r is HTMLDivElement => !!r);
  return [
    ...(rows.length ? rows : [h("p", { class: "small-muted" }, "Nothing added yet.")]),
    secondaryBtn(rows.length ? "Edit details" : "Add details", { id: "edit-" + d.docId.replace(/[^A-Za-z0-9_-]/g, "-"), onClick: () => openForm(d) }),
  ];
}

function docCard(d: DocInfo): Node {
  const issues: Issue[] = [];
  const err = S.syncErrors.get(d.docId);
  if (err) issues.push({ kind: "error", banner: err });
  const dd = S.diff?.docs.find((x) => x.docId === d.docId);
  if (dd?.status === "conflict")
    issues.push({
      kind: "conflict",
      banner: {
        kind: "warning",
        title: "Changed in both places",
        body: "This doc changed in Figma and in GitHub since the last sync. Choose which version to keep on the next sync.",
        link: { label: "Choose version", action: "chooseVersion" },
      },
      // shortcut: the choose-version flow isn't designed (Q8); this opens the round-1 "keep Figma's version" dialog.
      onAction: () => void confirmOverwrite(d, dd.conflicts),
    });
  if (d.duplicate)
    issues.push({
      kind: "warning",
      banner: { kind: "warning", title: "Duplicate frame", body: "This frame has the same doc ID as another frame. Give it a new ID before syncing.", link: { label: "Assign new ID", action: "reId" } },
      onAction: () => send({ type: "reId", docId: d.docId }),
    });
  for (const w of S.built.find((b) => b.docId === d.docId)?.warnings ?? []) issues.push({ kind: "warning", banner: { kind: "warning", title: "Image skipped", body: w } });
  const extra = S.overwrite.has(d.docId)
    ? [
        banner({ kind: "info", title: "Will be overwritten", body: "Figma’s version replaces the GitHub edits on the next sync.", link: { label: "Undo", action: "undo" } }, () => {
          S.overwrite.delete(d.docId);
          recomputeDiff();
          render();
        }),
      ]
    : [];
  const where = `${d.page} / ${d.name}`;
  const synced = !isLocal() && dd?.status === "up to date";
  // A new doc gets no banner: the NOT SYNCED label already says it (HANDOFF-04 review).
  if (!isLocal() && dd?.status === "changed")
    issues.push({ kind: "info", banner: { kind: "info", title: "Changed in Figma", body: "Edited since the last sync. The next sync updates the file on GitHub." } });
  return card(d.docId, d.relPath.split("/").pop() ?? d.relPath, frameLink(`Frame: ${where}`, where, () => send({ type: "focus", docId: d.docId })), issues, synced, extra, {
    desc: d.details.description.trim(),
    details: detailRows(d),
  });
}

/** Footer (HANDOFF-04 §4.2): New doc + Mark as doc, then Sync all, or Download all .zip without a repository. */
function homeFooter(): Node[] {
  const busy = !!S.busy;
  const none = !S.docs.length; // Q5: nothing to download or sync
  const mark = markBtn();
  const markOff = mark.getAttribute("aria-disabled") === "true";
  const pair = h("div", { class: "btn-row pair" }, secondaryBtn("New doc", { id: "new-doc-btn", iconBefore: "filePlus", onClick: () => openForm() }), mark);
  if (markOff) pair.classList.add("mark-off");
  const main = isLocal()
    ? primaryBtn("Download all .zip", { onClick: () => startBuild("zip"), iconBefore: "download", busy: busy && !S.syncing, disabled: none })
    : primaryBtn(S.syncing ? "Syncing…" : "Sync all", { onClick: trySync, iconBefore: "refresh", busy, disabled: none || !canSync() });
  return [pair, main];
}

// ---------- 44–48 New doc / Edit details (HANDOFF-04 §5) ----------
const LAYOUTS: { id: Layout; name: string; desc: string }[] = [
  { id: "standard", name: "Standard", desc: "Table, screen, text" },
  { id: "blank", name: "Blank", desc: "Title and description only" },
];
const fieldsOf = (f: FormFields): FormFields => ({ title: f.title.trim(), description: f.description, issues: f.issues, what: f.what, why: f.why, layout: f.layout });

/** No doc: New doc (44). A doc: Edit details (48), filled in from the doc. */
function openForm(d?: DocInfo) {
  const base = d ? { title: d.title, ...d.details } : { title: "", ...EMPTY_DETAILS };
  S.form = { ...base, layout: "standard", docId: d?.docId, issueDraft: "", infoOpen: !!(base.what.trim() || base.why.trim()), listOpen: false };
  if (d) S.form.initial = JSON.stringify(fieldsOf(S.form));
  S.notice = null;
  go("docForm");
}

function closeForm(focusId?: string) {
  S.form = null;
  go("home");
  if (focusId) document.getElementById(focusId)?.focus();
}

/** Why the main button is disabled, or "" when it can be used. */
function formBlocked(f: DocForm): string {
  if (!f.title.trim()) return "Add a title first";
  if (f.docId && JSON.stringify(fieldsOf(withDraft(f))) === f.initial) return "Nothing has changed yet";
  return "";
}
/** A link still in the input counts as added, so it isn't lost on Create / Save. */
const withDraft = (f: DocForm): DocForm => (f.issueDraft.trim() ? { ...f, issues: [...f.issues, f.issueDraft.trim()] } : f);

function submitForm() {
  const f = S.form;
  if (!f || formBlocked(f)) return;
  const v = fieldsOf(withDraft(f));
  const details: DocDetails = { description: v.description, issues: v.issues, what: v.what, why: v.why };
  if (f.docId) {
    S.expanded.add(f.docId); // the card stays open (§5.2)
    send({ type: "saveDetails", docId: f.docId, title: v.title, details });
    closeForm("edit-" + f.docId.replace(/[^A-Za-z0-9_-]/g, "-"));
  } else {
    send({ type: "newDoc", doc: { ...details, title: v.title, layout: v.layout } });
    closeForm();
  }
}

/** Update the main button in place while typing (no re-render, so the caret and scroll stay). */
function syncSubmit() {
  const b = document.getElementById("form-submit");
  if (!b || !S.form) return;
  const why = formBlocked(S.form);
  setDisabled(b, !!why);
  if (why) b.setAttribute("title", why);
  else b.removeAttribute("title");
}

function areaField(id: string, label: string, value: string, placeholder: string, onInput: (v: string) => void, help?: string) {
  const t = textArea({ id, value, placeholder, height: 76, onInput: (v) => (onInput(v), syncSubmit()) });
  if (help) t.setAttribute("aria-describedby", id + "-help");
  return h("div", { class: "field" }, h("label", { for: id }, label, h("span", { class: "opt" }, "(optional)")), t, help ? h("div", { class: "help", id: id + "-help" }, help) : null);
}

function vDocForm() {
  const f = S.form as DocForm;
  const isNew = !f.docId;
  const set = (patch: Partial<DocForm>) => (Object.assign(f, patch), syncSubmit());

  const title = field({
    id: "f-title",
    label: "Title",
    required: true,
    value: f.title,
    placeholder: isNew ? "e.g. Checkout payment form" : "",
    help: isNew ? "Becomes the file name and the heading." : "Filled in from the doc. Becomes the file name and the heading.",
    onInput: (v) => set({ title: v }),
  });

  const addIssue = () => {
    const v = f.issueDraft.trim();
    if (!v) return;
    f.issues = [...f.issues, v];
    f.issueDraft = "";
    render();
  };
  const issue = field({ id: "f-issue", label: "Related issue", optional: true, value: f.issueDraft, placeholder: "Paste an issue link", help: "Added as a row in the table.", onInput: (v) => set({ issueDraft: v }) });
  (issue.querySelector("input") as HTMLInputElement).onkeydown = (e) => e.key === "Enter" && (e.preventDefault(), addIssue());
  if (f.issues.length)
    issue.append(
      h(
        "ul",
        { class: "issue-list", "aria-label": "Related issues" },
        ...f.issues.map((u, i) =>
          h(
            "li",
            { class: "issue-item" },
            h("span", { class: "issue-t" }, u),
            h(
              "button",
              {
                type: "button",
                class: "icon-btn",
                id: "rm-issue-" + i,
                "aria-label": `Remove ${u}`,
                title: "Remove",
                onclick: () => {
                  f.issues = f.issues.filter((_, j) => j !== i);
                  render();
                  document.getElementById(f.issues.length ? "rm-issue-" + Math.min(i, f.issues.length - 1) : "f-issue")?.focus();
                },
              },
              icon("close", 16, 1.8),
            ),
          ),
        ),
      ),
    );

  const info = h(
    "section",
    { class: "add-info" },
    h(
      "button",
      { type: "button", id: "add-info-btn", class: "add-info-head", "aria-expanded": String(f.infoOpen), "aria-controls": "add-info", onclick: () => ((f.infoOpen = !f.infoOpen), render()) },
      h("span", { class: "add-info-t" }, h("span", { class: "add-info-title" }, "Additional information", h("span", { class: "opt" }, "(optional)")), h("span", { class: "help" }, "What are we changing? Why are we changing it?")),
      icon(f.infoOpen ? "chevronUp" : "chevronDown", 16, 1.8),
    ),
    f.infoOpen
      ? h(
          "div",
          { class: "add-info-body", id: "add-info" },
          areaField("f-what", "What are we changing?", f.what, "e.g. 1. The Pay button stays disabled until the form is valid", (v) => (f.what = v), "Markdown works: start a line with 1. for a numbered list or - for bullets."),
          areaField("f-why", "Why are we changing it?", f.why, "e.g. People drop out when they can't see what is wrong", (v) => (f.why = v)),
        )
      : null,
  );

  const blocked = formBlocked(f);
  const view = h(
    "div",
    { class: "screen" },
    tabs("docs", switchTab),
    h(
      "main",
      { class: "screen-body form" },
      heading(1, isNew ? "New doc" : "Edit details"),
      h("p", { class: "help" }, isNew ? "Name it and describe it. Everything else is optional." : "Change the details of this doc or add new ones."),
      title,
      areaField("f-desc", "Description", f.description, "What is this doc about? Who is it for? What is out of scope?", (v) => (f.description = v)),
      issue,
      isNew ? startFrom(f) : null,
      info,
    ),
    h(
      "footer",
      { class: "screen-footer home" },
      footerRow(
        secondaryBtn("Cancel", { onClick: () => closeForm(isNew ? "new-doc-btn" : undefined) }),
        primaryBtn(isNew ? "Create doc" : "Save changes", { id: "form-submit", onClick: submitForm, disabled: !!blocked, title: blocked || undefined }),
      ),
    ),
  );
  // Escape cancels, unless it is closing the Start from list.
  view.onkeydown = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || e.defaultPrevented || document.querySelector(".scrim")) return;
    e.preventDefault();
    closeForm(isNew ? "new-doc-btn" : undefined);
  };
  return view;
}

/** Start from: select button + listbox (HANDOFF-04 §3, screen 47). */
function startFrom(f: DocForm): HTMLElement {
  const close = () => {
    f.listOpen = false;
    render();
    document.getElementById("start-btn")?.focus();
  };
  const choose = (l: Layout) => ((f.layout = l), close());
  const open = (focus: Layout = f.layout) => {
    f.listOpen = true;
    render();
    document.getElementById("opt-" + focus)?.focus();
  };
  const current = LAYOUTS.find((l) => l.id === f.layout) as (typeof LAYOUTS)[number];
  const btn = h(
    "button",
    { type: "button", id: "start-btn", class: "select", "aria-haspopup": "listbox", "aria-expanded": String(f.listOpen), "aria-labelledby": "start-l start-btn", onclick: () => (f.listOpen ? close() : open()) },
    h("span", {}, current.name),
    icon(f.listOpen ? "chevronUp" : "chevronDown", 16, 1.8),
  );
  btn.onkeydown = (e: KeyboardEvent) => {
    if (!f.listOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) (e.preventDefault(), open());
  };
  const list = f.listOpen
    ? h(
        "ul",
        { class: "listbox", role: "listbox", "aria-label": "Start from", id: "start-list" },
        ...LAYOUTS.map((l, i) => {
          const on = l.id === f.layout;
          const o = h(
            "li",
            { role: "option", id: "opt-" + l.id, tabindex: "-1", "aria-selected": String(on), class: "option", onclick: () => choose(l.id) },
            h("span", { class: "option-l" }, on ? icon("tick", 16, 2.2) : h("span", { class: "tick-gap" }), h("span", { class: "option-name" }, l.name)),
            h("span", { class: "option-d" }, l.desc),
          );
          o.onkeydown = (e: KeyboardEvent) => {
            const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
            if (d) (e.preventDefault(), document.getElementById("opt-" + LAYOUTS[(i + d + LAYOUTS.length) % LAYOUTS.length].id)?.focus());
            else if (e.key === "Enter" || e.key === " ") (e.preventDefault(), choose(l.id));
            else if (e.key === "Escape") (e.preventDefault(), close());
            else if (e.key === "Tab") ((f.listOpen = false), render());
          };
          return o;
        }),
      )
    : null;
  return h(
    "div",
    { class: "field select-field" },
    h("span", { class: "field-l", id: "start-l" }, "Start from"),
    btn,
    h("div", { class: "help" }, "Sets up the doc frame in Figma with placeholders to fill in. You can add or duplicate sections later."),
    list,
  );
}

// ---------- 30–35 companion (handoff 03) ----------
const isOpen = (key: string) => !S.prefs.closed.includes(key);
function toggleOpen(key: string) {
  S.prefs = { ...S.prefs, closed: isOpen(key) ? [...S.prefs.closed, key] : S.prefs.closed.filter((k) => k !== key) };
  send({ type: "savePrefs", prefs: S.prefs });
  render();
}

function vCompanion() {
  return h(
    "div",
    { class: "screen" },
    tabs("companion", switchTab),
    h(
      "main",
      { class: "screen-body" },
      heading(1, "Companion"),
      S.notice ? banner({ ...S.notice, dismiss: "dismissNotice" }, (a) => (a === "dismissNotice" ? ((S.notice = null), render()) : onBannerAction(a))) : null,
      flowCard(), annotationCard(), quickNoteCard(), ...notesList()),
  );
}

function flowCard() {
  const ok = S.counts.frames >= 2; // Q-F1: more than two chain in selection order
  return collapsibleCard({
    id: "flow",
    title: "Flow",
    open: isOpen("flow"),
    onToggle: () => toggleOpen("flow"),
    description: "Connect screens with arrows to show the flow. Select two frames and press Connect, or turn on Auto connect.",
    content: [
      switchCtl({
        id: "auto-connect",
        label: "Auto connect",
        hint: "(shift + click)",
        checked: S.prefs.autoConnect,
        onChange: (v) => {
          S.prefs = { ...S.prefs, autoConnect: v };
          send({ type: "savePrefs", prefs: S.prefs });
          render();
        },
      }),
      secondaryBtn("Connect", { id: "connect-btn", disabled: !ok, title: ok ? undefined : "Select two frames", onClick: () => ((S.flowNote = ""), send({ type: "connect" })) }),
      S.flowNote
        ? banner({ kind: "info", title: "Already connected", body: S.flowNote, dismiss: "dismiss" }, () => {
            S.flowNote = "";
            render();
            document.getElementById("connect-btn")?.focus();
          })
        : null,
    ],
  });
}

function annotate(text: string, title = "") {
  send({ type: "annotate", title, text, color: S.ann.color });
}

function annotationCard() {
  const ok = S.counts.objects > 0; // Q-A1: the selection is the only requirement
  return collapsibleCard({
    id: "annotation",
    title: "Annotation",
    open: isOpen("annotation"),
    onToggle: () => toggleOpen("annotation"),
    description: "Select an object, it gets an outline with a numbered tab, and the annotation appears beside it. Numbers count up on their own.",
    content: [
      field({ id: "ann-title", label: "Title", value: S.ann.title, placeholder: "What's the topic?", onInput: (v) => (S.ann.title = v) }),
      h(
        "div",
        { class: "field" },
        h("label", { for: "ann-text" }, "Text"),
        textArea({ id: "ann-text", value: S.ann.text, placeholder: "What do you want to annotate?", height: 84, onInput: (v) => (S.ann.text = v) }),
      ),
      colorPicker({ id: "ann-color", selected: S.ann.color, onSelect: (c) => ((S.ann.color = c), render()) }),
      secondaryBtn("Create annotation", {
        id: "ann-create",
        disabled: !ok,
        title: ok ? undefined : "Select an object",
        onClick: () => {
          S.annPending = true;
          annotate(S.ann.text, S.ann.title);
        },
      }),
    ],
  });
}

function quickNoteCard() {
  const empty = () => !S.noteDraft.trim();
  const save = secondaryBtn("Save note", { id: "note-save", disabled: empty(), title: empty() ? "Write a note first" : undefined, onClick: saveNote });
  return collapsibleCard({
    id: "note",
    title: "Quick note",
    open: isOpen("note"),
    onToggle: () => toggleOpen("note"),
    description: "Quick notes stay in the plugin, not on the canvas. You can add them as annotations later.",
    content: [
      textArea({
        id: "note-draft",
        label: "Quick note",
        value: S.noteDraft,
        placeholder: "What do you want to remember?",
        height: 72,
        onInput: (v) => {
          S.noteDraft = v;
          setDisabled(save, empty());
          save.title = empty() ? "Write a note first" : "";
        },
      }),
      save,
    ],
  });
}

function saveNote() {
  const text = S.noteDraft.trim();
  if (!text) return;
  S.notes = [{ id: uuid(), text, createdAt: new Date().toISOString() }, ...S.notes]; // Q-N5: newest first
  S.noteDraft = "";
  send({ type: "saveNotes", notes: S.notes });
  render();
  announce("Note saved");
  document.getElementById("note-draft")?.focus();
}

/** Deletes only the note; annotations made from it stay on the canvas. */
function confirmDeleteNote(n: QuickNote) {
  const focus = (id: string) => (document.getElementById(id) ?? document.getElementById("tab-companion"))?.focus();
  dialog(
    { kind: "warning", title: "Delete this note?", body: "The note is removed from the plugin. Annotations made from it stay on the canvas." },
    [
      { label: "No", onClick: () => focus("del-" + n.id) },
      {
        label: "Yes, delete",
        primary: true,
        onClick: () => {
          const i = S.notes.indexOf(n);
          S.notes = S.notes.filter((x) => x.id !== n.id);
          send({ type: "saveNotes", notes: S.notes });
          render();
          announce("Note deleted");
          const next = S.notes[Math.min(i, S.notes.length - 1)];
          focus(next ? "del-" + next.id : "note-draft"); // the next note, else the note field
        },
      },
    ],
    () => {}, // each button moves focus itself, after the re-render
  );
}

/** `### Quick notes (n)` in Companion; "Add as annotation" while an object is selected (33). Not shown in Docs. */
function notesList(): HTMLElement[] {
  if (!S.notes.length) return [];
  const key = "qn-companion";
  const open = isOpen(key);
  const withAction = S.counts.objects > 0;
  return [
    listHeading({ id: key + "-toggle", text: `Quick notes (${S.notes.length})`, open, controls: key, onToggle: () => toggleOpen(key) }),
    open
      ? h(
          "ul",
          { class: "notes", id: key },
          ...S.notes.map((n) =>
            noteCard({
              id: n.id,
              when: noteTime(n.createdAt),
              text: n.text,
              annotated: !!n.annotated,
              onDelete: () => confirmDeleteNote(n),
              action: withAction ? secondaryBtn("Add as annotation", { id: "add-" + n.id, onClick: () => ((S.notePending = n.id), annotate(n.text)) }) : undefined,
            }),
          ),
        )
      : null,
  ].filter((x) => x !== null) as HTMLElement[];
}

// ---------- 23 / 24 / 25 settings ----------
function openSettings() {
  resetSettingsDrafts();
  go("settings");
}

function resetSettingsDrafts() {
  S.set = { link: repoLink(S.file.owner, S.file.repo), branch: S.file.branch, folder: S.file.docsFolder, linkError: "" };
}

function vSettings() {
  return h("div", { class: "screen" }, tabs("settings", switchTab), h("main", { class: "screen-body settings" }, ...settingsBody()));
}

function settingsBody(): Node[] {
  return [heading(1, "Settings"), ...settingsSections()];
}

function settingsSections(): Node[] {
  if (isLocal())
    return [
      banner(
        { kind: "info", title: "Local mode", body: "Docs are not synced. Download them as .md files when you need them.", link: { label: "Set up GitHub", action: "setupGitHub" } },
        onBannerAction,
      ),
      openSource(),
    ];
  return [fileSection(), tokenSection(), advancedSection(), openSource()];
}

const savedMark = (id: string) => (S.saved === id ? h("span", { class: "saved", "aria-hidden": "true" }, icon("check", 14, 2), "Saved") : null);

function flashSaved(id: string) {
  S.saved = id;
  announce("Saved");
  setTimeout(() => {
    if (S.saved !== id) return;
    S.saved = "";
    render();
  }, 2000);
}

/** Blur re-renders after focus has moved on, so the new focus target is restored. */
const renderSoon = () => setTimeout(render);

function commitLink(v: string) {
  const parsed = parseRepoLink(v);
  S.set.link = v;
  if (!parsed) {
    // Required and must be a repo link: keep the last valid value, don't save.
    const msg = "That doesn't look like a repository link. Use github.com/owner/name.";
    if (S.set.linkError !== msg) ((S.set.linkError = msg), renderSoon());
    return;
  }
  const shown = S.set.link !== repoLink(parsed.owner, parsed.repo) || !!S.set.linkError;
  S.set.linkError = "";
  S.set.link = repoLink(parsed.owner, parsed.repo);
  if (parsed.owner === S.file.owner && parsed.repo === S.file.repo) return void (shown && renderSoon());
  saveFile({ ...S.file, ...parsed });
  afterFileChange("s-link");
}

function commitBranch(v: string) {
  if (v.trim() === S.file.branch) return;
  S.set.branch = v.trim();
  saveFile({ ...S.file, branch: v.trim() });
  afterFileChange("s-branch");
}

function commitFolder(v: string) {
  const f = normalizeFolder(v); // "" = repository root
  S.set.folder = f;
  if (f === S.file.docsFolder) return void (v !== f && renderSoon());
  saveFile({ ...S.file, docsFolder: f });
  afterFileChange("s-folder");
}

function afterFileChange(id: string) {
  flashSaved(id);
  renderSoon();
  void checkFileAccess();
  startBuild("status");
}

/** Q3: the same check as Test connection, in the background, after a shared setting changed. Q2: a missing branch. */
async function checkFileAccess(): Promise<void> {
  S.fileBanners = [];
  S.branchNew = false;
  if (!S.user.token) return;
  const { owner, repo, branch } = S.file;
  const c = client({ owner, repo, token: S.user.token });
  try {
    const info = await c.checkRepo();
    if (info.archived) S.fileBanners = [{ ...archivedBanner, link: { label: "Open GitHub", href: `https://github.com/${owner}/${repo}` } }];
    if (branch && !(await c.branchExists(branch))) S.branchNew = true;
    noteExpiry(c.tokenExpires);
  } catch (e) {
    if (e instanceof GitHubError && e.kind === "auth") S.tokenValid = false;
    S.fileBanners = [errorBanner(e)];
  }
  if (S.route === "settings") render();
}

function fileSection(): Node {
  return h(
    "section",
    { class: "section", "aria-labelledby": "sec-file" },
    sectionHeading("This file", "sec-file"),
    h("p", { class: "lead section-lead" }, "Saved in the Figma file. Changes apply to everyone who opens it."),
    field({ id: "s-link", label: "Repository link", required: true, value: S.set.link, error: S.set.linkError, after: savedMark("s-link"), onInput: (v) => (S.set.link = v), onCommit: commitLink }),
    field({
      id: "s-branch",
      label: "Branch",
      optional: true,
      value: S.set.branch,
      help: "Empty saves to the repository’s default branch.",
      after: savedMark("s-branch"),
      onInput: (v) => (S.set.branch = v),
      onCommit: commitBranch,
    }),
    S.branchNew ? banner({ kind: "info", title: "Branch will be created", body: `${S.file.branch} does not exist yet. It is created on your first sync.` }, onBannerAction) : null,
    field({
      id: "s-folder",
      label: "Folder",
      optional: true,
      value: S.set.folder,
      help: "Empty saves straight into the repository, without a folder.",
      after: savedMark("s-folder"),
      onInput: (v) => (S.set.folder = v),
      onCommit: commitFolder,
    }),
    ...S.fileBanners.map((b) => banner(b, onBannerAction)),
  );
}

function openTokenEdit() {
  if (S.route !== "settings") resetSettingsDrafts();
  S.route = "settings";
  S.tokenEdit = true;
  S.newToken = "";
  S.tokenTest = "untested";
  S.tokenBanner = null;
  render();
  document.getElementById("tok-new")?.focus();
}

function closeTokenEdit() {
  S.tokenEdit = false;
  S.newToken = "";
  S.tokenBanner = null;
  render();
  document.getElementById("tok-replace")?.focus();
}

/** Test the new token against the effective repository; store it only if it works. */
async function saveAndTestToken() {
  S.tokenTest = "testing";
  S.tokenBanner = null;
  render();
  const c = client({ owner: eff().owner, repo: eff().repo, token: S.newToken });
  try {
    const info = await c.checkRepo();
    S.defaultBranch = info.defaultBranch;
    S.defaultBranchOf = `${eff().owner}/${eff().repo}`;
    S.tokenExpires = c.tokenExpires;
    S.tokenValid = true;
    saveUser({ token: S.newToken.trim(), tokenExpires: c.tokenExpires?.toISOString() ?? "" });
    S.tokenTest = "ok";
    announce("Token saved");
    if (S.route === "fileSetUp") {
      S.notice = { kind: "success", title: "Token saved", body: "Stored on this computer only." };
      go("home");
    } else closeTokenEdit();
    startBuild("status");
  } catch (e) {
    S.tokenTest = "error";
    S.tokenBanner = errorBanner(e);
    render();
  }
}

function tokenSection(): Node {
  const t = S.user.token;
  const editing = S.tokenEdit || !t;
  const exp = S.tokenExpires;
  const days = exp ? daysUntil(exp) : undefined;
  const status =
    S.tokenValid === false
      ? statusLabel("error", "Not accepted")
      : days !== undefined && days <= 7
        ? statusLabel("warning", days === 0 ? "Expired" : "Expires soon")
        : t && S.tokenValid
          ? statusLabel("success", "Valid")
          : null;
  const testing = S.tokenTest === "testing";
  const how = extLink("How do I create a token?", LINKS.guideToken, true);
  const body: Node[] = [];
  if (editing) {
    const test = primaryBtn(testing ? "Testing…" : "Test token", { md: true, busy: testing, disabled: !S.newToken.trim(), onClick: () => void saveAndTestToken() });
    body.push(
      field({
        id: "tok-new",
        label: "New fine-grained token",
        type: "password",
        required: true,
        value: S.newToken,
        placeholder: "github_pat_…",
        help: `Needs Contents: Read and write on ${eff().owner}/${eff().repo}.`,
        onInput: (v) => ((S.newToken = v), setDisabled(test, !v.trim())),
      }),
      h("div", { class: "token-row" }, how, h("div", { class: "btn-row" }, t ? secondaryBtn("Cancel", { md: true, onClick: closeTokenEdit }) : null, test)),
    );
    if (S.tokenBanner) body.push(banner(S.tokenBanner, onBannerAction));
  } else {
    const last = t.slice(-4);
    body.push(
      h("div", { class: "token-mask", role: "img", "aria-label": `Token ending in ${last}` }, h("span", { class: "dots", "aria-hidden": "true" }, "•".repeat(80)), h("span", { class: "last", "aria-hidden": "true" }, last)),
      h("div", { class: "token-row" }, how, secondaryBtn("Replace token", { id: "tok-replace", md: true, iconBefore: "key", onClick: openTokenEdit })),
    );
    if (S.tokenValid === false) body.push(banner(errorBanner(new GitHubError("", "auth")), onBannerAction));
    else {
      const eb = expiryBanner(exp);
      if (eb) body.push(banner({ ...eb, link: { label: "Replace token", action: "replaceToken" } }, onBannerAction));
    }
  }
  const cardEl = h(
    "div",
    { class: "card token-card" },
    h("div", { class: "token-row" }, h("span", { class: "small" }, days !== undefined ? `Expires in ${days} days` : ""), status),
    ...body,
  );
  if (editing && t) cardEl.onkeydown = (e: KeyboardEvent) => e.key === "Escape" && (e.preventDefault(), closeTokenEdit());
  return h("section", { class: "section", "aria-labelledby": "sec-token" }, sectionHeading("Access token", "sec-token"),
    h("p", { class: "lead section-lead" }, "This plugin needs an access token to reach your repository. It is stored on this computer only."),
    cardEl,
  );
}

const ovSaved = () => ({ repo: S.user.repoOverride, branch: S.user.branchOverride, folder: S.user.folderOverride });
const ovDirty = () => {
  const a = ovSaved();
  return S.ov.repo.trim() !== a.repo || S.ov.branch.trim() !== a.branch || normalizeFolder(S.ov.folder) !== a.folder;
};

function toggleOverrides() {
  S.ovOpen = !S.ovOpen;
  if (S.ovOpen) {
    S.ov = ovSaved();
    S.ovError = "";
  }
  render();
}

function saveOverrides() {
  const repo = S.ov.repo.trim();
  const parsed = repo ? parseRepoLink(repo) : null;
  if (repo && !parsed) {
    S.ovError = "That doesn't look like a repository link. Use github.com/owner/name.";
    render();
    document.getElementById("ov-repo")?.focus();
    return;
  }
  S.ovError = "";
  S.ov = { repo: parsed ? `${parsed.owner}/${parsed.repo}` : "", branch: S.ov.branch.trim(), folder: normalizeFolder(S.ov.folder) };
  saveUser({ repoOverride: S.ov.repo, branchOverride: S.ov.branch, folderOverride: S.ov.folder });
  flashSaved("ov-save");
  render();
  startBuild("status");
}

function advancedSection(): Node {
  const panel: Node[] = [];
  if (S.ovOpen) {
    const save = primaryBtn("Save overrides", { id: "ov-save", md: true, disabled: !ovDirty(), onClick: saveOverrides });
    const changed = (k: "repo" | "branch" | "folder") => (v: string) => ((S.ov[k] = v), setDisabled(save, !ovDirty()));
    const fromFile = (v: string) => `${v} (from file)`;
    panel.push(
      h(
        "div",
        { class: "disclosure-panel", id: "ov-panel" },
        h(
          "p",
          { class: "lead" },
          "Overrides replace the file settings for you only. You save to your own repository, branch or folder, and your team keeps saving to the file settings. Leave a field empty to use the file setting.",
        ),
        field({ id: "ov-repo", label: "Repository link", optional: true, value: S.ov.repo, error: S.ovError, placeholder: fromFile(`${S.file.owner}/${S.file.repo}`), onInput: changed("repo") }),
        field({ id: "ov-branch", label: "Branch", optional: true, value: S.ov.branch, placeholder: fromFile(S.file.branch || S.defaultBranch || "default branch"), onInput: changed("branch") }),
        field({ id: "ov-folder", label: "Folder", optional: true, value: S.ov.folder, placeholder: fromFile(S.file.docsFolder || "repository root"), onInput: changed("folder") }),
        h("div", { class: "token-row" }, h("span", {}, savedMark("ov-save")), save),
      ),
    );
  }
  return h(
    "section",
    { class: "section adv", "aria-labelledby": "sec-adv" },
    sectionHeading("Advanced", "sec-adv"),
    h(
      "div",
      { class: "disclosure" },
      h(
        "button",
        { type: "button", id: "ov-toggle", class: "disclosure-row", "aria-expanded": String(S.ovOpen), "aria-controls": "ov-panel", onclick: toggleOverrides },
        "Personal overrides",
        icon(S.ovOpen ? "chevronUp" : "chevronDown", 16, 1.8),
      ),
      ...panel,
    ),
  );
}

/** End of the Settings page; the link goes to the plugin's own code (LINKS.source). */
function openSource() {
  return h("div", { class: "oss" }, icon("github", 16, 1.7), h("span", { class: "small" }, "This plugin is open source. Want to help?"), extLink("View on GitHub", LINKS.source, true));
}

// ---------- 15 file already set up ----------
function vFileSetUp() {
  const testing = S.tokenTest === "testing";
  const p = guardedPrimary("Save and test token", () => [S.newToken], () => void saveAndTestToken(), { busy: testing });
  const repo = `${S.file.owner}/${S.file.repo}`;
  return h(
    "div",
    { class: "screen" },
    h("div", { class: "tabs-hdr" }, heading(1, "This file is set up")),
    h(
      "main",
      { class: "screen-body" },
      h("p", { class: "lead" }, "Someone already connected this file to GitHub. Your token is personal and stays on this computer, so add yours to start syncing."),
      h(
        "div",
        { class: "card" },
        h("div", { class: "card-head" }, h("span", { class: "label" }, "Saved in this file"), tag("Shared")),
        kv("Repository", repo),
        kv("Branch", S.file.branch || "default"),
        kv("Folder", S.file.docsFolder ? S.file.docsFolder + "/" : "/"),
      ),
      h("div", { class: "card-head" }, h("span", { class: "label" }, "Your token"), S.user.token ? statusWord("done", "On this computer") : statusWord("muted", "Not on this computer")),
      field({
        id: "fs-token",
        label: "Fine-grained token",
        type: "password",
        required: true,
        value: S.newToken,
        placeholder: "github_pat_…",
        help: `Needs Contents: Read and write on ${repo}.`,
        onInput: (v) => {
          S.newToken = v;
          p.update();
        },
      }),
      extLink("How do I create a token?", LINKS.guideToken),
      S.tokenBanner ? banner(S.tokenBanner, onBannerAction) : null,
      banner({ kind: "info", title: "Already have a token?", body: "Add this repository to it on GitHub instead of creating a new one." }, onBannerAction),
    ),
    h(
      "footer",
      { class: "screen-footer" },
      footerRow(
        backBtn(() => {
          go("home");
          startBuild("status");
        }, "Skip for now"),
        p.b,
      ),
    ),
  );
}

const VIEWS: Record<Route, () => Node> = {
  loading: () => h("div", { class: "screen" }),
  splash: vSplash,
  choice: vChoice,
  need: vNeed,
  account: vAccount,
  repo: vRepo,
  token: vToken,
  connect: vConnect,
  branch: vBranch,
  saved: vSaved,
  home: vHome,
  companion: vCompanion,
  settings: vSettings,
  fileSetUp: vFileSetUp,
  docForm: vDocForm,
};

// ---------- sync side ----------
function desired(): SyncDoc[] {
  return S.built.map((b) => {
    const files: Record<string, string> = {};
    const bytes: Record<string, Uint8Array> = {};
    for (const f of b.files) {
      files[f.path] = f.sha;
      bytes[f.path] = f.bytes;
    }
    return { docId: b.docId, path: b.path, nodeId: b.nodeId, files, bytes };
  });
}

function recomputeDiff(): void {
  S.diff = null;
  if (!S.built.length && !S.remote) return;
  if (!canSync()) return; // without GitHub there is nothing to compare against
  try {
    S.diff = computeDiff({
      docs: desired(),
      manifest: S.remote?.manifest ?? emptyManifest(),
      remote: S.remote?.remote ?? {},
      overwrite: S.overwrite,
      confirmDeletes: false,
      fileKey: S.fileKey,
      fileId: S.fileId,
    });
  } catch (e) {
    S.notice = errorBanner(e);
  }
}

async function fetchRemote(): Promise<void> {
  S.remote = null;
  S.remoteBanner = null;
  S.branchMissing = false;
  if (!canSync()) return;
  const { owner, repo } = eff();
  try {
    if (!S.defaultBranch || S.defaultBranchOf !== `${owner}/${repo}`) {
      S.defaultBranch = "";
      const info = await client({ owner, repo, token: S.user.token }).checkRepo({ write: false });
      S.defaultBranch = info.defaultBranch;
      S.defaultBranchOf = `${owner}/${repo}`;
      if (info.archived) S.remoteBanner = { ...archivedBanner, link: { label: "Open GitHub", href: `https://github.com/${owner}/${repo}` } };
    }
    const c = fileClient();
    if (eff().branch && !(await c.branchExists(eff().branch))) {
      S.branchMissing = true;
    } else {
      S.remote = await loadRemoteState(c, eff().docsFolder);
    }
    noteExpiry(c.tokenExpires);
    S.tokenValid = true;
  } catch (e) {
    if (e instanceof GitHubError && e.kind === "auth") S.tokenValid = false;
    S.remoteBanner = errorBanner(e);
  }
}

function startBuild(why: "status" | "sync" | "zip"): void {
  if (S.busy) return;
  pending = why;
  S.syncing = why === "sync";
  S.busy = why === "zip" ? "Preparing zip…" : "Converting docs…";
  S.refreshing = why === "status";
  if (why !== "status") S.notice = null;
  render();
  send({ type: "build", docsFolder: eff().docsFolder });
}

function refresh() {
  S.notice = null;
  send({ type: "listDocs" });
  startBuild("status");
}

async function onBuilt(docs: BuiltPayload[], fileKey: string | undefined): Promise<void> {
  S.built = docs;
  S.fileKey = fileKey;
  const why = pending;
  pending = null;
  try {
    if (why === "zip") return await downloadZip();
    if (why === "sync") return await doSync();
    if (canSync()) {
      S.busy = "Checking GitHub…";
      render();
      await fetchRemote();
    }
    recomputeDiff();
  } catch (e) {
    S.notice = errorBanner(e);
  } finally {
    S.busy = "";
    S.syncing = false;
    S.refreshing = false;
    render();
  }
}

function trySync(): void {
  if (S.docs.some((d) => d.duplicate)) {
    S.notice = { kind: "error", title: "Duplicate frames", body: "Some frames have the same doc ID. Assign them new IDs, then sync again." };
    return render();
  }
  startBuild("sync");
}

async function doSync(): Promise<void> {
  const docs = desired();
  const progress = (t: string) => {
    S.busy = t;
    render();
  };
  const c = fileClient();
  const folder = eff().docsFolder;
  S.syncErrors.clear();
  try {
    if (eff().branch && !(await c.branchExists(eff().branch))) {
      progress("Creating branch…");
      if (!S.defaultBranch) S.defaultBranch = (await c.checkRepo({ write: false })).defaultBranch;
      await c.createBranch(S.defaultBranch);
    }
    let outcome = await runSync({ client: c, docsFolder: folder, docs, overwrite: S.overwrite, fileKey: S.fileKey, fileId: S.fileId, deletes: "ask", onProgress: progress });
    if (outcome.kind === "needs-confirmation") {
      const files = outcome.diff.pendingDeletes.map((d) => d.path);
      const choice = await confirmDeletes(files);
      if (choice === "cancel") {
        S.notice = { kind: "info", title: "Sync cancelled", body: "Nothing was changed." };
        await fetchRemote();
        recomputeDiff();
        return;
      }
      outcome = await runSync({ client: c, docsFolder: folder, docs, overwrite: S.overwrite, fileKey: S.fileKey, fileId: S.fileId, deletes: choice, onProgress: progress });
    }
    const skipped = outcome.diff.docs.filter((d) => d.status === "conflict").length;
    const skippedNote = skipped ? ` ${plural(skipped, "doc")} with GitHub edits ${skipped === 1 ? "was" : "were"} skipped.` : "";
    if (outcome.kind === "committed") {
      const docsDone = outcome.diff.docs.filter((d) => d.status === "new" || d.status === "changed").length;
      const title = docsDone ? `${plural(docsDone, "doc")} synced` : `${plural(outcome.diff.counts.removed, "file")} removed`;
      S.notice = { kind: "success", title, body: `Saved to ${syncBranch()} just now.${skippedNote}`, link: { label: "View on GitHub", href: outcome.commit.url } };
      S.overwrite.clear();
    } else if (outcome.kind === "up-to-date") {
      S.notice = { kind: "success", title: "Up to date", body: `Nothing to sync. No commit was made.${skippedNote}` };
    }
  } catch (e) {
    S.notice = errorBanner(e);
    // One commit for all docs, so a failure hits every doc that had something to write.
    const pendingIds = S.diff ? S.diff.docs.filter((d) => d.status === "new" || d.status === "changed").map((d) => d.docId) : docs.map((d) => d.docId);
    for (const id of pendingIds) S.syncErrors.set(id, S.notice);
  }
  progress("Refreshing status…");
  await fetchRemote();
  recomputeDiff();
}

function confirmDeletes(files: string[]): Promise<"cancel" | "no" | "yes"> {
  return new Promise((resolve) =>
    dialog(
      {
        kind: "warning",
        title: `${plural(files.length, "file")} will be deleted`,
        body: h("div", {}, h("p", {}, "Their frames no longer exist. You confirm before sync removes them."), h("ul", { class: "files" }, ...files.map((p) => h("li", {}, p)))),
      },
      [
        { label: "Cancel sync", onClick: () => resolve("cancel") },
        { label: "Keep files", onClick: () => resolve("no") },
        { label: `Delete ${plural(files.length, "file")}`, primary: true, onClick: () => resolve("yes") },
      ],
    ),
  );
}

function confirmOverwrite(d: DocInfo, files: string[]): Promise<void> {
  return new Promise((resolve) =>
    dialog(
      {
        kind: "warning",
        title: "Overwrite GitHub edits?",
        body: h("div", {}, h("p", {}, `On the next sync, Figma’s version of “${d.name}” replaces these files:`), h("ul", { class: "files" }, ...files.map((p) => h("li", {}, p)))),
      },
      [
        { label: "Cancel", onClick: () => resolve() },
        {
          label: "Overwrite on next sync",
          primary: true,
          onClick: () => {
            S.overwrite.add(d.docId);
            recomputeDiff();
            render();
            resolve();
          },
        },
      ],
    ),
  );
}

async function downloadZip(): Promise<void> {
  const entries: Record<string, Uint8Array> = {};
  for (const b of S.built) for (const f of b.files) entries[f.path] = f.bytes;
  if (!Object.keys(entries).length) {
    S.notice = { kind: "info", title: "Nothing to download", body: "Mark a frame as a doc first." };
    return;
  }
  const zip = zipSync(entries, { level: 6 });
  const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: "application/zip" }));
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // after the download has started
  const a = h("a", { href: url, download: "spud-docs.zip" });
  document.body.append(a);
  a.click();
  a.remove();
  const md = S.built.length;
  S.notice = { kind: "success", title: "Download ready", body: `Your .zip with ${plural(md, "Markdown file")} is ready.` };
}

// ---------- wiring ----------
let initialDocs = true;
window.onmessage = (ev: MessageEvent) => {
  const m = ev.data?.pluginMessage as MainToUI | undefined;
  if (!m) return;
  switch (m.type) {
    case "config":
      S.file = { ...DEFAULT_FILE_CONFIG, ...m.file };
      S.user = { ...DEFAULT_USER_CONFIG, ...m.user };
      S.fileId = m.fileId;
      S.tokenExpires = S.user.tokenExpires ? new Date(S.user.tokenExpires) : undefined;
      resetSettingsDrafts();
      return entryCheck();
    case "docs": {
      S.docs = m.docs;
      if (initialDocs) initialDocs = false;
      else if (!S.busy && (S.route === "home" || S.route === "settings" || S.route === "docForm")) {
        const sig = (xs: { docId: string; relPath: string }[]) => xs.map((x) => x.docId + "|" + x.relPath).sort().join(",");
        if (sig(S.docs.filter((d) => !d.duplicate)) !== sig(S.built)) startBuild("status");
        else recomputeDiff();
      }
      if (S.route === "home") render();
      return;
    }
    case "selection":
      S.selection = m.selection;
      S.counts = m.counts;
      if (S.route === "home" || S.route === "companion") render();
      return;
    case "companion":
      S.prefs = { ...DEFAULT_COMPANION_PREFS, ...m.prefs };
      S.notes = m.notes;
      if (S.route === "home" || S.route === "companion") render();
      return;
    case "announce":
      if (S.annPending) {
        S.annPending = false;
        S.ann = { ...S.ann, title: "", text: "" }; // the colour stays (§4.2)
      }
      if (S.notePending) {
        S.notes = S.notes.map((n) => (n.id === S.notePending ? { ...n, annotated: true } : n));
        S.notePending = "";
        send({ type: "saveNotes", notes: S.notes });
      }
      if (m.note) S.flowNote = m.text;
      announce(m.text);
      if (S.route === "companion") render();
      return;
    case "progress":
      S.busy = m.text;
      if (S.route === "home") render();
      return;
    case "built":
      void onBuilt(m.docs, m.fileKey);
      return;
    case "error":
      S.annPending = false;
      S.notePending = "";
      if (m.build) {
        S.busy = "";
        S.syncing = false;
        S.refreshing = false;
        pending = null;
      }
      S.notice = { kind: "error", title: "Something went wrong", body: m.message };
      if (S.route === "home" || S.route === "companion") render();
      return;
  }
};

render();
send({ type: "init" });

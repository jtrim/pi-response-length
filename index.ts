/**
 * Response length — append a length instruction to each user message.
 *
 * The instruction is injected by a `before_agent_start` handler as a hidden
 * custom message (`display: false`). Pi stores it immediately after the user
 * message and sends it to the model, so the instruction follows the prompt
 * without showing up in the transcript. The system prompt is left alone.
 *
 * State is per-session. Every extension factory owns one `mode` value, and the
 * value is rebuilt from the active branch on `session_start` and `session_tree`,
 * so resuming or navigating a session restores the setting recorded in that
 * branch. A session with no recorded choice, including every new session, starts
 * off and appends nothing.
 */

import type {
  BeforeAgentStartEvent,
  ExtensionAPI,
  ExtensionCommandContext,
  ExtensionContext,
  SessionStartEvent,
  SessionTreeEvent,
} from "@earendil-works/pi-coding-agent";

/** Custom entry type used to record the setting in the session transcript. */
const ENTRY_TYPE = "response-length";

/** Custom message type for the injected, hidden instruction. */
const MESSAGE_TYPE = "response-length-instruction";

/** Footer status key; also namespaces the status line from other extensions. */
const STATUS_KEY = "response-length";

const BUBBLE = "💬";

const MODES = [
  { id: "2sentences", label: "2 sentences", instruction: "Respond in 2 sentences or less." },
  { id: "5sentences", label: "5 sentences", instruction: "Respond in 5 sentences or less." },
  { id: "paragraph", label: "1 paragraph", instruction: "Respond in a single paragraph." },
  { id: "off", label: "off", instruction: undefined },
] as const;

type ModeId = (typeof MODES)[number]["id"];

const DEFAULT_MODE: ModeId = "off";

const isModeId = (value: unknown): value is ModeId =>
  typeof value === "string" && MODES.some((mode) => mode.id === value);

const instructionFor = (id: ModeId): string | undefined =>
  MODES.find((mode) => mode.id === id)?.instruction;

const labelFor = (id: ModeId): string => MODES.find((mode) => mode.id === id)?.label ?? id;

export default function (pi: ExtensionAPI) {
  let mode: ModeId = DEFAULT_MODE;

  const renderStatus = (ctx: ExtensionContext) => {
    if (mode === DEFAULT_MODE) {
      // Off is the default, so an idle footer does not need the badge.
      ctx.ui.setStatus(STATUS_KEY, undefined);
      return;
    }
    ctx.ui.setStatus(STATUS_KEY, `${BUBBLE} ${ctx.ui.theme.fg("accent", labelFor(mode))}`);
  };

  /** Rebuild the setting from the active branch, which honours /tree navigation. */
  const reconstruct = (ctx: ExtensionContext) => {
    mode = DEFAULT_MODE;
    for (const entry of ctx.sessionManager.getBranch()) {
      if (entry.type !== "custom" || entry.customType !== ENTRY_TYPE) continue;
      const recorded = (entry.data as { mode?: unknown } | undefined)?.mode;
      if (isModeId(recorded)) mode = recorded;
    }
    renderStatus(ctx);
  };

  const setMode = (next: ModeId, ctx: ExtensionContext) => {
    mode = next;
    pi.appendEntry(ENTRY_TYPE, { mode });
    renderStatus(ctx);
  };

  pi.on("session_start", async (_event: SessionStartEvent, ctx: ExtensionContext) =>
    reconstruct(ctx),
  );
  pi.on("session_tree", async (_event: SessionTreeEvent, ctx: ExtensionContext) =>
    reconstruct(ctx),
  );

  // Injected as a hidden custom message so it lands right after the user message
  // for the model without being rendered in the transcript.
  pi.on("before_agent_start", async (event: BeforeAgentStartEvent) => {
    if (event.messageType !== "user") return;
    const instruction = instructionFor(mode);
    if (!instruction) return;
    return {
      message: {
        customType: MESSAGE_TYPE,
        content: instruction,
        display: false,
      },
    };
  });

  // alt+l: a single modifier and a single key, free in Pi's defaults and in the
  // user's Emacs configuration. Pi's KeyId has no chord syntax, so a two-key
  // chord is not expressible.
  pi.registerShortcut("alt+l", {
    description: "Cycle response length",
    handler: async (ctx: ExtensionContext) => {
      const index = MODES.findIndex((candidate) => candidate.id === mode);
      const next = MODES[(index + 1) % MODES.length]!.id;
      setMode(next, ctx);
      ctx.ui.notify(
        next === DEFAULT_MODE ? "Response length: off" : `Response length: ${labelFor(next)}`,
        "info",
      );
    },
  });

  pi.registerCommand("response-length", {
    description: "Set response length: 2sentences | 5sentences | paragraph | off",
    getArgumentCompletions: (prefix: string) => {
      const items = MODES.map((candidate) => ({
        value: candidate.id,
        label: candidate.id,
        description: candidate.instruction ?? "Append nothing",
      }));
      const filtered = items.filter((item) => item.value.startsWith(prefix));
      return filtered.length > 0 ? filtered : null;
    },
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const requested = args.trim().toLowerCase();
      if (!requested) {
        ctx.ui.notify(`Response length: ${labelFor(mode)}`, "info");
        return;
      }
      if (!isModeId(requested)) {
        ctx.ui.notify(`Unknown setting "${requested}". Use one of: ${MODES.map((m) => m.id).join(", ")}`, "warning");
        return;
      }
      setMode(requested, ctx);
      ctx.ui.notify(
        requested === DEFAULT_MODE ? "Response length: off" : `Response length: ${labelFor(requested)}`,
        "info",
      );
    },
  });
}

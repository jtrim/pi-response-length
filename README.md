# pi-response-length

A Pi extension that appends a response-length instruction to the end of every
user message, so the model is told how long to be immediately before it
answers. The setting is held per session: changing it in one session has no
effect on any other, and a new session always starts with the extension off.

## Settings

| Value | Appended to the user message |
| --- | --- |
| `off` | Nothing. This is the default for every new session. |
| `2sentences` | `Respond in 2 sentences or less.` |
| `5sentences` | `Respond in 5 sentences or less.` |
| `paragraph` | `Respond in a single paragraph.` |

The instruction is appended on its own paragraph after the user's text. An
empty message becomes the instruction alone.

## Usage

- **Keyboard shortcut:** `alt+l` cycles off → 2 sentences → 5 sentences →
  one paragraph → off. The binding is free in Pi's default keymap; rebind it in
  `keybindings.json` if it collides with something in your terminal. Pi's key
  identifiers are a single modifier plus a single key, so a two-key chord cannot
  be bound.
- **Command:** `/response-length` reports the current setting, and
  `/response-length <value>` sets it directly. The argument completes against
  the four values above.
- **Status line:** while the extension is active, the footer shows a chat bubble
  followed by the current length, for example `💬 5 sentences`. Nothing is shown
  when the extension is off, because off is the default state.

## Behaviour notes

The instruction is added by an `input` handler, which runs after Pi has resolved
extension commands and before skill and template expansion. Appending there
means the instruction travels with the user message itself: it is part of the
prompt the model answers, it stays visible in the transcript, and the system
prompt is not modified.

The chosen value is recorded as a custom session entry and is never sent to the
model. The value is rebuilt from the active branch whenever a session starts or
the tree is navigated, so resuming, forking, and `/tree` navigation each restore
the setting that belongs to that branch. A branch with no recorded value is off.

## Install

Clone the repository and point Pi at it, or copy the directory into an
auto-discovered location:

```sh
git clone git@github.com:jtrim/pi-response-length.git
mkdir -p ~/.pi/agent/extensions
ln -s "$(pwd)/pi-response-length" ~/.pi/agent/extensions/pi-response-length
```

Pi discovers `~/.pi/agent/extensions/*/package.json` with a `pi.extensions`
field, and `/reload` picks up changes without restarting the session.

To load it for a single invocation instead:

```sh
pi -e /path/to/pi-response-length/index.ts
```

## Requirements

The extension depends only on the host-provided
`@earendil-works/pi-coding-agent` types. It has no installed dependencies and
needs no build step.

# Grok in Editor

Open the [Grok Build](https://x.ai/build) TUI as a normal editor tab — next to your files, not in the bottom panel. Fix, explain, or improve code from the command palette, the editor context menu, or the lightbulb. The activity bar lists the Grok sessions for the folders open in this window.

This extension is unofficial and free. It launches the Grok CLI you already have installed; it does not ship a model or an API key.

## Install

1. In VS Code, open **Extensions** (`⌘⇧X` / `Ctrl+Shift+X`).
2. Search for **Grok in Editor**.
3. Install **Grok in Editor** by Thijs Simonis.

Requires [Visual Studio Code](https://code.visualstudio.com/) 1.90 or later (or a compatible editor).

## Requirements

Install the Grok CLI on your machine:

```bash
curl -fsSL https://x.ai/cli/install.sh | bash
```

If VS Code was launched from the Dock or Finder and cannot see `grok`, either add `~/.grok/bin` to your GUI `PATH` or set **Grok: Cli Path** (`grok.cliPath`) to the absolute binary, for example `/Users/you/.grok/bin/grok`.

## Usage

| Command                  | What it does                                                                                                                           |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| **Grok: Open in Editor** | Opens Grok as an editor tab and starts the TUI. A second run opens another Grok tab.                                                   |
| **Grok sessions**        | Activity bar icon for this workspace. A green dot is a session that is still running. Click a row to resume it in an editor tab. If that session is already open, the click switches to its tab. The trash icon removes a session after you confirm. A running session has to be closed first. |
| **Grok: Fix Code**       | Saves, then opens a new Grok tab asked to fix the current file, any squiggles, and the selected (or nearby) code.                      |
| **Grok: Explain Code**   | Same, but asks Grok to explain the selected (or nearby) code.                                                                          |
| **Grok: Improve Code**   | Same, but asks Grok to improve the selected (or nearby) code.                                                                          |
| **Grok: Add to Context** | Types `@file:line` (cursor) or `@file:start-end` (selection) into an existing Grok tab without sending it. Opens a tab if none exists. |
| **Grok: Generate Commit Message** | Writes a commit message into the Source Control box. It uses the staged diff when there is one, otherwise the working tree, and it follows the recent commit subjects. |

Also available from:

- The editor title bar (**Open in Editor**)
- The Grok icon on the Source Control commit message field, and in the Source Control toolbar
- Right-click → **Grok** (Fix, Explain, Improve, Add to Context)
- The lightbulb / **Quick Fix** (`⌘.` / `Ctrl+.`) — **Fix with Grok** when the file has squiggles; **Explain with Grok** and **Improve with Grok** when it does not. None of these are marked preferred, so the language server’s own fixes stay first.

## Settings

A setting left at its default is not passed on the command line. The Grok CLI then uses its own config. `grok.commitEffort` is the exception: its default `low` is passed. Set it to `default` to omit `--effort`.

`grok.model` and `grok.effort` apply to a new Grok tab. `grok.commitModel` and `grok.commitEffort` apply only to **Generate Commit Message**.

| Setting                 | Default     | Meaning                                                                                                                                          |
| ----------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `grok.cliPath`          | `""`        | Absolute path to the `grok` binary. Empty means: `PATH`, then `~/.grok/bin/grok`.                                                                |
| `grok.fixViewColumn`    | `"active"`  | `"active"` keeps the Fix tab in the same group; `"beside"` splits. This is a VS Code layout choice, not a CLI flag.                              |
| `grok.model`            | `""`        | Model id for a new Grok tab, passed as `--model`. Empty is not passed.                                                                          |
| `grok.effort`           | `"default"` | Reasoning effort for a new Grok tab, passed as `--effort`. Accepted values are `low`, `medium`, `high`, and `xhigh`. `default` is not passed.   |
| `grok.commitModel`      | `""`        | Model id for Generate Commit Message, passed as `--model`. Empty is not passed.                                                                 |
| `grok.commitEffort`     | `"low"`     | Reasoning effort for Generate Commit Message, passed as `--effort`. `low` is passed. `default` is not passed.                                   |
| `grok.permissionMode`   | `"default"` | `acceptEdits`, `auto`, `dontAsk`, and `plan` pass `--permission-mode`. `always-approve` passes `--always-approve`. `default` is not passed.    |
| `grok.screenMode`       | `"default"` | `minimal` passes `--minimal`. `fullscreen` passes `--fullscreen`. `default` is not passed.                                                       |
| `grok.rules`            | `""`        | Extra rules, passed as one `--rules` argument. Empty is not passed.                                                                             |
| `grok.sandbox`          | `""`        | Sandbox profile, passed as `--sandbox`. Built-ins are `workspace`, `read-only`, `strict`, `devbox`, and `off`. Empty is not passed.             |
| `grok.disableWebSearch` | `false`     | `true` passes `--disable-web-search`. `false` is not passed.                                                                                    |
| `grok.noSubagents`      | `false`     | `true` passes `--no-subagents`. `false` is not passed.                                                                                          |
| `grok.confirmClose`     | `"ask"`     | Ask before closing a Grok tab. `never` closes it without a warning. This is not a CLI flag.                                                     |
| `grok.extraArgs`        | `[]`        | Extra CLI args after the settings above and before the optional prompt. `-p`, `--single`, `--always-approve`, and `--yolo` are ignored.        |

## How it launches Grok

The extension starts the `grok` process in the editor area. With `grok.confirmClose` at its default `ask`, Grok runs under a parent shell that also keeps a sleep process alive. VS Code then treats the tab as busy and warns before it closes. Set `grok.confirmClose` to `never` to start Grok directly and close the tab without that warning. The warning still depends on `terminal.integrated.confirmOnKill` staying at its default `editor` (or `always`). **Open in Editor** uses no prompt. Fix, Explain, and Improve pass the prompt as a positional argument so Grok stays interactive — they do not use `grok -p`, which would run headless and exit. **Add to Context** reuses a Grok tab (or opens one) and types an `@file:lines` reference into the composer without pressing Enter, so Grok does not start a turn.

Because Grok is the process, login-shell rc files do not run. The tab also opts out of other extensions’ terminal auto-activation (Python venv `source activate`, conda, direnv, and similar) so those commands are not typed into the TUI.

## Troubleshooting

**“Grok CLI not found.”** Install the CLI with the command above, or set `grok.cliPath` to the binary.

**“Open a folder or file so Grok has a working directory.”** Open a workspace folder or a saved file first.

**“Save the file before using Grok.”** Untitled buffers must be saved before Fix / Explain / Improve.

## License

[MIT](LICENSE) © [Thijs Simonis](https://thijssimonis.nl)

There is no issue tracker. Changes go in as [pull requests](https://github.com/thijssimonis/vscode-grok-in-editor/pulls).

Developers: see [DEVELOPMENT.md](DEVELOPMENT.md).

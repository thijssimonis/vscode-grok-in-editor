# Grok in Editor

Open the [Grok Build](https://x.ai/build) TUI as an editor tab. Unofficial. Uses the Grok CLI you already have.

## Install

In **Extensions** (`⌘⇧X` / `Ctrl+Shift+X`), install **Grok in Editor** by Thijs Simonis. Needs [VS Code](https://code.visualstudio.com/) 1.90 or later.

```bash
curl -fsSL https://x.ai/cli/install.sh | bash
```

If `grok` is not found, set `grok.cliPath`.

## Commands

| Command | |
| --- | --- |
| **Grok: Open in Editor** | Open a Grok tab |
| **Grok sessions** | Resume or delete a workspace session |
| **Grok: Fix Code** | Fix the current file |
| **Grok: Explain Code** | Explain the selection |
| **Grok: Improve Code** | Improve the selection |
| **Grok: Add to Context** | Add `@file:lines`, or terminal text, unsent |
| **Grok: Fix** / **Grok: Explain** | Act on selected terminal output |
| **Grok: Generate Commit Message** | Fill the Source Control message |

Also from the editor title bar, the Source Control icon, right-click **Grok**, the terminal **Grok** menu, and the lightbulb (`⌘.` / `Ctrl+.`).

## Settings

| Setting | Default |
| --- | --- |
| `grok.cliPath` | empty |
| `grok.fixViewColumn` | `active` |
| `grok.model` | empty |
| `grok.effort` | `default` |
| `grok.commitModel` | empty |
| `grok.commitEffort` | `low` |
| `grok.commitContext` | empty |
| `grok.permissionMode` | `default` |
| `grok.screenMode` | `default` |
| `grok.rules` | empty |
| `grok.sandbox` | empty |
| `grok.disableWebSearch` | `false` |
| `grok.noSubagents` | `false` |
| `grok.confirmClose` | `ask` |
| `grok.extraArgs` | `[]` |

## Troubleshooting

**Grok CLI not found.** Install the CLI, or set `grok.cliPath`.

**Open a folder or file so Grok has a working directory.**

**Save the file before using Grok.**

## License

[MIT](LICENSE) © [Thijs Simonis](https://thijssimonis.nl). Changes go in as [pull requests](https://github.com/thijssimonis/vscode-grok-in-editor/pulls). Developers: [DEVELOPMENT.md](DEVELOPMENT.md).

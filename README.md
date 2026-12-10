# Grok in Editor

Open the [Grok Build](https://x.ai/build) TUI as an editor tab next to your files.

Unofficial and free. Uses the Grok CLI you already have.

## Install

1. Open **Extensions** (`⌘⇧X` / `Ctrl+Shift+X`).
2. Search for **Grok in Editor**.
3. Install **Grok in Editor** by Thijs Simonis.

Needs [VS Code](https://code.visualstudio.com/) 1.90 or later.

## Requirements

```bash
curl -fsSL https://x.ai/cli/install.sh | bash
```

If VS Code cannot find `grok`, set **Grok: Cli Path** (`grok.cliPath`) to the binary.

## Commands

| Command | |
| --- | --- |
| **Grok: Open in Editor** | Open a Grok tab |
| **Grok sessions** | Sessions for this workspace. Click to resume. Trash to remove. |
| **Grok: Fix Code** | Fix the current file |
| **Grok: Explain Code** | Explain the selection |
| **Grok: Improve Code** | Improve the selection |
| **Grok: Add to Context** | Add `@file:lines` to the Grok tab |
| **Grok: Generate Commit Message** | Fill the Source Control message |

Also from the editor title bar, the Source Control Grok icon, right-click **Grok**, and the lightbulb (`⌘.` / `Ctrl+.`).

## Settings

| Setting | Default |
| --- | --- |
| `grok.cliPath` | empty |
| `grok.fixViewColumn` | `active` |
| `grok.model` | empty |
| `grok.effort` | `default` |
| `grok.commitModel` | empty |
| `grok.commitEffort` | `low` |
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

**Open a folder or file so Grok has a working directory.** Open a folder or a saved file first.

**Save the file before using Grok.** Save the file before Fix, Explain, or Improve.

## License

[MIT](LICENSE) © [Thijs Simonis](https://thijssimonis.nl)

There is no issue tracker. Changes go in as [pull requests](https://github.com/thijssimonis/vscode-grok-in-editor/pulls).

Developers: see [DEVELOPMENT.md](DEVELOPMENT.md).

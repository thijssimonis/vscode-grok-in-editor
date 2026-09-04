import { CodeActionKind, commands, languages, type ExtensionContext } from 'vscode'
import type { ActionPayload } from './core/codeActionPlan'
import { GrokCodeActionProvider } from './vscode/codeActions'
import { openGrok, runGrokAction } from './vscode/openGrok'

export function activate(context: ExtensionContext): void {
    context.subscriptions.push(
        commands.registerCommand('grok.openInEditor', (): Promise<void> => openGrok(context, { mode: 'open' })),
        commands.registerCommand(
            'grok.fixWithGrok',
            (payload?: ActionPayload): Promise<void> => runGrokAction(context, 'fix', payload)
        ),
        commands.registerCommand(
            'grok.explainCode',
            (payload?: ActionPayload): Promise<void> => runGrokAction(context, 'explain', payload)
        ),
        commands.registerCommand(
            'grok.improveCode',
            (payload?: ActionPayload): Promise<void> => runGrokAction(context, 'improve', payload)
        ),
        languages.registerCodeActionsProvider({ scheme: 'file' }, new GrokCodeActionProvider(), {
            providedCodeActionKinds: [CodeActionKind.QuickFix],
        })
    )
}

export function deactivate(): void {}

import { CodeActionKind, commands, languages, type CancellationToken, type ExtensionContext } from 'vscode'
import type { ActionPayload } from './core/codeActionPlan'
import { GrokCodeActionProvider } from './vscode/codeActions'
import { generateCommitMessage } from './vscode/generateCommitMessage'
import { addToGrokContext, openGrok, runGrokAction } from './vscode/openGrok'

export function activate(context: ExtensionContext): void {
    context.subscriptions.push(
        commands.registerCommand('grok.openInEditor', async (): Promise<void> => {
            await openGrok(context, { mode: 'open' })
        }),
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
        commands.registerCommand('grok.addToContext', (): Promise<void> => addToGrokContext(context)),
        commands.registerCommand(
            'grok.generateCommitMessage',
            (root?: unknown, groups?: unknown, token?: CancellationToken): Promise<void> =>
                generateCommitMessage(root, groups, token)
        ),
        languages.registerCodeActionsProvider({ scheme: 'file' }, new GrokCodeActionProvider(), {
            providedCodeActionKinds: [CodeActionKind.QuickFix],
        })
    )
}

export function deactivate(): void {}

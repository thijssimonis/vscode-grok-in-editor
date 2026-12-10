import { CodeActionKind, commands, languages, type CancellationToken, type ExtensionContext, type Terminal } from 'vscode'
import type { ActionPayload } from './core/codeActionPlan'
import type { WorkspaceSession } from './core/workspaceSessions'
import { GrokCodeActionProvider } from './vscode/codeActions'
import { deleteSession } from './vscode/deleteSession'
import { generateCommitMessage } from './vscode/generateCommitMessage'
import { addTerminalToGrokContext, addToGrokContext, openGrok, runGrokAction, runTerminalAsk } from './vscode/openGrok'
import { GrokSessionProvider, sessionArgument } from './vscode/sessionView'
import { GrokSessionTabs } from './vscode/sessionTabs'

export function activate(context: ExtensionContext): void {
    const sessions: GrokSessionProvider = new GrokSessionProvider()
    const tabs: GrokSessionTabs = new GrokSessionTabs()
    context.subscriptions.push(
        sessions,
        tabs,
        commands.registerCommand('grok.openInEditor', async (): Promise<void> => {
            await openGrok(context, { mode: 'open' })
        }),
        commands.registerCommand('grok.refreshSessions', (): void => {
            sessions.refresh()
        }),
        commands.registerCommand('grok.resumeSession', async (value: unknown): Promise<void> => {
            const session: WorkspaceSession | undefined = sessionArgument(value)
            if (!session) {
                return
            }
            await tabs.showOrOpen(session.id, session.cwd, (): Promise<Terminal | undefined> =>
                openGrok(context, { mode: 'open', cwd: session.cwd, resumeSessionId: session.id })
            )
        }),
        commands.registerCommand('grok.deleteSession', async (value: unknown): Promise<void> => {
            const session: WorkspaceSession | undefined = sessionArgument(value)
            if (!session) {
                return
            }
            await deleteSession(session, (): void => {
                sessions.refresh()
            })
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
            'grok.addTerminalToContext',
            (): Promise<void> => addTerminalToGrokContext(context)
        ),
        commands.registerCommand('grok.fixTerminal', (): Promise<void> => runTerminalAsk(context, 'fix')),
        commands.registerCommand('grok.explainTerminal', (): Promise<void> => runTerminalAsk(context, 'explain')),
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

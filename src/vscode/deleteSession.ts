import { execFile } from 'node:child_process'
import { rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { window, workspace, type WorkspaceConfiguration } from 'vscode'
import { resolveGrokPath, type ResolveGrokPathResult } from '../core/resolveGrokPath'
import { planSessionDelete, type SessionDeletePlan, type WorkspaceSession } from '../core/workspaceSessions'

const INSTALL_HINT: string =
    'Install Grok with: curl -fsSL https://x.ai/cli/install.sh | bash — or set grok.cliPath to the binary.'

export async function deleteSession(session: WorkspaceSession, refresh: () => void): Promise<void> {
    if (session.running) {
        void window.showErrorMessage('Close the running session before removing it.')
        return
    }

    const plan: SessionDeletePlan | undefined = planSessionDelete({
        grokHome: path.join(homedir(), '.grok'),
        cwd: session.cwd,
        sessionId: session.id,
        folderName: session.folderName,
    })
    if (!plan) {
        void window.showErrorMessage('Could not remove that session.')
        return
    }

    const confirmed: string | undefined = await window.showWarningMessage(
        `Remove "${session.title}"? This permanently deletes the session.`,
        { modal: true },
        'Remove'
    )
    if (confirmed !== 'Remove') {
        return
    }

    const config: WorkspaceConfiguration = workspace.getConfiguration('grok')
    const resolved: ResolveGrokPathResult = resolveGrokPath({ cliPath: config.get<string>('cliPath', '') })
    if (!resolved.ok) {
        void window.showErrorMessage(`Grok CLI not found. ${INSTALL_HINT}`)
        return
    }

    const result: CommandResult = await run(resolved.path, plan.cliArgs, plan.cwd)
    if (result.code !== 0) {
        void window.showErrorMessage(failureText(result))
        return
    }

    await rm(plan.directory, { recursive: true, force: true })
    refresh()
}

type CommandResult = {
    code: number
    stdout: string
    stderr: string
}

function run(command: string, args: readonly string[], cwd: string): Promise<CommandResult> {
    return new Promise((resolve: (result: CommandResult) => void): void => {
        execFile(
            command,
            [...args],
            { cwd, timeout: 30000 },
            (error: Error | null, stdout: string | Buffer, stderr: string | Buffer): void => {
                const code: number = exitCode(error)
                resolve({ code, stdout: String(stdout), stderr: String(stderr) })
            }
        )
    })
}

function exitCode(error: Error | null): number {
    if (!error) {
        return 0
    }
    const coded: { code?: unknown } = error as { code?: unknown }
    return typeof coded.code === 'number' ? coded.code : 1
}

function failureText(result: CommandResult): string {
    const detail: string = (result.stderr || result.stdout).trim()
    return detail === '' ? 'Could not remove that session.' : detail
}

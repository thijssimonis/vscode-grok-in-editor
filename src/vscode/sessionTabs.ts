import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import path from 'node:path'
import { window, type Disposable, type Terminal } from 'vscode'
import { openSessionTarget, parseProcessParents } from '../core/openSessionTab'
import { runningSessionPid } from '../core/workspaceSessions'

export class GrokSessionTabs implements Disposable {
    private readonly bySession: Map<string, Terminal> = new Map()
    private readonly opening: Map<string, Promise<Terminal | undefined>> = new Map()
    private readonly subscription: Disposable

    constructor() {
        this.subscription = window.onDidCloseTerminal((terminal: Terminal): void => {
            for (const [sessionId, tracked] of this.bySession) {
                if (tracked === terminal) {
                    this.bySession.delete(sessionId)
                }
            }
        })
    }

    async showOrOpen(sessionId: string, cwd: string, open: () => Promise<Terminal | undefined>): Promise<void> {
        const existing: Terminal | undefined = await this.find(sessionId, cwd)
        if (existing) {
            existing.show(false)
            return
        }
        const pending: Promise<Terminal | undefined> | undefined = this.opening.get(sessionId)
        if (pending) {
            const terminal: Terminal | undefined = await pending
            if (terminal && terminal.exitStatus === undefined) {
                terminal.show(false)
            }
            return
        }
        const created: Promise<Terminal | undefined> = open()
        this.opening.set(sessionId, created)
        try {
            const terminal: Terminal | undefined = await created
            if (terminal) {
                this.bySession.set(sessionId, terminal)
            }
        } finally {
            this.opening.delete(sessionId)
        }
    }

    dispose(): void {
        this.subscription.dispose()
    }

    private async find(sessionId: string, cwd: string): Promise<Terminal | undefined> {
        const tracked: Terminal | undefined = this.bySession.get(sessionId)
        if (tracked && tracked.exitStatus === undefined) {
            return tracked
        }
        if (tracked) {
            this.bySession.delete(sessionId)
        }
        const terminals: readonly Terminal[] = window.terminals
        const processIds: Array<number | undefined> = await Promise.all(
            terminals.map((terminal: Terminal): Promise<number | undefined> => processIdOf(terminal))
        )
        const parents: ReadonlyMap<number, number> = parseProcessParents(await processTable())
        const sessionPid: number | undefined = runningSessionPid({
            grokHome: path.join(homedir(), '.grok'),
            cwd,
            sessionId,
        })
        const key: string | undefined = openSessionTarget({
            tracked: undefined,
            sessionPid,
            terminals: terminals.map(
                (terminal: Terminal, index: number): { key: string; processId: number | undefined; exited: boolean } => ({
                    key: String(index),
                    processId: processIds[index],
                    exited: terminal.exitStatus !== undefined,
                })
            ),
            parents,
        })
        if (key === undefined) {
            return undefined
        }
        const found: Terminal | undefined = terminals[Number(key)]
        if (found) {
            this.bySession.set(sessionId, found)
        }
        return found
    }
}

async function processIdOf(terminal: Terminal): Promise<number | undefined> {
    try {
        return await terminal.processId
    } catch {
        return undefined
    }
}

function processTable(): Promise<string> {
    if (process.platform === 'win32') {
        return commandOutput('powershell.exe', [
            '-NoProfile',
            '-Command',
            'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId)" }',
        ])
    }
    return commandOutput('ps', ['-ax', '-o', 'pid=,ppid='])
}

function commandOutput(command: string, args: string[]): Promise<string> {
    return new Promise((resolve: (output: string) => void): void => {
        execFile(command, args, { timeout: 5000 }, (_error: Error | null, stdout: string | Buffer): void => {
            resolve(String(stdout ?? ''))
        })
    })
}

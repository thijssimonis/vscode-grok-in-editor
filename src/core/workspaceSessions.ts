import { readdirSync, readFileSync, type Dirent } from 'node:fs'
import path from 'node:path'

export type WorkspaceSession = {
    id: string
    folderName: string
    cwd: string
    title: string
    updatedAt: string
    modelId: string
    running: boolean
}

export type ListWorkspaceSessionsInput = {
    grokHome: string
    workspacePaths: readonly string[]
    pidAlive?: (pid: number) => boolean
}

export type SessionDeletePlan = {
    cwd: string
    sessionId: string
    directory: string
    cliArgs: readonly string[]
}

const SESSION_ID: RegExp = /^[0-9A-Za-z][0-9A-Za-z-]{0,80}$/u

const SESSION_LIMIT: number = 200

type SummaryFile = {
    info?: { id?: unknown; cwd?: unknown }
    session_summary?: unknown
    generated_title?: unknown
    updated_at?: unknown
    current_model_id?: unknown
}

type ActiveRecord = {
    session_id?: unknown
    cwd?: unknown
    pid?: unknown
}

export function sessionFolderName(cwd: string): string {
    return encodeURIComponent(cwd)
}

export function planSessionDelete(input: {
    grokHome: string
    cwd: string
    sessionId: string
    folderName?: string
}): SessionDeletePlan | undefined {
    const sessionId: string = input.sessionId.trim()
    const folderName: string = (input.folderName ?? sessionId).trim()
    const cwd: string = input.cwd.trim()
    if (!SESSION_ID.test(sessionId) || !SESSION_ID.test(folderName) || cwd === '' || input.grokHome.trim() === '') {
        return undefined
    }
    return {
        cwd,
        sessionId,
        directory: path.join(input.grokHome, 'sessions', sessionFolderName(cwd), folderName),
        cliArgs: ['--cwd', cwd, 'sessions', 'delete', sessionId],
    }
}

export function runningSessionPid(input: {
    grokHome: string
    cwd: string
    sessionId: string
    pidAlive?: (pid: number) => boolean
}): number | undefined {
    const alive: (pid: number) => boolean = input.pidAlive ?? pidIsAlive
    return readRunningSessions(input.grokHome, [input.cwd], alive).get(input.sessionId.trim())
}

export function listWorkspaceSessions(input: ListWorkspaceSessionsInput): WorkspaceSession[] {
    const alive: (pid: number) => boolean = input.pidAlive ?? pidIsAlive
    const runningIds: ReadonlyMap<string, number> = readRunningSessions(input.grokHome, input.workspacePaths, alive)
    const seen: Set<string> = new Set()
    const sessions: WorkspaceSession[] = []

    for (const workspacePath of input.workspacePaths) {
        const cwd: string = workspacePath.trim()
        if (cwd === '') {
            continue
        }
        const folder: string = path.join(input.grokHome, 'sessions', sessionFolderName(cwd))
        for (const name of directoryNames(folder)) {
            const summaryPath: string = path.join(folder, name, 'summary.json')
            const parsed: unknown = readJson(summaryPath)
            if (!isRecord(parsed)) {
                continue
            }
            const summary: SummaryFile = parsed
            const id: string = text(summary.info?.id) || name
            if (id === '' || seen.has(id)) {
                continue
            }
            seen.add(id)
            sessions.push({
                id,
                folderName: name,
                cwd,
                title: sessionTitle(summary),
                updatedAt: text(summary.updated_at),
                modelId: text(summary.current_model_id),
                running: runningIds.has(id),
            })
        }
    }

    sessions.sort(compareSessions)
    return sessions.slice(0, SESSION_LIMIT)
}

function compareSessions(left: WorkspaceSession, right: WorkspaceSession): number {
    if (left.running !== right.running) {
        return left.running ? -1 : 1
    }
    return updatedMillis(right.updatedAt) - updatedMillis(left.updatedAt)
}

function updatedMillis(value: string): number {
    const parsed: number = Date.parse(value)
    return Number.isNaN(parsed) ? 0 : parsed
}

function sessionTitle(summary: SummaryFile): string {
    const generated: string = text(summary.generated_title)
    if (generated !== '') {
        return generated
    }
    const fallback: string = text(summary.session_summary)
    return fallback === '' ? 'Untitled session' : fallback
}

function readRunningSessions(
    grokHome: string,
    workspacePaths: readonly string[],
    alive: (pid: number) => boolean
): Map<string, number> {
    const roots: ReadonlySet<string> = new Set(
        workspacePaths.map((workspacePath: string): string => normalizePath(workspacePath)).filter((cwd: string): boolean => cwd !== '')
    )
    const parsed: unknown = readJson(path.join(grokHome, 'active_sessions.json'))
    const records: readonly unknown[] = Array.isArray(parsed) ? parsed : []
    const ids: Map<string, number> = new Map()
    for (const entry of records) {
        if (!isRecord(entry)) {
            continue
        }
        const record: ActiveRecord = entry
        const id: string = text(record.session_id)
        const cwd: string = normalizePath(text(record.cwd))
        const pid: number = typeof record.pid === 'number' ? record.pid : Number.NaN
        if (id !== '' && roots.has(cwd) && alive(pid)) {
            ids.set(id, pid)
        }
    }
    return ids
}

function directoryNames(folder: string): string[] {
    try {
        return readdirSync(folder, { withFileTypes: true })
            .filter((entry: Dirent): boolean => entry.isDirectory())
            .map((entry: Dirent): string => entry.name)
    } catch {
        return []
    }
}

function readJson(filePath: string): unknown {
    try {
        return JSON.parse(readFileSync(filePath, 'utf8')) as unknown
    } catch {
        return undefined
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown): string {
    return typeof value === 'string' ? value.trim() : ''
}

function normalizePath(value: string): string {
    const trimmed: string = value.trim().replace(/[\\/]+$/u, '')
    return process.platform === 'win32' ? trimmed.toLowerCase() : trimmed
}

function pidIsAlive(pid: number): boolean {
    if (!Number.isInteger(pid) || pid <= 0) {
        return false
    }
    try {
        process.kill(pid, 0)
        return true
    } catch (error: unknown) {
        return (error as NodeJS.ErrnoException).code === 'EPERM'
    }
}

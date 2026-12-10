export type TrackedTerminal = {
    key: string
    exited: boolean
}

export type LiveTerminal = {
    key: string
    processId: number | undefined
    exited: boolean
}

export function parseProcessParents(text: string): Map<number, number> {
    const parents: Map<number, number> = new Map()
    for (const line of text.split('\n')) {
        const parts: string[] = line.trim().split(/\s+/u)
        if (parts.length < 2) {
            continue
        }
        const pid: number = Number(parts[0])
        const parent: number = Number(parts[1])
        if (Number.isInteger(pid) && pid > 0 && Number.isInteger(parent) && parent >= 0) {
            parents.set(pid, parent)
        }
    }
    return parents
}

export function processOwnsPid(ancestorPid: number, pid: number, parents: ReadonlyMap<number, number>): boolean {
    if (!Number.isInteger(ancestorPid) || ancestorPid <= 0 || !Number.isInteger(pid) || pid <= 0) {
        return false
    }
    let current: number = pid
    for (let depth: number = 0; depth < 8; depth += 1) {
        if (current === ancestorPid) {
            return true
        }
        const parent: number | undefined = parents.get(current)
        if (parent === undefined || parent <= 1 || parent === current) {
            return false
        }
        current = parent
    }
    return false
}

export function openSessionTarget(input: {
    tracked: TrackedTerminal | undefined
    sessionPid: number | undefined
    terminals: readonly LiveTerminal[]
    parents: ReadonlyMap<number, number>
}): string | undefined {
    if (input.tracked && !input.tracked.exited) {
        return input.tracked.key
    }
    if (input.sessionPid === undefined) {
        return undefined
    }
    for (const terminal of input.terminals) {
        if (terminal.exited || terminal.processId === undefined) {
            continue
        }
        if (processOwnsPid(terminal.processId, input.sessionPid, input.parents)) {
            return terminal.key
        }
    }
    return undefined
}

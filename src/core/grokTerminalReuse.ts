export type GrokTerminalReuseInfo = {
    name: string
    hideFromUser: boolean
    strictEnv: boolean
}

export function isReusableGrokTerminal(info: GrokTerminalReuseInfo): boolean {
    return info.name === 'Grok' && info.hideFromUser === true && info.strictEnv === true
}

export function pickReusableGrokTerminal<T>(
    active: T | undefined,
    terminals: readonly T[],
    infoOf: (terminal: T) => GrokTerminalReuseInfo,
): T | undefined {
    if (active !== undefined && isReusableGrokTerminal(infoOf(active))) {
        return active
    }
    for (let index: number = terminals.length - 1; index >= 0; index -= 1) {
        const terminal: T = terminals[index]
        if (isReusableGrokTerminal(infoOf(terminal))) {
            return terminal
        }
    }
    return undefined
}

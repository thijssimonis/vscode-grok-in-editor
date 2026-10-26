export type ShellLaunch = {
    shellPath: string
    shellArgs: string[]
}

export type ConfirmClose = 'ask' | 'never'

const ASK_ON_CLOSE_SCRIPT: string =
    '/bin/sleep 86400 & keeper=$!; "$0" "$@"; status=$?; kill "$keeper" 2>/dev/null; exit "$status"'

export function planGrokShellLaunch(
    grokPath: string,
    args: readonly string[],
    platform: NodeJS.Platform,
    confirmClose: ConfirmClose
): ShellLaunch {
    if (confirmClose === 'never') {
        return { shellPath: grokPath, shellArgs: [...args] }
    }
    if (platform === 'win32') {
        const command: string = [grokPath, ...args].map(quoteCmdArg).join(' ')
        return {
            shellPath: 'cmd.exe',
            shellArgs: ['/d', '/s', '/c', command],
        }
    }
    return {
        shellPath: '/bin/sh',
        shellArgs: ['-c', ASK_ON_CLOSE_SCRIPT, grokPath, ...args],
    }
}

function quoteCmdArg(value: string): string {
    if (value.length === 0 || /[\s"&|<>^]/.test(value)) {
        return `"${value.replace(/"/g, '""')}"`
    }
    return value
}

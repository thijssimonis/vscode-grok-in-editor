import { buildGrokTerminalEnv } from './grokTerminalEnv'

export type TerminalMode = 'open' | 'action'

export type TerminalPlanInput = {
    mode: TerminalMode
    grokPath: string
    cwd: string
    prompt?: string
    extraArgs?: string[]
    viewColumn?: 'active' | 'beside'
    preserveFocus?: boolean
    env?: NodeJS.Dict<string>
    model?: string
    effort?: string
    permissionMode?: string
    screenMode?: string
    rules?: string
    sandbox?: string
    disableWebSearch?: boolean
    noSubagents?: boolean
    resumeSessionId?: string
}

export type EditorViewColumn = 'Active' | 'Beside'

export type TerminalPlan = {
    name: 'Grok'
    cwd: string
    shellPath: string
    shellArgs: string[]
    location: { viewColumn: EditorViewColumn; preserveFocus: boolean }
    isTransient: false
    hideFromUser: true
    strictEnv: true
    env: Record<string, string>
}

const ALWAYS_DROP: ReadonlySet<string> = new Set(['-p', '--single', '--always-approve', '--yolo'])

const VALUE_FLAGS: ReadonlySet<string> = new Set([
    '-p',
    '--single',
    '-m',
    '--model',
    '--effort',
    '--reasoning-effort',
    '--permission-mode',
    '--sandbox',
    '--rules',
    '-r',
    '--resume',
])

const EFFORT_LEVELS: ReadonlySet<string> = new Set(['low', 'medium', 'high', 'xhigh'])

const PERMISSION_FLAGS: ReadonlySet<string> = new Set([
    'acceptEdits',
    'auto',
    'dontAsk',
    'plan',
    'always-approve',
])

function trimmed(value: string | undefined): string {
    return value?.trim() ?? ''
}

function isDefaultChoice(value: string | undefined): boolean {
    const text: string = trimmed(value)
    return text === '' || text === 'default'
}

function flagName(arg: string): string {
    if (arg.startsWith('--')) {
        const eq: number = arg.indexOf('=')
        return eq === -1 ? arg : arg.slice(0, eq)
    }
    return arg
}

function hasInlineValue(arg: string): boolean {
    return arg.startsWith('--') && arg.includes('=')
}

function ownedFlags(input: TerminalPlanInput): ReadonlySet<string> {
    const owned: Set<string> = new Set()
    if (trimmed(input.model) !== '') {
        owned.add('-m')
        owned.add('--model')
    }
    if (EFFORT_LEVELS.has(trimmed(input.effort))) {
        owned.add('--effort')
        owned.add('--reasoning-effort')
    }
    const permission: string = trimmed(input.permissionMode)
    if (PERMISSION_FLAGS.has(permission)) {
        owned.add('--permission-mode')
    }
    const screen: string = trimmed(input.screenMode)
    if (screen === 'minimal' || screen === 'fullscreen') {
        owned.add('--minimal')
        owned.add('--fullscreen')
    }
    if (trimmed(input.rules) !== '') {
        owned.add('--rules')
    }
    if (trimmed(input.sandbox) !== '') {
        owned.add('--sandbox')
    }
    if (input.disableWebSearch === true) {
        owned.add('--disable-web-search')
    }
    if (input.noSubagents === true) {
        owned.add('--no-subagents')
    }
    if (trimmed(input.resumeSessionId) !== '') {
        owned.add('-r')
        owned.add('--resume')
    }
    return owned
}

function filterExtraArgs(extraArgs: readonly string[], owned: ReadonlySet<string>): string[] {
    const kept: string[] = []
    for (let index: number = 0; index < extraArgs.length; index += 1) {
        const arg: string = extraArgs[index]
        const name: string = flagName(arg)
        if (ALWAYS_DROP.has(name) || owned.has(name)) {
            const dropsValue: boolean = VALUE_FLAGS.has(name) && !hasInlineValue(arg)
            const next: string | undefined = extraArgs[index + 1]
            if (dropsValue && next !== undefined && !next.startsWith('-')) {
                index += 1
            }
            continue
        }
        kept.push(arg)
    }
    return kept
}

function dedicatedArgs(input: TerminalPlanInput): string[] {
    const args: string[] = []
    const model: string = trimmed(input.model)
    if (model !== '') {
        args.push('--model', model)
    }
    const effort: string = trimmed(input.effort)
    if (EFFORT_LEVELS.has(effort)) {
        args.push('--effort', effort)
    }
    const permission: string = trimmed(input.permissionMode)
    if (permission === 'always-approve') {
        args.push('--always-approve')
    } else if (PERMISSION_FLAGS.has(permission)) {
        args.push('--permission-mode', permission)
    }
    const screen: string = trimmed(input.screenMode)
    if (screen === 'minimal') {
        args.push('--minimal')
    } else if (screen === 'fullscreen') {
        args.push('--fullscreen')
    }
    const rules: string = trimmed(input.rules)
    if (rules !== '') {
        args.push('--rules', rules)
    }
    const sandbox: string = trimmed(input.sandbox)
    if (sandbox !== '') {
        args.push('--sandbox', sandbox)
    }
    if (input.disableWebSearch === true) {
        args.push('--disable-web-search')
    }
    if (input.noSubagents === true) {
        args.push('--no-subagents')
    }
    return args
}

export function planGrokTerminal(input: TerminalPlanInput): TerminalPlan {
    const shellArgs: string[] = [
        ...dedicatedArgs(input),
        ...filterExtraArgs(input.extraArgs ?? [], ownedFlags(input)),
    ]
    const resumeSessionId: string = trimmed(input.resumeSessionId)
    if (resumeSessionId !== '') {
        shellArgs.push('--resume', resumeSessionId)
    }
    if (input.mode === 'action' && input.prompt) {
        shellArgs.push(input.prompt)
    }

    const viewColumn: EditorViewColumn = input.viewColumn === 'beside' ? 'Beside' : 'Active'
    const preserveFocus: boolean = input.preserveFocus === true

    return {
        name: 'Grok',
        cwd: input.cwd,
        shellPath: input.grokPath,
        shellArgs,
        location: { viewColumn, preserveFocus },
        isTransient: false,
        hideFromUser: true,
        strictEnv: true,
        env: buildGrokTerminalEnv(input.env),
    }
}

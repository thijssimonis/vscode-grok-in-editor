export type UntrackedFile = {
    path: string
    body: string
}

export type CommitSources = {
    stagedDiff: string
    unstagedDiff: string
    status: string
    log: string
    untrackedFiles?: readonly UntrackedFile[]
}

export type CommitChangeKind = 'staged' | 'unstaged' | 'untracked'

export type CommitMessageInput = {
    diff: string
    log: string
    kind: CommitChangeKind
    context?: string
}

export type CommitMessageArgsInput = {
    promptFile: string
    model?: string
    effort?: string
}

const COMMIT_EFFORT_LEVELS: ReadonlySet<string> = new Set(['low', 'medium', 'high', 'xhigh'])

const DIFF_LIMIT: number = 20000
const CONTEXT_LIMIT: number = 2000

const PREAMBLE: RegExp = /^(here(?:'s| is)\b|sure[,:]|commit message[:.]|the commit message is[:.]?)/i

export function selectCommitChanges(sources: CommitSources): CommitMessageInput | undefined {
    const log: string = sources.log.trim()
    const staged: string = sources.stagedDiff.trim()
    if (staged !== '') {
        return { diff: clipDiff(sources.stagedDiff.trim()), log, kind: 'staged' }
    }
    const unstaged: string = sources.unstagedDiff.trim()
    const untracked: string = formatUntracked(sources)
    if (unstaged !== '' || untracked !== '') {
        const parts: string[] = []
        if (untracked !== '') {
            parts.push(untracked)
        }
        if (unstaged !== '') {
            parts.push(unstaged)
        }
        const kind: CommitChangeKind = unstaged !== '' ? 'unstaged' : 'untracked'
        return { diff: clipParts(parts, DIFF_LIMIT), log, kind }
    }
    return undefined
}

export function untrackedPaths(status: string): string[] {
    const paths: string[] = []
    for (const line of status.split(/\r?\n/)) {
        if (!line.startsWith('?? ')) {
            continue
        }
        const rel: string = unquoteStatusPath(line.slice(3).trim())
        if (rel !== '') {
            paths.push(rel)
        }
    }
    return paths
}

export function buildCommitMessagePrompt(input: CommitMessageInput): string {
    const style: string =
        input.log === ''
            ? 'There are no earlier commits. Write one Conventional Commits line and no body. Use feat, fix, chore, docs, refactor, test, or style.'
            : `Match the style of these recent commit subjects. When they are one line, answer with one line and no body.\n\n${input.log}`
    const label: string =
        input.kind === 'staged' ? 'Staged changes' : input.kind === 'unstaged' ? 'Unstaged changes' : 'Untracked files'
    const lines: string[] = [
        'Write the git commit message for the changes below.',
        'Describe what the code does. Do not copy sentences from docs or the readme.',
        'Do not use tools. The changes are already included.',
        style,
    ]
    const context: string = clipContext(input.context)
    if (context !== '') {
        lines.push(`Extra context:\n\n${context}`)
    }
    lines.push(`${label}:`, input.diff, 'Reply with only the commit message.')
    return lines.join('\n\n')
}

export function planCommitMessageArgs(input: CommitMessageArgsInput): string[] {
    const args: string[] = ['--prompt-file', input.promptFile, '--output-format', 'plain']
    const model: string = input.model?.trim() ?? ''
    if (model !== '') {
        args.push('--model', model)
    }
    const effort: string = input.effort?.trim() ?? ''
    if (COMMIT_EFFORT_LEVELS.has(effort)) {
        args.push('--effort', effort)
    }
    args.push(
        '--max-turns',
        '1',
        '--no-subagents',
        '--disable-web-search',
        '--verbatim',
        '--no-plan',
        '--system-prompt-override',
        'Reply with only the commit message.'
    )
    return args
}

export function parseCommitMessage(raw: string): string {
    let text: string = raw.replace(/\u001b\[[0-9;]*m/g, '').trim()
    if (text.startsWith('```')) {
        text = text.replace(/^```[a-zA-Z]*\r?\n?/, '').replace(/\r?\n?```$/, '').trim()
    }
    text = unwrapQuotes(text)
    const lines: string[] = text.split(/\r?\n/)
    while (lines.length > 0 && lines[0].trim() === '') {
        lines.shift()
    }
    if (lines.length > 0 && PREAMBLE.test(unwrapQuotes(lines[0].trim()))) {
        lines.shift()
        while (lines.length > 0 && lines[0].trim() === '') {
            lines.shift()
        }
    }
    return lines.join('\n').trim()
}

function unwrapQuotes(text: string): string {
    if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) {
        return text.slice(1, -1).trim()
    }
    return text
}

function formatUntracked(sources: CommitSources): string {
    const files: readonly UntrackedFile[] | undefined = sources.untrackedFiles
    if (files && files.length > 0) {
        return files.map((file: UntrackedFile): string => `new file ${file.path}\n${file.body}`).join('\n\n')
    }
    const names: string = untrackedPaths(sources.status)
        .map((rel: string): string => `?? ${rel}`)
        .join('\n')
    if (names === '') {
        return ''
    }
    return `Untracked files:\n${names}`
}

function unquoteStatusPath(value: string): string {
    if (value.startsWith('"') && value.endsWith('"')) {
        return value.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\')
    }
    return value
}

function clipContext(context: string | undefined): string {
    const text: string = context?.trim() ?? ''
    if (text.length <= CONTEXT_LIMIT) {
        return text
    }
    return text.slice(0, CONTEXT_LIMIT)
}

function clipDiff(diff: string): string {
    return clipParts([diff], DIFF_LIMIT)
}

function clipParts(parts: readonly string[], limit: number): string {
    const total: number = parts.reduce((sum: number, part: string): number => sum + part.length, 0)
    if (total <= limit) {
        return parts.join('\n\n')
    }
    const budget: number = Math.max(500, Math.floor(limit / parts.length))
    return parts
        .map((part: string): string => (part.length <= budget ? part : `${part.slice(0, budget)}\n\n[diff truncated]`))
        .join('\n\n')
}

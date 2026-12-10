import type { ContextAttach } from './contextRef'

const TERMINAL_CONTEXT_LIMIT: number = 2000
const TERMINAL_ASK_LIMIT: number = 4000

export type TerminalAsk = 'fix' | 'explain'

export function planTerminalContextAttach(selection: string): ContextAttach | undefined {
    const collapsed: string = selection.replace(/\s+/g, ' ').trim()
    if (collapsed === '') {
        return undefined
    }
    const text: string =
        collapsed.length > TERMINAL_CONTEXT_LIMIT ? collapsed.slice(0, TERMINAL_CONTEXT_LIMIT) : collapsed
    return {
        text: ` ${text} `,
        shouldExecute: false,
    }
}

export function planTerminalAskPrompt(action: TerminalAsk, selection: string): string | undefined {
    const text: string = selection.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
    if (text === '') {
        return undefined
    }
    const body: string = text.length > TERMINAL_ASK_LIMIT ? text.slice(text.length - TERMINAL_ASK_LIMIT) : text
    const intro: string =
        action === 'fix'
            ? 'Fix the problem shown in this terminal output. Apply the change in the code.'
            : 'Explain this terminal output.'
    return `${intro}\n\n${body}`
}

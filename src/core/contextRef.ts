export type SelectionInput = {
    isEmpty: boolean
    startLine: number
    startCharacter: number
    endLine: number
    endCharacter: number
}

export type ContextRange = {
    startLine: number
    endLine: number
}

export type ContextAttach = {
    text: string
    shouldExecute: false
}

export function contextRangeFromSelection(selection: SelectionInput): ContextRange {
    if (selection.isEmpty) {
        return { startLine: selection.startLine, endLine: selection.startLine }
    }
    const endLine: number =
        selection.endCharacter === 1 && selection.endLine > selection.startLine
            ? selection.endLine - 1
            : selection.endLine
    return { startLine: selection.startLine, endLine }
}

export function buildContextReference(filePath: string, startLine: number, endLine: number): string {
    const path: string = filePath.replace(/\\/g, '/')
    if (startLine === endLine) {
        return `@${path}:${startLine}`
    }
    return `@${path}:${startLine}-${endLine}`
}

export function planContextAttach(filePath: string, selection: SelectionInput): ContextAttach {
    const range: ContextRange = contextRangeFromSelection(selection)
    return {
        text: ` ${buildContextReference(filePath, range.startLine, range.endLine)} `,
        shouldExecute: false,
    }
}

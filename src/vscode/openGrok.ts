import {
    commands,
    env,
    languages,
    Range,
    Uri,
    ViewColumn,
    window,
    workspace,
    type Diagnostic,
    type ExtensionContext,
    type Selection,
    type Terminal,
    type TextDocument,
    type TextEditor,
    type WorkspaceConfiguration,
    type WorkspaceFolder,
} from 'vscode'
import { buildActionPrompt, type DiagnosticInput, type GrokAction, type LineRange } from '../core/buildFixPrompt'
import { severityFromValue, type ActionPayload } from '../core/codeActionPlan'
import { planContextAttach, type ContextAttach, type SelectionInput } from '../core/contextRef'
import { planTerminalAskPrompt, planTerminalContextAttach, type TerminalAsk } from '../core/terminalContext'
import { pickReusableGrokTerminal, type GrokTerminalReuseInfo } from '../core/grokTerminalReuse'
import { resolveGrokPath, type ResolveGrokPathResult } from '../core/resolveGrokPath'
import { planGrokShellLaunch, type ConfirmClose, type ShellLaunch } from '../core/shellLaunch'
import { planGrokTerminal, type TerminalMode, type TerminalPlan } from '../core/terminalPlan'

const INSTALL_HINT: string =
    'Install Grok with: curl -fsSL https://x.ai/cli/install.sh | bash — or set grok.cliPath to the binary.'

const NEW_TERMINAL_READY_MS: number = 1000
const FOCUS_TERMINAL_DELAY_MS: number = 50

export type OpenGrokOptions = {
    mode: TerminalMode
    prompt?: string
    preserveFocus?: boolean
    cwd?: string
    resumeSessionId?: string
}

export async function openGrok(context: ExtensionContext, options: OpenGrokOptions): Promise<Terminal | undefined> {
    const config: WorkspaceConfiguration = workspace.getConfiguration('grok')
    const cliPath: string = config.get<string>('cliPath', '')
    const extraArgs: string[] = config.get<string[]>('extraArgs', [])
    const fixViewColumn: 'active' | 'beside' = config.get<'active' | 'beside'>('fixViewColumn', 'active')
    const model: string = config.get<string>('model', '')
    const effort: string = config.get<string>('effort', 'default')
    const permissionMode: string = config.get<string>('permissionMode', 'default')
    const screenMode: string = config.get<string>('screenMode', 'default')
    const rules: string = config.get<string>('rules', '')
    const sandbox: string = config.get<string>('sandbox', '')
    const disableWebSearch: boolean = config.get<boolean>('disableWebSearch', false)
    const noSubagents: boolean = config.get<boolean>('noSubagents', false)
    const confirmCloseSetting: string = config.get<string>('confirmClose', 'ask')
    const confirmClose: ConfirmClose = confirmCloseSetting === 'never' ? 'never' : 'ask'

    const resolved: ResolveGrokPathResult = resolveGrokPath({ cliPath })
    if (!resolved.ok) {
        void window.showErrorMessage(`Grok CLI not found. ${INSTALL_HINT}`)
        return undefined
    }

    const cwd: string | undefined = options.cwd ?? resolveCwd(window.activeTextEditor?.document.uri)
    if (!cwd) {
        void window.showErrorMessage('Open a folder or file so Grok has a working directory.')
        return undefined
    }

    const preserveFocus: boolean = options.preserveFocus === true
    const plan: TerminalPlan = planGrokTerminal({
        mode: options.mode,
        grokPath: resolved.path,
        cwd,
        prompt: options.prompt,
        extraArgs,
        model,
        effort,
        permissionMode,
        screenMode,
        rules,
        sandbox,
        disableWebSearch,
        noSubagents,
        resumeSessionId: options.resumeSessionId,
        viewColumn: options.mode === 'action' ? fixViewColumn : 'active',
        preserveFocus,
    })

    const viewColumn: ViewColumn = plan.location.viewColumn === 'Beside' ? ViewColumn.Beside : ViewColumn.Active
    const launch: ShellLaunch = planGrokShellLaunch(plan.shellPath, plan.shellArgs, process.platform, confirmClose)

    const terminal: Terminal = window.createTerminal({
        name: plan.name,
        cwd: plan.cwd,
        shellPath: launch.shellPath,
        shellArgs: launch.shellArgs,
        env: plan.env,
        strictEnv: plan.strictEnv,
        hideFromUser: plan.hideFromUser,
        iconPath: {
            light: Uri.joinPath(context.extensionUri, 'media', 'grok-light.svg'),
            dark: Uri.joinPath(context.extensionUri, 'media', 'grok-dark.svg'),
        },
        isTransient: plan.isTransient,
        location: {
            viewColumn,
            preserveFocus: plan.location.preserveFocus,
        },
    })
    terminal.show(preserveFocus)
    return terminal
}

export async function runGrokAction(
    context: ExtensionContext,
    action: GrokAction,
    payload?: ActionPayload
): Promise<void> {
    const editor: TextEditor | undefined = await resolveEditor(payload?.uri)
    if (!editor) {
        void window.showErrorMessage('Open a file to use Grok.')
        return
    }

    if (editor.document.isUntitled) {
        const saved: boolean = await editor.document.save()
        if (!saved || editor.document.isUntitled) {
            void window.showErrorMessage('Save the file before using Grok.')
            return
        }
    }

    await workspace.saveAll(false)

    const range: LineRange = payload?.range ?? selectionToRange(editor.selection)
    const diagnostics: DiagnosticInput[] = payload?.diagnostics ?? collectDiagnostics(editor.document, range)
    const selection: LineRange | undefined = editor.selection.isEmpty ? undefined : selectionToRange(editor.selection)

    const prompt: string = buildActionPrompt({
        action,
        filePath: workspace.asRelativePath(editor.document.uri),
        languageId: editor.document.languageId,
        source: editor.document.getText(),
        selection,
        diagnostics,
    })

    await openGrok(context, { mode: 'action', prompt })
}

export async function addToGrokContext(context: ExtensionContext): Promise<void> {
    const editor: TextEditor | undefined = window.activeTextEditor
    if (!editor) {
        void window.showErrorMessage('Open a file to use Grok.')
        return
    }

    if (editor.document.isUntitled) {
        const saved: boolean = await editor.document.save()
        if (!saved || editor.document.isUntitled) {
            void window.showErrorMessage('Save the file before using Grok.')
            return
        }
    }

    await workspace.saveAll(false)

    const selection: SelectionInput = {
        isEmpty: editor.selection.isEmpty,
        startLine: editor.selection.start.line + 1,
        startCharacter: editor.selection.start.character + 1,
        endLine: editor.selection.end.line + 1,
        endCharacter: editor.selection.end.character + 1,
    }
    const attach: ContextAttach = planContextAttach(workspace.asRelativePath(editor.document.uri), selection)
    await typeIntoGrok(context, attach)
}

export async function addTerminalToGrokContext(context: ExtensionContext): Promise<void> {
    const attach: ContextAttach | undefined = planTerminalContextAttach(await readTerminalSelection())
    if (!attach) {
        void window.showErrorMessage('Select text in the terminal to use Grok.')
        return
    }
    await typeIntoGrok(context, attach)
}

export async function runTerminalAsk(context: ExtensionContext, action: TerminalAsk): Promise<void> {
    const prompt: string | undefined = planTerminalAskPrompt(action, await readTerminalSelection())
    if (!prompt) {
        void window.showErrorMessage('Select text in the terminal to use Grok.')
        return
    }
    await openGrok(context, { mode: 'action', prompt })
}

async function typeIntoGrok(context: ExtensionContext, attach: ContextAttach): Promise<void> {
    let terminal: Terminal | undefined = findGrokTerminal()
    if (!terminal) {
        terminal = await openGrok(context, { mode: 'open', preserveFocus: true })
        if (!terminal) {
            return
        }
        await terminal.processId
        await sleep(NEW_TERMINAL_READY_MS)
    }

    terminal.sendText(attach.text, attach.shouldExecute)
    focusGrokTerminal(terminal)
}

function focusGrokTerminal(terminal: Terminal): void {
    terminal.show(false)
    setTimeout((): void => {
        terminal.show(false)
    }, FOCUS_TERMINAL_DELAY_MS)
}

function sleep(ms: number): Promise<void> {
    return new Promise((resolve: (value: void) => void): void => {
        setTimeout(resolve, ms)
    })
}

async function readTerminalSelection(): Promise<string> {
    const direct: string = terminalSelectionText(window.activeTerminal)
    if (direct.trim() !== '') {
        return direct
    }
    return copyTerminalSelection()
}

function terminalSelectionText(terminal: Terminal | undefined): string {
    if (!terminal) {
        return ''
    }
    try {
        const selection: unknown = (terminal as Terminal & { selection?: unknown }).selection
        return typeof selection === 'string' ? selection : ''
    } catch {
        return ''
    }
}

async function copyTerminalSelection(): Promise<string> {
    const previous: string = await env.clipboard.readText()
    const marker: string = `\u0000grok-terminal-${Date.now()}`
    await env.clipboard.writeText(marker)
    try {
        await commands.executeCommand('workbench.action.terminal.copySelection')
    } catch {
        await env.clipboard.writeText(previous)
        return ''
    }
    const copied: string = await env.clipboard.readText()
    await env.clipboard.writeText(previous)
    return copied === marker ? '' : copied
}

function findGrokTerminal(): Terminal | undefined {
    return pickReusableGrokTerminal(window.activeTerminal, window.terminals, grokTerminalReuseInfo)
}

function grokTerminalReuseInfo(terminal: Terminal): GrokTerminalReuseInfo {
    const options: Terminal['creationOptions'] = terminal.creationOptions
    const createdName: string =
        'name' in options && typeof options.name === 'string' && options.name !== ''
            ? options.name
            : terminal.name
    return {
        name: createdName,
        hideFromUser: 'hideFromUser' in options && options.hideFromUser === true,
        strictEnv: 'strictEnv' in options && options.strictEnv === true,
    }
}

async function resolveEditor(uriString: string | undefined): Promise<TextEditor | undefined> {
    if (uriString) {
        const uri: Uri = Uri.parse(uriString)
        const document: TextDocument = await workspace.openTextDocument(uri)
        return window.showTextDocument(document, { preview: false, preserveFocus: true })
    }
    return window.activeTextEditor
}

function selectionToRange(selection: Selection): LineRange {
    return {
        startLine: selection.start.line + 1,
        startCharacter: selection.start.character + 1,
        endLine: selection.end.line + 1,
        endCharacter: selection.end.character + 1,
    }
}

function collectDiagnostics(document: TextDocument, range?: LineRange): DiagnosticInput[] {
    const searchRange: Range | undefined = range
        ? new Range(range.startLine - 1, range.startCharacter - 1, range.endLine - 1, range.endCharacter - 1)
        : undefined

    return languages
        .getDiagnostics(document.uri)
        .filter(
            (diagnostic: Diagnostic): boolean =>
                !searchRange || diagnostic.range.intersection(searchRange) !== undefined
        )
        .map(
            (diagnostic: Diagnostic): DiagnosticInput => ({
                severity: severityFromValue(diagnostic.severity),
                message: diagnostic.message,
                startLine: diagnostic.range.start.line + 1,
                startCharacter: diagnostic.range.start.character + 1,
            })
        )
}

function resolveCwd(activeUri: Uri | undefined): string | undefined {
    if (activeUri && activeUri.scheme === 'file') {
        const folder: WorkspaceFolder | undefined = workspace.getWorkspaceFolder(activeUri)
        if (folder) {
            return folder.uri.fsPath
        }
        const dir: string = Uri.joinPath(activeUri, '..').fsPath
        if (dir) {
            return dir
        }
    }
    return workspace.workspaceFolders?.[0]?.uri.fsPath
}

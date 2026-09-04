import {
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
import { resolveGrokPath, type ResolveGrokPathResult } from '../core/resolveGrokPath'
import { planGrokTerminal, type TerminalMode, type TerminalPlan } from '../core/terminalPlan'

const INSTALL_HINT: string =
    'Install Grok with: curl -fsSL https://x.ai/cli/install.sh | bash — or set grok.cliPath to the binary.'

export type OpenGrokOptions = {
    mode: TerminalMode
    prompt?: string
}

export async function openGrok(context: ExtensionContext, options: OpenGrokOptions): Promise<void> {
    const config: WorkspaceConfiguration = workspace.getConfiguration('grok')
    const cliPath: string = config.get<string>('cliPath', '')
    const extraArgs: string[] = config.get<string[]>('extraArgs', [])
    const fixViewColumn: 'active' | 'beside' = config.get<'active' | 'beside'>('fixViewColumn', 'active')

    const resolved: ResolveGrokPathResult = resolveGrokPath({ cliPath })
    if (!resolved.ok) {
        void window.showErrorMessage(`Grok CLI not found. ${INSTALL_HINT}`)
        return
    }

    const cwd: string | undefined = resolveCwd(window.activeTextEditor?.document.uri)
    if (!cwd) {
        void window.showErrorMessage('Open a folder or file so Grok has a working directory.')
        return
    }

    const plan: TerminalPlan = planGrokTerminal({
        mode: options.mode,
        grokPath: resolved.path,
        cwd,
        prompt: options.prompt,
        extraArgs,
        viewColumn: options.mode === 'action' ? fixViewColumn : 'active',
    })

    const viewColumn: ViewColumn = plan.location.viewColumn === 'Beside' ? ViewColumn.Beside : ViewColumn.Active

    const terminal: Terminal = window.createTerminal({
        name: plan.name,
        cwd: plan.cwd,
        shellPath: plan.shellPath,
        shellArgs: plan.shellArgs,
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
    terminal.show(false)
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

import {
    CodeAction,
    CodeActionKind,
    type CodeActionContext,
    type CodeActionProvider,
    type Diagnostic,
    type Range,
    type TextDocument,
} from 'vscode'
import type { DiagnosticInput } from '../core/buildFixPrompt'
import { planCodeActions, severityFromValue, type FixPayload, type PlannedCodeAction } from '../core/codeActionPlan'

export class GrokCodeActionProvider implements CodeActionProvider {
    provideCodeActions(document: TextDocument, range: Range, context: CodeActionContext): CodeAction[] {
        const diagnostics: DiagnosticInput[] = context.diagnostics.map(
            (diagnostic: Diagnostic): DiagnosticInput => ({
                severity: severityFromValue(diagnostic.severity),
                message: diagnostic.message,
                startLine: diagnostic.range.start.line + 1,
                startCharacter: diagnostic.range.start.character + 1,
            })
        )

        return planCodeActions(diagnostics).map((planned: PlannedCodeAction): CodeAction => {
            const action: CodeAction = new CodeAction(planned.title, CodeActionKind.QuickFix)
            action.isPreferred = planned.isPreferred
            const payload: FixPayload = {
                uri: document.uri.toString(),
                range: {
                    startLine: range.start.line + 1,
                    startCharacter: range.start.character + 1,
                    endLine: range.end.line + 1,
                    endCharacter: range.end.character + 1,
                },
                diagnostics,
            }
            action.command = {
                command: planned.command,
                title: planned.title,
                arguments: [payload],
            }
            return action
        })
    }
}

import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import {
    listWorkspaceSessions,
    planSessionDelete,
    runningSessionPid,
    sessionFolderName,
    type SessionDeletePlan,
    type WorkspaceSession,
} from './workspaceSessions'

const WORKSPACE: string = '/Users/thijssimonis/Documents/Prive/vscode-grok-in-editor'

describe('workspaceSessions', () => {
    it('encodes the workspace path the way Grok names its session folder', () => {
        assert.equal(
            sessionFolderName(WORKSPACE),
            '%2FUsers%2Fthijssimonis%2FDocuments%2FPrive%2Fvscode-grok-in-editor'
        )
    })

    it('lists this workspace newest first and marks a live session as running', () => {
        const grokHome: string = mkdtempSync(path.join(tmpdir(), 'grok-sessions-'))
        const folder: string = path.join(grokHome, 'sessions', sessionFolderName(WORKSPACE))
        writeSummary(folder, 'older', 'Older chat', '2026-10-26T00:00:00.000Z', 'grok-4.5')
        writeSummary(folder, 'newer', 'Sidebar sessions', '2026-10-27T00:36:25.598Z', 'grok-4.7')
        writeFileSync(path.join(folder, 'prompt_history.jsonl'), '')
        writeFileSync(
            path.join(grokHome, 'active_sessions.json'),
            JSON.stringify([
                { session_id: 'newer', pid: 4242, cwd: `${WORKSPACE}/` },
                { session_id: 'other', pid: 4242, cwd: '/somewhere/else' },
                { session_id: 'dead', pid: 1, cwd: WORKSPACE },
            ])
        )

        const sessions: WorkspaceSession[] = listWorkspaceSessions({
            grokHome,
            workspacePaths: [WORKSPACE],
            pidAlive: (pid: number): boolean => pid === 4242,
        })

        assert.deepEqual(
            sessions.map((session: WorkspaceSession): string => session.id),
            ['newer', 'older']
        )
        assert.equal(sessions[0]?.title, 'Sidebar sessions')
        assert.equal(sessions[0]?.running, true)
        assert.equal(
            runningSessionPid({
                grokHome,
                cwd: WORKSPACE,
                sessionId: 'newer',
                pidAlive: (pid: number): boolean => pid === 4242,
            }),
            4242
        )
        assert.equal(
            runningSessionPid({
                grokHome,
                cwd: WORKSPACE,
                sessionId: 'dead',
                pidAlive: (pid: number): boolean => pid === 4242,
            }),
            undefined
        )
        assert.equal(sessions[0]?.modelId, 'grok-4.7')
        assert.equal(sessions[0]?.cwd, WORKSPACE)
        assert.equal(sessions[1]?.running, false)
    })

    it('uses the session summary when a generated title is missing', () => {
        const grokHome: string = mkdtempSync(path.join(tmpdir(), 'grok-sessions-'))
        const folder: string = path.join(grokHome, 'sessions', sessionFolderName('/proj'))
        mkdirSync(path.join(folder, 'plain'), { recursive: true })
        writeFileSync(
            path.join(folder, 'plain', 'summary.json'),
            JSON.stringify({ info: { id: 'plain' }, session_summary: '  From the summary  ' })
        )

        const sessions: WorkspaceSession[] = listWorkspaceSessions({
            grokHome,
            workspacePaths: ['/proj'],
            pidAlive: (): boolean => false,
        })

        assert.equal(sessions.length, 1)
        assert.equal(sessions[0]?.title, 'From the summary')
        assert.equal(sessions[0]?.running, false)
    })

    it('plans a delete inside that workspace session folder', () => {
        const plan: SessionDeletePlan | undefined = planSessionDelete({
            grokHome: '/Users/dev/.grok',
            cwd: WORKSPACE,
            sessionId: '01a17ac8-8cd5-7700-914d-5fdbe29e92b9',
        })

        assert.deepEqual(plan?.cliArgs, [
            '--cwd',
            WORKSPACE,
            'sessions',
            'delete',
            '01a17ac8-8cd5-7700-914d-5fdbe29e92b9',
        ])
        assert.equal(
            plan?.directory,
            `/Users/dev/.grok/sessions/${sessionFolderName(WORKSPACE)}/01a17ac8-8cd5-7700-914d-5fdbe29e92b9`
        )
    })

    it('refuses a session id that could leave the session folder', () => {
        assert.equal(planSessionDelete({ grokHome: '/tmp/grok', cwd: '/proj', sessionId: '../secret' }), undefined)
        assert.equal(planSessionDelete({ grokHome: '/tmp/grok', cwd: '/proj', sessionId: '' }), undefined)
        assert.equal(planSessionDelete({ grokHome: '/tmp/grok', cwd: '  ', sessionId: 'abc' }), undefined)
        assert.equal(
            planSessionDelete({ grokHome: '/tmp/grok', cwd: '/proj', sessionId: 'abc', folderName: '../secret' }),
            undefined
        )
    })

    it('returns nothing when this workspace has no session folder', () => {
        const sessions: WorkspaceSession[] = listWorkspaceSessions({
            grokHome: path.join(tmpdir(), 'missing-grok-home'),
            workspacePaths: ['/proj'],
        })

        assert.deepEqual(sessions, [])
    })
})

function writeSummary(folder: string, id: string, title: string, updatedAt: string, modelId: string): void {
    mkdirSync(path.join(folder, id), { recursive: true })
    writeFileSync(
        path.join(folder, id, 'summary.json'),
        JSON.stringify({
            info: { id, cwd: WORKSPACE },
            generated_title: title,
            updated_at: updatedAt,
            current_model_id: modelId,
        })
    )
}

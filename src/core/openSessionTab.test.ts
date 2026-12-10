import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { openSessionTarget, parseProcessParents, type LiveTerminal } from './openSessionTab'

describe('openSessionTab', () => {
    it('reads pid and parent pid columns', () => {
        const parents: ReadonlyMap<number, number> = parseProcessParents('  10 1\n20 10\nbad\n')
        assert.equal(parents.get(20), 10)
        assert.equal(parents.get(10), 1)
    })

    it('keeps a session that is already open in a tab', () => {
        const target: string | undefined = openSessionTarget({
            tracked: { key: 'tracked', exited: false },
            sessionPid: 50,
            terminals: [{ key: '0', processId: 10, exited: false }],
            parents: new Map(),
        })

        assert.equal(target, 'tracked')
    })

    it('finds the editor terminal that launched the running session', () => {
        const parents: ReadonlyMap<number, number> = parseProcessParents('30 20\n20 10\n10 1')
        const terminals: LiveTerminal[] = [
            { key: 'other', processId: 99, exited: false },
            { key: 'closed', processId: 20, exited: true },
            { key: 'editor', processId: 20, exited: false },
        ]

        assert.equal(
            openSessionTarget({ tracked: undefined, sessionPid: 30, terminals, parents }),
            'editor'
        )
        assert.equal(
            openSessionTarget({
                tracked: { key: 'tracked', exited: true },
                sessionPid: 30,
                terminals,
                parents,
            }),
            'editor'
        )
    })

    it('opens a new tab when no editor terminal owns the session', () => {
        const parents: ReadonlyMap<number, number> = parseProcessParents('30 20\n20 1')
        assert.equal(
            openSessionTarget({
                tracked: undefined,
                sessionPid: 30,
                terminals: [{ key: 'editor', processId: 99, exited: false }],
                parents,
            }),
            undefined
        )
        assert.equal(
            openSessionTarget({
                tracked: undefined,
                sessionPid: undefined,
                terminals: [{ key: 'editor', processId: 30, exited: false }],
                parents: new Map([[30, 1]]),
            }),
            undefined
        )
    })
})

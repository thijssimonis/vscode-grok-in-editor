import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
    buildContextReference,
    contextRangeFromSelection,
    planContextAttach,
    type ContextAttach,
    type ContextRange,
    type SelectionInput,
} from './contextRef'

describe('contextRangeFromSelection', () => {
    it('uses the current line when the selection is empty', () => {
        const range: ContextRange = contextRangeFromSelection({
            isEmpty: true,
            startLine: 12,
            startCharacter: 5,
            endLine: 12,
            endCharacter: 5,
        })
        assert.deepEqual(range, { startLine: 12, endLine: 12 })
    })

    it('keeps a same-line selection as that line', () => {
        const range: ContextRange = contextRangeFromSelection({
            isEmpty: false,
            startLine: 4,
            startCharacter: 3,
            endLine: 4,
            endCharacter: 18,
        })
        assert.deepEqual(range, { startLine: 4, endLine: 4 })
    })

    it('drops an exclusive end line that sits at column 0', () => {
        const range: ContextRange = contextRangeFromSelection({
            isEmpty: false,
            startLine: 10,
            startCharacter: 1,
            endLine: 13,
            endCharacter: 1,
        })
        assert.deepEqual(range, { startLine: 10, endLine: 12 })
    })

    it('keeps an end line that includes characters', () => {
        const range: ContextRange = contextRangeFromSelection({
            isEmpty: false,
            startLine: 10,
            startCharacter: 1,
            endLine: 12,
            endCharacter: 8,
        })
        assert.deepEqual(range, { startLine: 10, endLine: 12 })
    })
})

describe('buildContextReference', () => {
    it('uses a single line number for one line', () => {
        assert.equal(buildContextReference('src/math.ts', 10, 10), '@src/math.ts:10')
    })

    it('uses a line range for multiple lines', () => {
        assert.equal(buildContextReference('src/math.ts', 10, 20), '@src/math.ts:10-20')
    })

    it('normalizes Windows separators', () => {
        assert.equal(buildContextReference('src\\math.ts', 1, 2), '@src/math.ts:1-2')
    })
})

describe('planContextAttach', () => {
    it('types an @ reference into the composer without sending it', () => {
        const selection: SelectionInput = {
            isEmpty: false,
            startLine: 10,
            startCharacter: 1,
            endLine: 21,
            endCharacter: 1,
        }
        const attach: ContextAttach = planContextAttach('src/math.ts', selection)
        assert.equal(attach.text, ' @src/math.ts:10-20 ')
        assert.equal(attach.shouldExecute, false)
    })

    it('attaches the current line when nothing is selected', () => {
        const attach: ContextAttach = planContextAttach('app.ts', {
            isEmpty: true,
            startLine: 3,
            startCharacter: 1,
            endLine: 3,
            endCharacter: 1,
        })
        assert.equal(attach.text, ' @app.ts:3 ')
        assert.equal(attach.shouldExecute, false)
    })
})

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ContextAttach } from './contextRef'
import { planTerminalAskPrompt, planTerminalContextAttach } from './terminalContext'

describe('planTerminalContextAttach', () => {
    it('types one line into the composer without sending it', () => {
        const attach: ContextAttach | undefined = planTerminalContextAttach('npm test failed')
        assert.equal(attach?.text, ' npm test failed ')
        assert.equal(attach?.shouldExecute, false)
    })

    it('collapses newlines so the TUI does not receive Enter', () => {
        const attach: ContextAttach | undefined = planTerminalContextAttach('line one\r\nline two\n  line three')
        assert.equal(attach?.text, ' line one line two line three ')
        assert.equal(attach?.text.includes('\n'), false)
    })

    it('skips a blank selection', () => {
        assert.equal(planTerminalContextAttach(''), undefined)
        assert.equal(planTerminalContextAttach(' \n\t '), undefined)
    })

    it('caps a long selection at 2000 characters', () => {
        const attach: ContextAttach | undefined = planTerminalContextAttach('a'.repeat(2500))
        assert.equal(attach?.text, ` ${'a'.repeat(2000)} `)
        assert.equal(attach?.shouldExecute, false)
    })
})

describe('planTerminalAskPrompt', () => {
    it('asks Grok to fix a terminal error in the code', () => {
        const prompt: string | undefined = planTerminalAskPrompt('fix', 'error TS2304: Cannot find name')
        assert.equal(
            prompt,
            'Fix the problem shown in this terminal output. Apply the change in the code.\n\nerror TS2304: Cannot find name',
        )
    })

    it('asks Grok to explain the selection and keeps line breaks', () => {
        const prompt: string | undefined = planTerminalAskPrompt('explain', 'npm test\r\nFAIL src/a.test.ts\r')
        assert.equal(prompt, 'Explain this terminal output.\n\nnpm test\nFAIL src/a.test.ts')
        assert.equal(planTerminalAskPrompt('fix', ' \n\t '), undefined)
    })

    it('keeps the end of a long error', () => {
        const prompt: string | undefined = planTerminalAskPrompt('fix', `${'a'.repeat(4000)}ERROR`)
        assert.equal(prompt?.endsWith('ERROR'), true)
        assert.equal(prompt?.includes('a'.repeat(4000)), false)
    })
})

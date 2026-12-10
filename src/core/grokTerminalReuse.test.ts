import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
    isReusableGrokTerminal,
    pickReusableGrokTerminal,
    type GrokTerminalReuseInfo,
} from './grokTerminalReuse'

type Tab = { id: string } & GrokTerminalReuseInfo

function infoOf(tab: Tab): GrokTerminalReuseInfo {
    return { name: tab.name, hideFromUser: tab.hideFromUser, strictEnv: tab.strictEnv }
}

describe('isReusableGrokTerminal', () => {
    it('accepts a Grok tab launched with the activation shield', () => {
        assert.equal(
            isReusableGrokTerminal({ name: 'Grok', hideFromUser: true, strictEnv: true }),
            true,
        )
    })

    it('rejects a Grok tab that can still receive shell activation', () => {
        assert.equal(
            isReusableGrokTerminal({ name: 'Grok', hideFromUser: false, strictEnv: true }),
            false,
        )
        assert.equal(
            isReusableGrokTerminal({ name: 'Grok', hideFromUser: true, strictEnv: false }),
            false,
        )
        assert.equal(
            isReusableGrokTerminal({ name: 'zsh', hideFromUser: true, strictEnv: true }),
            false,
        )
    })
})

describe('pickReusableGrokTerminal', () => {
    const shielded: Tab = { id: 'new', name: 'Grok', hideFromUser: true, strictEnv: true }
    const oldGrok: Tab = { id: 'old', name: 'Grok', hideFromUser: false, strictEnv: false }
    const titledShell: Tab = { id: 'shell', name: 'Grok', hideFromUser: false, strictEnv: true }

    it('prefers the active shielded tab', () => {
        const picked: Tab | undefined = pickReusableGrokTerminal(shielded, [oldGrok, shielded], infoOf)
        assert.equal(picked?.id, 'new')
    })

    it('skips an active unshielded Grok tab and uses an older shielded one', () => {
        const picked: Tab | undefined = pickReusableGrokTerminal(oldGrok, [shielded, oldGrok], infoOf)
        assert.equal(picked?.id, 'new')
    })

    it('opens a new tab when every Grok tab can still take activation scripts', () => {
        const picked: Tab | undefined = pickReusableGrokTerminal(
            titledShell,
            [oldGrok, titledShell],
            infoOf,
        )
        assert.equal(picked, undefined)
    })

    it('uses the latest shielded tab when none is active', () => {
        const older: Tab = { id: 'older', name: 'Grok', hideFromUser: true, strictEnv: true }
        const picked: Tab | undefined = pickReusableGrokTerminal(undefined, [older, oldGrok, shielded], infoOf)
        assert.equal(picked?.id, 'new')
    })
})

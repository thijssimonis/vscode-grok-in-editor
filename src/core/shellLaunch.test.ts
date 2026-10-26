import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { planGrokShellLaunch, type ShellLaunch } from './shellLaunch'

describe('planGrokShellLaunch', () => {
    it('keeps Grok as a child of sh so closing the tab can ask first', () => {
        const launch: ShellLaunch = planGrokShellLaunch('/Users/dev/.grok/bin/grok', ['--model', 'grok-4.7'], 'darwin', 'ask')

        assert.equal(launch.shellPath, '/bin/sh')
        assert.deepEqual(launch.shellArgs, [
            '-c',
            '/bin/sleep 86400 & keeper=$!; "$0" "$@"; status=$?; kill "$keeper" 2>/dev/null; exit "$status"',
            '/Users/dev/.grok/bin/grok',
            '--model',
            'grok-4.7',
        ])
    })

    it('passes no extra arguments when Grok is started on its own', () => {
        const launch: ShellLaunch = planGrokShellLaunch('/usr/bin/grok', [], 'linux', 'ask')

        assert.equal(launch.shellArgs[0], '-c')
        assert.equal(launch.shellArgs[2], '/usr/bin/grok')
        assert.equal(launch.shellArgs.length, 3)
    })

    it('quotes a Windows command so Grok stays a child of cmd', () => {
        const launch: ShellLaunch = planGrokShellLaunch(
            'C:\\Program Files\\grok.exe',
            ['--rules', 'use "bun"'],
            'win32',
            'ask'
        )

        assert.equal(launch.shellPath, 'cmd.exe')
        assert.deepEqual(launch.shellArgs, [
            '/d',
            '/s',
            '/c',
            '"C:\\Program Files\\grok.exe" --rules "use ""bun"""',
        ])
    })

    it('starts Grok directly when close confirmation is never', () => {
        const launch: ShellLaunch = planGrokShellLaunch('/usr/bin/grok', ['--minimal'], 'darwin', 'never')

        assert.equal(launch.shellPath, '/usr/bin/grok')
        assert.deepEqual(launch.shellArgs, ['--minimal'])
    })
})

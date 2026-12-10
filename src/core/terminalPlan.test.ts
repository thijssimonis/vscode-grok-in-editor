import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { planGrokTerminal, type TerminalPlan } from './terminalPlan'

describe('terminalPlan', () => {
    it('opens a new Grok tab in the active editor group and keeps it across reload', () => {
        const plan: TerminalPlan = planGrokTerminal({
            mode: 'open',
            grokPath: '/Users/dev/.grok/bin/grok',
            cwd: '/proj',
            env: {
                HOME: '/Users/dev',
                PATH: '/usr/bin',
                VIRTUAL_ENV: '/proj/.venv',
            },
        })

        assert.equal(plan.name, 'Grok')
        assert.equal(plan.shellPath, '/Users/dev/.grok/bin/grok')
        assert.deepEqual(plan.shellArgs, [])
        assert.equal(plan.cwd, '/proj')
        assert.equal(plan.isTransient, false)
        assert.equal(plan.hideFromUser, true)
        assert.equal(plan.strictEnv, true)
        assert.equal(plan.env.HOME, '/Users/dev')
        assert.equal(plan.env.PATH, '/usr/bin')
        assert.equal('VIRTUAL_ENV' in plan.env, false)
        assert.deepEqual(plan.location, { viewColumn: 'Active', preserveFocus: false })
        assert.notEqual(plan.location.viewColumn, 'Panel')
    })

    it('can open a Grok tab without stealing editor focus', () => {
        const plan: TerminalPlan = planGrokTerminal({
            mode: 'open',
            grokPath: '/usr/bin/grok',
            cwd: '/proj',
            preserveFocus: true,
        })

        assert.deepEqual(plan.location, { viewColumn: 'Active', preserveFocus: true })
        assert.deepEqual(plan.shellArgs, [])
    })

    it('opens a new action tab with extra args before the prompt', () => {
        const plan: TerminalPlan = planGrokTerminal({
            mode: 'action',
            grokPath: '/usr/bin/grok',
            cwd: '/proj',
            extraArgs: ['--minimal'],
            prompt: 'Fix the problem in src/a.ts',
            viewColumn: 'beside',
        })

        assert.equal(plan.name, 'Grok')
        assert.deepEqual(plan.shellArgs, ['--minimal', 'Fix the problem in src/a.ts'])
        assert.deepEqual(plan.location, { viewColumn: 'Beside', preserveFocus: false })
        assert.ok(!plan.shellArgs.includes('-p'))
        assert.ok(!plan.shellArgs.includes('--single'))
        assert.ok(!plan.shellArgs.includes('--always-approve'))
    })

    it('omits settings that are default, blank, or false', () => {
        const plan: TerminalPlan = planGrokTerminal({
            mode: 'open',
            grokPath: '/usr/bin/grok',
            cwd: '/proj',
            model: '   ',
            effort: 'default',
            permissionMode: ' default ',
            screenMode: '',
            rules: '  ',
            sandbox: '',
            disableWebSearch: false,
            noSubagents: false,
        })

        assert.deepEqual(plan.shellArgs, [])
        assert.ok(!plan.shellArgs.some((arg: string): boolean => arg === 'default' || arg.includes('default')))
    })

    it('passes one changed setting and nothing else', () => {
        const plan: TerminalPlan = planGrokTerminal({
            mode: 'open',
            grokPath: '/usr/bin/grok',
            cwd: '/proj',
            effort: 'high',
        })

        assert.deepEqual(plan.shellArgs, ['--effort', 'high'])
    })

    it('maps always-approve without a permission-mode flag', () => {
        const plan: TerminalPlan = planGrokTerminal({
            mode: 'open',
            grokPath: '/usr/bin/grok',
            cwd: '/proj',
            permissionMode: 'always-approve',
        })

        assert.deepEqual(plan.shellArgs, ['--always-approve'])
        assert.ok(!plan.shellArgs.includes('--permission-mode'))
    })

    it('passes auto as a permission mode', () => {
        const plan: TerminalPlan = planGrokTerminal({
            mode: 'open',
            grokPath: '/usr/bin/grok',
            cwd: '/proj',
            permissionMode: 'auto',
        })

        assert.deepEqual(plan.shellArgs, ['--permission-mode', 'auto'])
    })

    it('omits unknown permission, screen, and effort values', () => {
        const plan: TerminalPlan = planGrokTerminal({
            mode: 'open',
            grokPath: '/usr/bin/grok',
            cwd: '/proj',
            permissionMode: 'bypassPermissions',
            screenMode: 'split',
            effort: 'max',
        })

        assert.deepEqual(plan.shellArgs, [])
    })

    it('puts changed settings before extra args and the action prompt', () => {
        const plan: TerminalPlan = planGrokTerminal({
            mode: 'action',
            grokPath: '/usr/bin/grok',
            cwd: '/proj',
            model: ' grok-4.7 ',
            effort: 'xhigh',
            permissionMode: 'plan',
            screenMode: 'minimal',
            rules: ' Use bun. ',
            sandbox: 'workspace',
            disableWebSearch: true,
            noSubagents: true,
            extraArgs: ['--debug'],
            prompt: 'Fix the problem in src/a.ts',
        })

        assert.deepEqual(plan.shellArgs, [
            '--model',
            'grok-4.7',
            '--effort',
            'xhigh',
            '--permission-mode',
            'plan',
            '--minimal',
            '--rules',
            'Use bun.',
            '--sandbox',
            'workspace',
            '--disable-web-search',
            '--no-subagents',
            '--debug',
            'Fix the problem in src/a.ts',
        ])
        assert.ok(!plan.shellArgs.includes('-p'))
        assert.ok(!plan.shellArgs.includes('--single'))
    })

    it('keeps extra args for a setting that is still default', () => {
        const plan: TerminalPlan = planGrokTerminal({
            mode: 'open',
            grokPath: '/usr/bin/grok',
            cwd: '/proj',
            screenMode: 'default',
            effort: 'default',
            extraArgs: ['--minimal', '--effort', 'low'],
        })

        assert.deepEqual(plan.shellArgs, ['--minimal', '--effort', 'low'])
    })

    it('replaces a duplicate extra arg when the setting is changed', () => {
        const screen: TerminalPlan = planGrokTerminal({
            mode: 'open',
            grokPath: '/usr/bin/grok',
            cwd: '/proj',
            screenMode: 'fullscreen',
            extraArgs: ['--minimal'],
        })
        const model: TerminalPlan = planGrokTerminal({
            mode: 'open',
            grokPath: '/usr/bin/grok',
            cwd: '/proj',
            model: 'grok-4.7',
            extraArgs: ['--model', 'other', '-m', 'older'],
        })

        assert.deepEqual(screen.shellArgs, ['--fullscreen'])
        assert.deepEqual(model.shellArgs, ['--model', 'grok-4.7'])
    })

    it('drops headless and always-approve tokens from extra args', () => {
        const plan: TerminalPlan = planGrokTerminal({
            mode: 'action',
            grokPath: '/usr/bin/grok',
            cwd: '/proj',
            extraArgs: ['-p', 'headless prompt', '--single', 'again', '--always-approve', '--yolo', '--debug'],
            prompt: 'Explain this file',
        })

        assert.deepEqual(plan.shellArgs, ['--debug', 'Explain this file'])
        assert.ok(!plan.shellArgs.includes('-p'))
        assert.ok(!plan.shellArgs.includes('--single'))
        assert.ok(!plan.shellArgs.includes('--always-approve'))
        assert.ok(!plan.shellArgs.includes('--yolo'))
    })

    it('resumes a workspace session and drops a duplicate resume flag', () => {
        const plan: TerminalPlan = planGrokTerminal({
            mode: 'open',
            grokPath: '/usr/bin/grok',
            cwd: '/proj',
            model: 'grok-4.7',
            extraArgs: ['--resume', 'stale-id'],
            resumeSessionId: '01a17ac8-8cd5-7700-914d-5fdbe29e92b9',
        })

        assert.deepEqual(plan.shellArgs, ['--model', 'grok-4.7', '--resume', '01a17ac8-8cd5-7700-914d-5fdbe29e92b9'])
        assert.equal(plan.cwd, '/proj')
    })
})

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
    buildCommitMessagePrompt,
    parseCommitMessage,
    planCommitMessageArgs,
    selectCommitChanges,
    type CommitMessageInput,
    type CommitSources,
} from './commitMessage'

const emptySources: CommitSources = {
    stagedDiff: '',
    unstagedDiff: '',
    status: '',
    log: '',
}

describe('selectCommitChanges', () => {
    it('uses the staged diff when there is one', () => {
        const selected: CommitMessageInput | undefined = selectCommitChanges({
            ...emptySources,
            stagedDiff: 'diff --git a/src/a.ts b/src/a.ts\n+added\n',
            unstagedDiff: 'diff --git a/src/b.ts b/src/b.ts\n+other\n',
            log: 'feat: add current line or selection to Grok without sending\n',
        })

        assert.equal(selected?.kind, 'staged')
        assert.equal(selected?.log, 'feat: add current line or selection to Grok without sending')
        assert.match(selected?.diff ?? '', /src\/a\.ts/)
        assert.equal(selected?.diff.includes('src/b.ts'), false)
    })

    it('uses the working tree when nothing is staged', () => {
        const selected: CommitMessageInput | undefined = selectCommitChanges({
            ...emptySources,
            unstagedDiff: 'diff --git a/README.md b/README.md\n+docs\n',
            status: ' M README.md\n?? src/new.ts\n',
            log: 'fix: keep Grok tabs across VS Code reload',
        })

        assert.equal(selected?.kind, 'unstaged')
        assert.match(selected?.diff ?? '', /README\.md/)
        assert.match(selected?.diff ?? '', /src\/new\.ts/)
    })

    it('includes untracked file contents ahead of the tracked diff', () => {
        const selected: CommitMessageInput | undefined = selectCommitChanges({
            ...emptySources,
            unstagedDiff: 'diff --git a/README.md b/README.md\n+Source Control box\n',
            status: ' M README.md\n?? src/core/commitMessage.ts\n',
            untrackedFiles: [
                { path: 'src/core/commitMessage.ts', body: 'export function selectCommitChanges() {}' },
            ],
        })

        const diff: string = selected?.diff ?? ''
        assert.match(diff, /export function selectCommitChanges/)
        assert.ok(diff.indexOf('export function selectCommitChanges') < diff.indexOf('README.md'))
    })

    it('keeps a later file when an earlier diff is huge', () => {
        const selected: CommitMessageInput | undefined = selectCommitChanges({
            ...emptySources,
            unstagedDiff: 'tracked marker',
            untrackedFiles: [{ path: 'src/a.ts', body: 'y'.repeat(20001) }],
        })

        assert.match(selected?.diff ?? '', /tracked marker/)
        assert.match(selected?.diff ?? '', /\[diff truncated\]/)
    })

    it('uses untracked names when there is no diff', () => {
        const selected: CommitMessageInput | undefined = selectCommitChanges({
            ...emptySources,
            status: '?? media/icon.png\n',
        })

        assert.equal(selected?.kind, 'untracked')
        assert.equal(selected?.diff, 'Untracked files:\n?? media/icon.png')
        assert.equal(selected?.log, '')
    })

    it('returns nothing when the tree is clean', () => {
        assert.equal(selectCommitChanges(emptySources), undefined)
    })

    it('clips a very long diff', () => {
        const selected: CommitMessageInput | undefined = selectCommitChanges({
            ...emptySources,
            stagedDiff: 'x'.repeat(20001),
        })

        assert.match(selected?.diff ?? '', /\[diff truncated\]$/)
        assert.ok((selected?.diff.length ?? 0) < 20040)
    })
})

describe('buildCommitMessagePrompt', () => {
    it('asks for one line when recent subjects are one line', () => {
        const prompt: string = buildCommitMessagePrompt({
            kind: 'staged',
            log: 'feat: ask before closing a Grok tab\nfix: keep Grok tabs across VS Code reload',
            diff: 'diff --git a/src/a.ts b/src/a.ts',
        })

        assert.match(prompt, /When they are one line, answer with one line and no body/)
        assert.match(prompt, /feat: ask before closing a Grok tab/)
        assert.match(prompt, /Staged changes/)
        assert.match(prompt, /Reply with only the commit message/)
    })

    it('falls back to a conventional one-liner when there is no log', () => {
        const prompt: string = buildCommitMessagePrompt({
            kind: 'untracked',
            log: '',
            diff: 'Untracked files:\n?? src/a.ts',
        })

        assert.match(prompt, /There are no earlier commits/)
        assert.match(prompt, /Conventional Commits/)
        assert.equal(prompt.includes('Extra context'), false)
    })

    it('adds extra context when the setting is not blank', () => {
        const prompt: string = buildCommitMessagePrompt({
            kind: 'staged',
            log: 'feat: ask before closing a Grok tab',
            diff: 'diff --git a/src/a.ts b/src/a.ts',
            context: '  Mention the session sidebar.  ',
        })

        assert.match(prompt, /Extra context:\n\nMention the session sidebar\./)
        assert.ok(prompt.indexOf('Extra context') < prompt.indexOf('Staged changes'))
    })

    it('drops extra context that is only whitespace', () => {
        const prompt: string = buildCommitMessagePrompt({
            kind: 'staged',
            log: 'feat: ask before closing a Grok tab',
            diff: 'diff --git a/src/a.ts b/src/a.ts',
            context: ' \n\t ',
        })

        assert.equal(prompt.includes('Extra context'), false)
    })
})

describe('planCommitMessageArgs', () => {
    it('passes commit effort and leaves the model unset', () => {
        assert.deepEqual(planCommitMessageArgs({ promptFile: '/tmp/prompt.txt', effort: 'low' }), [
            '--prompt-file',
            '/tmp/prompt.txt',
            '--output-format',
            'plain',
            '--effort',
            'low',
            '--max-turns',
            '1',
            '--no-subagents',
            '--disable-web-search',
            '--verbatim',
            '--no-plan',
            '--system-prompt-override',
            'Reply with only the commit message.',
        ])
    })

    it('lets commit settings override the model and effort', () => {
        const args: string[] = planCommitMessageArgs({
            promptFile: '/tmp/prompt.txt',
            model: ' custom-model ',
            effort: 'high',
        })

        assert.deepEqual(args.slice(0, 8), [
            '--prompt-file',
            '/tmp/prompt.txt',
            '--output-format',
            'plain',
            '--model',
            'custom-model',
            '--effort',
            'high',
        ])
    })

    it('omits --exclude-workspace-context on the shell route', () => {
        const args: string[] = planCommitMessageArgs({ promptFile: '/tmp/prompt.txt', effort: 'low' })

        assert.equal(args.includes('--exclude-workspace-context'), false)
    })

    it('omits a default commit effort and a blank model', () => {
        const args: string[] = planCommitMessageArgs({
            promptFile: '/tmp/prompt.txt',
            model: '   ',
            effort: 'default',
        })

        assert.equal(args.includes('--model'), false)
        assert.equal(args.includes('--effort'), false)
    })
})

describe('parseCommitMessage', () => {
    it('keeps a one-line message', () => {
        assert.equal(parseCommitMessage('feat: add a commit message button\n'), 'feat: add a commit message button')
    })

    it('strips a fence, quotes, and a preamble', () => {
        const fenced: string = '```text\n"Here is the commit message:"\n\nfeat: add a commit message button\n```'
        assert.equal(
            parseCommitMessage('Here is the commit message:\n\nfeat: add a commit message button'),
            'feat: add a commit message button'
        )
        assert.equal(parseCommitMessage(fenced), 'feat: add a commit message button')
        assert.equal(parseCommitMessage('"feat: add a commit message button"'), 'feat: add a commit message button')
    })

    it('returns an empty string for a preamble with no message', () => {
        assert.equal(parseCommitMessage('Here is the commit message:'), '')
    })
})

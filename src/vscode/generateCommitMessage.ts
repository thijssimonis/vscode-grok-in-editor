import { execFile, type ChildProcess, type ExecFileException } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
    extensions,
    ProgressLocation,
    Uri,
    window,
    workspace,
    type CancellationToken,
    type Extension,
    type QuickPickItem,
    type WorkspaceConfiguration,
} from 'vscode'
import {
    buildCommitMessagePrompt,
    parseCommitMessage,
    planCommitMessageArgs,
    selectCommitChanges,
    untrackedPaths,
    type CommitMessageInput,
    type CommitSources,
    type UntrackedFile,
} from '../core/commitMessage'
import { resolveGrokPath, type ResolveGrokPathResult } from '../core/resolveGrokPath'

const INSTALL_HINT: string =
    'Install Grok with: curl -fsSL https://x.ai/cli/install.sh | bash — or set grok.cliPath to the binary.'

type GitRepository = {
    rootUri: Uri
    inputBox: { value: string }
}

type GitApi = {
    repositories: GitRepository[]
}

type GitExtensionExports = {
    getAPI(version: 1): GitApi
}

type RepoPick = QuickPickItem & { repo: GitRepository }

type CommandResult = {
    code: number
    stdout: string
    stderr: string
    cancelled: boolean
}

export async function generateCommitMessage(root: unknown, _groups?: unknown, token?: CancellationToken): Promise<void> {
    const git: GitApi | undefined = await gitApi()
    if (!git) {
        void window.showErrorMessage('The Git extension is not available.')
        return
    }
    const repo: GitRepository | undefined = await chooseRepository(git, root)
    if (!repo) {
        return
    }

    await window.withProgress(
        { location: ProgressLocation.SourceControl, title: 'Generating a commit message' },
        async (): Promise<void> => {
            await fillCommitMessage(repo, token)
        }
    )
}

async function fillCommitMessage(repo: GitRepository, token?: CancellationToken): Promise<void> {
    const cwd: string = repo.rootUri.fsPath
    const stagedDiff: string = await gitOutput(cwd, ['diff', '--cached', '--no-ext-diff'])
    const staged: boolean = stagedDiff.trim() !== ''
    const status: string = staged ? '' : await gitOutput(cwd, ['status', '--porcelain=v1', '-uall'])
    const sources: CommitSources = {
        stagedDiff,
        unstagedDiff: staged ? '' : await gitOutput(cwd, ['diff', '--no-ext-diff']),
        status,
        log: await gitOutput(cwd, ['log', '-15', '--pretty=format:%s']),
        untrackedFiles: staged ? [] : await loadUntrackedFiles(cwd, status),
    }
    const changes: CommitMessageInput | undefined = selectCommitChanges(sources)
    if (!changes) {
        void window.showInformationMessage('There are no changes to commit.')
        return
    }

    const config: WorkspaceConfiguration = workspace.getConfiguration('grok')
    const resolved: ResolveGrokPathResult = resolveGrokPath({ cliPath: config.get<string>('cliPath', '') })
    if (!resolved.ok) {
        void window.showErrorMessage(`Grok CLI not found. ${INSTALL_HINT}`)
        return
    }

    const prompt: string = buildCommitMessagePrompt({
        ...changes,
        context: config.get<string>('commitContext', ''),
    })
    const dir: string = await mkdtemp(path.join(tmpdir(), 'grok-commit-'))
    const promptFile: string = path.join(dir, 'prompt.txt')
    try {
        await writeFile(promptFile, prompt, 'utf8')
        const args: string[] = planCommitMessageArgs({
            promptFile,
            model: config.get<string>('commitModel', ''),
            effort: config.get<string>('commitEffort', 'low'),
        })
        const result: CommandResult = await run(resolved.path, args, cwd, 120000, token)
        if (result.cancelled || token?.isCancellationRequested) {
            return
        }
        if (result.code !== 0) {
            void window.showErrorMessage(failureText(result.stderr))
            return
        }
        const message: string = parseCommitMessage(result.stdout)
        if (message === '') {
            void window.showErrorMessage('Grok did not return a commit message.')
            return
        }
        repo.inputBox.value = message
    } finally {
        await rm(dir, { recursive: true, force: true })
    }
}

async function gitApi(): Promise<GitApi | undefined> {
    const extension: Extension<GitExtensionExports> | undefined = extensions.getExtension<GitExtensionExports>('vscode.git')
    if (!extension) {
        return undefined
    }
    if (!extension.isActive) {
        await extension.activate()
    }
    return extension.exports.getAPI(1)
}

async function chooseRepository(git: GitApi, root: unknown): Promise<GitRepository | undefined> {
    const rootPath: string | undefined = root instanceof Uri ? root.fsPath : undefined
    if (rootPath) {
        const match: GitRepository | undefined = git.repositories.find(
            (repo: GitRepository): boolean => repo.rootUri.fsPath === rootPath
        )
        if (match) {
            return match
        }
    }
    if (git.repositories.length === 1) {
        return git.repositories[0]
    }
    if (git.repositories.length === 0) {
        void window.showErrorMessage('Open a Git repository to generate a commit message.')
        return undefined
    }
    const picked: RepoPick | undefined = await window.showQuickPick(
        git.repositories.map(
            (repo: GitRepository): RepoPick => ({
                label: path.basename(repo.rootUri.fsPath),
                description: repo.rootUri.fsPath,
                repo,
            })
        ),
        { placeHolder: 'Repository for the commit message' }
    )
    return picked?.repo
}

async function loadUntrackedFiles(cwd: string, status: string): Promise<UntrackedFile[]> {
    const files: UntrackedFile[] = []
    for (const rel of untrackedPaths(status)) {
        if (!isSafeRelative(rel)) {
            continue
        }
        files.push({ path: rel, body: await readUntrackedBody(path.join(cwd, rel)) })
    }
    return files
}

function isSafeRelative(rel: string): boolean {
    if (rel === '' || path.isAbsolute(rel)) {
        return false
    }
    const normalized: string = path.normalize(rel)
    return normalized !== '..' && !normalized.startsWith(`..${path.sep}`) && !path.isAbsolute(normalized)
}

async function readUntrackedBody(filePath: string): Promise<string> {
    try {
        const data: Buffer = await readFile(filePath)
        if (data.includes(0)) {
            return '[binary file]'
        }
        const text: string = data.toString('utf8')
        if (text.length <= 12000) {
            return text
        }
        return `${text.slice(0, 12000)}\n\n[file truncated]`
    } catch {
        return '[unreadable file]'
    }
}

async function gitOutput(cwd: string, args: string[]): Promise<string> {
    const result: CommandResult = await run('git', args, cwd, 30000)
    return result.stdout.trim()
}

function run(command: string, args: string[], cwd: string, timeout: number, token?: CancellationToken): Promise<CommandResult> {
    return new Promise((resolve) => {
        const child: ChildProcess = execFile(
            command,
            args,
            { cwd, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024, timeout },
            (error, stdout, stderr) => {
                const cancelled: boolean = token?.isCancellationRequested === true
                const code: number = exitCode(error)
                resolve({
                    code,
                    stdout: String(stdout ?? ''),
                    stderr: String(stderr ?? ''),
                    cancelled,
                })
            }
        )
        token?.onCancellationRequested(() => {
            child.kill()
        })
    })
}

function exitCode(error: ExecFileException | null): number {
    if (!error) {
        return 0
    }
    return typeof error.code === 'number' ? error.code : 1
}

function failureText(stderr: string): string {
    const detail: string = stderr.trim().split(/\r?\n/).find((line: string): boolean => line.trim() !== '') ?? ''
    if (detail === '') {
        return 'Grok could not write a commit message.'
    }
    return `Grok could not write a commit message. ${detail}`
}

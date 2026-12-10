import { homedir } from 'node:os'
import path from 'node:path'
import {
    Disposable,
    EventEmitter,
    RelativePattern,
    ThemeColor,
    ThemeIcon,
    Uri,
    window,
    workspace,
    type Event,
    type TreeDataProvider,
    type TreeItem,
    type TreeView,
} from 'vscode'
import { listWorkspaceSessions, sessionFolderName, type WorkspaceSession } from '../core/workspaceSessions'

const REFRESH_MS: number = 300

export class GrokSessionProvider implements TreeDataProvider<WorkspaceSession>, Disposable {
    private readonly changes: EventEmitter<WorkspaceSession | undefined> = new EventEmitter()
    private readonly treeView: TreeView<WorkspaceSession>
    private readonly subscriptions: Disposable[] = []
    private watchers: Disposable[] = []
    private refreshTimer: ReturnType<typeof setTimeout> | undefined
    private sessions: WorkspaceSession[] = []

    readonly onDidChangeTreeData: Event<WorkspaceSession | undefined> = this.changes.event

    constructor() {
        this.treeView = window.createTreeView('grok.sessions', { treeDataProvider: this })
        this.subscriptions.push(this.changes, this.treeView)
        this.subscriptions.push(
            workspace.onDidChangeWorkspaceFolders((): void => {
                this.bindWatchers()
                this.refresh()
            }),
            this.treeView.onDidChangeVisibility((event): void => {
                if (event.visible) {
                    this.refresh()
                }
            })
        )
        this.bindWatchers()
        this.refresh()
    }

    refresh(): void {
        this.sessions = listWorkspaceSessions({
            grokHome: path.join(homedir(), '.grok'),
            workspacePaths: workspace.workspaceFolders?.map((folder): string => folder.uri.fsPath) ?? [],
        })
        const running: number = this.sessions.filter((session: WorkspaceSession): boolean => session.running).length
        this.treeView.badge =
            running > 0
                ? { value: running, tooltip: running === 1 ? '1 running session' : `${running} running sessions` }
                : undefined
        this.changes.fire(undefined)
    }

    getTreeItem(session: WorkspaceSession): TreeItem {
        const item: TreeItem = {
            id: session.id,
            label: session.title,
            description: session.running ? 'running' : session.modelId,
            tooltip: sessionTooltip(session),
            contextValue: 'grokSession',
            iconPath: new ThemeIcon(
                session.running ? 'circle-filled' : 'circle-outline',
                session.running ? new ThemeColor('charts.green') : undefined
            ),
            command: {
                command: 'grok.resumeSession',
                title: 'Resume Session',
                arguments: [session],
            },
        }
        return item
    }

    getChildren(): WorkspaceSession[] {
        return this.sessions
    }

    dispose(): void {
        if (this.refreshTimer !== undefined) {
            clearTimeout(this.refreshTimer)
        }
        this.disposeWatchers()
        for (const subscription of this.subscriptions) {
            subscription.dispose()
        }
    }

    private bindWatchers(): void {
        this.disposeWatchers()
        const grokHome: string = path.join(homedir(), '.grok')
        this.watchers.push(this.watch(Uri.file(grokHome), 'active_sessions.json'))
        for (const folder of workspace.workspaceFolders ?? []) {
            const sessionDir: string = path.join(grokHome, 'sessions', sessionFolderName(folder.uri.fsPath))
            this.watchers.push(this.watch(Uri.file(sessionDir), '*/summary.json'))
        }
    }

    private watch(base: Uri, pattern: string): Disposable {
        const watcher = workspace.createFileSystemWatcher(new RelativePattern(base, pattern))
        const schedule = (): void => {
            this.scheduleRefresh()
        }
        return Disposable.from(watcher, watcher.onDidChange(schedule), watcher.onDidCreate(schedule), watcher.onDidDelete(schedule))
    }

    private disposeWatchers(): void {
        for (const watcher of this.watchers) {
            watcher.dispose()
        }
        this.watchers = []
    }

    private scheduleRefresh(): void {
        if (this.refreshTimer !== undefined) {
            clearTimeout(this.refreshTimer)
        }
        this.refreshTimer = setTimeout((): void => {
            this.refreshTimer = undefined
            this.refresh()
        }, REFRESH_MS)
    }
}

export function sessionArgument(value: unknown): WorkspaceSession | undefined {
    if (typeof value !== 'object' || value === null) {
        return undefined
    }
    const session: Partial<WorkspaceSession> = value as Partial<WorkspaceSession>
    if (typeof session.id !== 'string' || session.id.trim() === '' || typeof session.cwd !== 'string' || session.cwd.trim() === '') {
        return undefined
    }
    return {
        id: session.id,
        folderName: typeof session.folderName === 'string' && session.folderName.trim() !== '' ? session.folderName : session.id,
        cwd: session.cwd,
        title: typeof session.title === 'string' ? session.title : session.id,
        updatedAt: typeof session.updatedAt === 'string' ? session.updatedAt : '',
        modelId: typeof session.modelId === 'string' ? session.modelId : '',
        running: session.running === true,
    }
}

function sessionTooltip(session: WorkspaceSession): string {
    const lines: string[] = [session.title]
    if (session.running) {
        lines.push('Running')
    }
    if (session.modelId !== '') {
        lines.push(session.modelId)
    }
    if (session.updatedAt !== '') {
        lines.push(session.updatedAt)
    }
    lines.push(session.cwd)
    return lines.join('\n')
}

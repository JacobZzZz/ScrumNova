import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  net,
  protocol,
  screen,
  shell
} from 'electron'
import { basename, join } from 'path'
import { pathToFileURL } from 'url'
import {
  archiveDoneCards,
  batchCreateCardsWithDetails,
  closeDatabase,
  countArchivedCards,
  createBoard,
  createCard,
  createCardLog,
  createEpic,
  createLinkAttachment,
  createSource,
  createSubtask,
  createSubtasksBatch,
  deleteAttachment,
  deleteBoard,
  deleteCard,
  deleteCardLog,
  deleteEpic,
  deleteSource,
  deleteSubtask,
  getAttachmentsDir,
  getCardDetail,
  getDbStatus,
  getImageAttachmentFilePath,
  getSettings,
  initDatabase,
  listArchivedCards,
  listBoards,
  listCards,
  listEpicCards,
  listEpics,
  listSources,
  reorderCards,
  reorderSubtasks,
  saveImageAttachment,
  saveImageAttachmentFromPath,
  searchCards,
  updateAttachmentOcrText,
  updateBoard,
  updateCard,
  updateEpic,
  updateSettings,
  updateSource,
  updateSubtask
} from './db'
import { recognizeImageText } from './ocr'
import { getResolvedLocalConfig } from './config'
import {
  aiBreakdownCardSubtasks,
  aiOrganizeRequirements,
  aiSummarizeAttachmentImage,
  aiSummarizeCardChangelog,
  testAiConnection
} from './ai'
import {
  checkSyncStatus,
  exportLocalBackupZipToFile,
  importLocalBackupZipFromFile,
  listLocalSnapshots,
  pullCloudSync,
  pushCloudSync,
  restoreLocalSnapshot,
  testSyncConnection
} from './sync'
import { setupApplicationMenu } from './menu'
import { destroyTray, initTray, refreshTray } from './tray'
import {
  buildPetStateSnapshot,
  destroyPetWindows,
  handlePetBubbleResize,
  handlePetDragEnd,
  handlePetDragMove,
  handlePetDragStart,
  handlePetHoverEnter,
  handlePetHoverLeave,
  handlePetOpenMain,
  initPetManager,
  resetPetPosition,
  showPetContextMenu,
  syncPetWindows
} from './pet'
import type {
  AiOrganizeInput,
  BatchCreateCardsInput,
  CardOrderPatch,
  CreateBoardInput,
  CreateCardInput,
  CreateEpicInput,
  CreateLinkAttachmentInput,
  CreateSourceInput,
  NavigateCommandPayload,
  QuickCaptureToAiPayload,
  SaveImageAttachmentInput,
  TestAiConnectionInput,
  TestSyncConnectionInput,
  UpdateAppSettingsInput,
  UpdateBoardInput,
  UpdateCardInput,
  UpdateEpicInput,
  UpdateSourceInput,
  UpdateSubtaskInput
} from '@shared/types'

let mainWindow: BrowserWindow | null = null
let quickWindow: BrowserWindow | null = null

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'scrumnova-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true
    }
  }
])

function broadcastDataChanged(): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send('app:data-changed')
    }
  }
  refreshTray()
  syncPetWindows()
}

function createMainWindow(): BrowserWindow {
  if (mainWindow && !mainWindow.isDestroyed()) {
    return mainWindow
  }

  const win = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: 'ScrumNova',
    backgroundColor: '#f1f5f9',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = null
    }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindow = win
  return win
}

function showMainWindow(): BrowserWindow {
  const win = createMainWindow()
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
  return win
}

function navigateMainWindow(payload: NavigateCommandPayload): void {
  const isExisting = Boolean(mainWindow && !mainWindow.isDestroyed())
  const win = showMainWindow()
  if (isExisting && !win.webContents.isLoading()) {
    win.webContents.send('app:navigate', payload)
  } else {
    win.webContents.once('did-finish-load', () => {
      win.webContents.send('app:navigate', payload)
    })
  }
}

function ensureQuickCaptureWindow(): BrowserWindow {
  if (quickWindow && !quickWindow.isDestroyed()) {
    return quickWindow
  }

  const win = new BrowserWindow({
    width: 580,
    height: 268,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  if (process.platform === 'darwin') {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    win.setAlwaysOnTop(true, 'floating')
  }

  win.on('blur', () => {
    if (!win.isDestroyed() && win.isVisible()) {
      win.hide()
    }
  })

  win.on('closed', () => {
    if (quickWindow === win) {
      quickWindow = null
    }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#quick-capture`)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'quick-capture' })
  }

  quickWindow = win
  return win
}

function openQuickCaptureWindow(): void {
  const win = ensureQuickCaptureWindow()
  const cursor = screen.getCursorScreenPoint()
  const display = screen.getDisplayNearestPoint(cursor)
  const { x, y, width, height } = display.workArea
  const winWidth = 580
  const posX = Math.round(x + (width - winWidth) / 2)
  const posY = Math.round(y + Math.max(72, height * 0.16))

  win.setPosition(posX, posY, false)
  win.webContents.send('app:data-changed')
  win.show()
  win.focus()
}

function toggleQuickCaptureWindow(): void {
  if (quickWindow && !quickWindow.isDestroyed() && quickWindow.isVisible()) {
    quickWindow.hide()
  } else {
    openQuickCaptureWindow()
  }
}

function registerGlobalCaptureShortcut(accelerator: string): boolean {
  globalShortcut.unregisterAll()
  try {
    return globalShortcut.register(accelerator, () => {
      toggleQuickCaptureWindow()
    })
  } catch {
    return false
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('db:status', () => getDbStatus())
  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:update', (_event, input: UpdateAppSettingsInput) => {
    const prev = getSettings()
    const updated = updateSettings(input)
    if (
      input.quickCaptureShortcut &&
      input.quickCaptureShortcut !== prev.quickCaptureShortcut
    ) {
      const ok = registerGlobalCaptureShortcut(updated.quickCaptureShortcut)
      if (!ok) {
        // 恢复原快捷键并提示失败
        updateSettings({ quickCaptureShortcut: prev.quickCaptureShortcut })
        registerGlobalCaptureShortcut(prev.quickCaptureShortcut)
        throw new Error(`快捷键 ${input.quickCaptureShortcut} 注册失败或已被系统占用`)
      }
    }
    broadcastDataChanged()
    return updated
  })

  ipcMain.handle('ai:test-connection', (_event, input: TestAiConnectionInput) =>
    testAiConnection(input)
  )
  ipcMain.handle('ai:organize', (_event, input: AiOrganizeInput) =>
    aiOrganizeRequirements(input)
  )
  ipcMain.handle('ai:breakdown-subtasks', async (_event, cardId: string) => {
    const titles = await aiBreakdownCardSubtasks(cardId)
    const created = createSubtasksBatch(cardId, titles)
    broadcastDataChanged()
    return created
  })
  ipcMain.handle('ai:summarize-attachment', async (_event, attachmentId: string) => {
    const updated = await aiSummarizeAttachmentImage(attachmentId)
    broadcastDataChanged()
    return updated
  })
  ipcMain.handle('ai:summarize-changelog', (_event, cardId: string, rawText: string) =>
    aiSummarizeCardChangelog(cardId, rawText)
  )
  ipcMain.handle('cards:batch-create', (_event, input: BatchCreateCardsInput) => {
    const created = batchCreateCardsWithDetails(input)
    broadcastDataChanged()
    return created
  })
  ipcMain.handle('window:quick-to-ai', (_event, payload: QuickCaptureToAiPayload) => {
    if (quickWindow && !quickWindow.isDestroyed()) {
      quickWindow.hide()
    }
    navigateMainWindow({
      type: 'open-ai-organize',
      boardId: payload.boardId,
      initialText: payload.rawText,
      initialImages: payload.imageDataUrls
    })
  })
  ipcMain.handle('sync:pick-folder', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = {
      title: '选择网盘同步文件夹（如 iCloud / OneDrive / 坚果云目录）',
      properties: ['openDirectory', 'createDirectory']
    }
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) {
      return null
    }
    return result.filePaths[0]
  })
  ipcMain.handle('sync:test-connection', (_event, input: TestSyncConnectionInput) =>
    testSyncConnection(input)
  )
  ipcMain.handle('sync:status', () => checkSyncStatus())
  ipcMain.handle('sync:push', async (_event, force?: boolean) => {
    const res = await pushCloudSync(Boolean(force))
    if (res.status === 'ok') {
      broadcastDataChanged()
    }
    return res
  })
  ipcMain.handle('sync:pull', async () => {
    const res = await pullCloudSync()
    if (res.status === 'ok') {
      broadcastDataChanged()
    }
    return res
  })
  ipcMain.handle('sync:export-zip', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const now = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(
      now.getHours()
    )}${pad(now.getMinutes())}`
    const options: Electron.SaveDialogOptions = {
      title: '导出 ScrumNova 完整离线备份包 (.zip)',
      defaultPath: `ScrumNova-Backup-${stamp}.zip`,
      filters: [{ name: 'ZIP 备份包', extensions: ['zip'] }]
    }
    const result = win
      ? await dialog.showSaveDialog(win, options)
      : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) {
      return { canceled: true }
    }
    exportLocalBackupZipToFile(result.filePath)
    return {
      canceled: false,
      filePath: result.filePath,
      message: `完整备份包已导出 ✓`
    }
  })
  ipcMain.handle('sync:import-zip', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = {
      title: '选择要恢复的 ScrumNova 备份压缩包 (.zip)',
      properties: ['openFile'],
      filters: [{ name: 'ZIP 备份包', extensions: ['zip'] }]
    }
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true }
    }
    try {
      const stats = importLocalBackupZipFromFile(result.filePaths[0])
      broadcastDataChanged()
      return {
        canceled: false,
        ok: true,
        message: `恢复完成 ✓（共恢复 ${stats.boardCount} 个空间、${stats.cardCount} 张卡片、${stats.restoredImages} 张截图；原本地状态已自动留存回退快照）`
      }
    } catch (err) {
      return {
        canceled: false,
        ok: false,
        message: err instanceof Error ? err.message : '导入备份包失败'
      }
    }
  })
  ipcMain.handle('sync:list-snapshots', () => listLocalSnapshots())
  ipcMain.handle('sync:restore-snapshot', (_event, snapshotId: string) => {
    const res = restoreLocalSnapshot(snapshotId)
    if (res.status === 'ok') {
      broadcastDataChanged()
    }
    return res
  })
  ipcMain.handle('shell:open-data-dir', async () => {
    await shell.openPath(app.getPath('userData'))
  })

  ipcMain.handle('boards:list', () => listBoards())
  ipcMain.handle('boards:create', (_event, input: CreateBoardInput) => {
    const res = createBoard(input)
    broadcastDataChanged()
    return res
  })
  ipcMain.handle('boards:update', (_event, input: UpdateBoardInput) => {
    const res = updateBoard(input)
    broadcastDataChanged()
    return res
  })
  ipcMain.handle('boards:delete', (_event, id: string) => {
    deleteBoard(id)
    broadcastDataChanged()
  })

  ipcMain.handle('sources:list', () => listSources())
  ipcMain.handle('sources:create', (_event, input: CreateSourceInput) => {
    const res = createSource(input)
    broadcastDataChanged()
    return res
  })
  ipcMain.handle('sources:update', (_event, input: UpdateSourceInput) => {
    const res = updateSource(input)
    broadcastDataChanged()
    return res
  })
  ipcMain.handle('sources:delete', (_event, id: string) => {
    deleteSource(id)
    broadcastDataChanged()
  })

  ipcMain.handle('epics:list', (_event, boardId: string) => listEpics(boardId))
  ipcMain.handle('epics:cards', (_event, epicId: string) => listEpicCards(epicId))
  ipcMain.handle('epics:create', (_event, input: CreateEpicInput) => {
    const res = createEpic(input)
    broadcastDataChanged()
    return res
  })
  ipcMain.handle('epics:update', (_event, input: UpdateEpicInput) => {
    const res = updateEpic(input)
    broadcastDataChanged()
    return res
  })
  ipcMain.handle('epics:delete', (_event, id: string) => {
    deleteEpic(id)
    broadcastDataChanged()
  })

  ipcMain.handle('cards:list', (_event, boardId: string, includeArchived?: boolean) =>
    listCards(boardId, includeArchived)
  )
  ipcMain.handle('cards:list-archived', (_event, boardId: string) => listArchivedCards(boardId))
  ipcMain.handle('cards:count-archived', (_event, boardId: string) => countArchivedCards(boardId))
  ipcMain.handle('cards:archive-done', (_event, boardId: string) => {
    const count = archiveDoneCards(boardId)
    broadcastDataChanged()
    return count
  })
  ipcMain.handle('cards:search', (_event, query: string) => searchCards(query))
  ipcMain.handle('cards:detail', (_event, cardId: string) => getCardDetail(cardId))
  ipcMain.handle('cards:create', (_event, input: CreateCardInput) => {
    const res = createCard(input)
    broadcastDataChanged()
    return res
  })
  ipcMain.handle('cards:update', (_event, input: UpdateCardInput) => {
    const res = updateCard(input)
    broadcastDataChanged()
    return res
  })
  ipcMain.handle('cards:reorder', (_event, patches: CardOrderPatch[]) => {
    reorderCards(patches)
    broadcastDataChanged()
  })
  ipcMain.handle('cards:delete', (_event, id: string) => {
    deleteCard(id)
    broadcastDataChanged()
  })

  ipcMain.handle('subtasks:create', (_event, cardId: string, title: string) => {
    const res = createSubtask(cardId, title)
    broadcastDataChanged()
    return res
  })
  ipcMain.handle('subtasks:update', (_event, input: UpdateSubtaskInput) => {
    const res = updateSubtask(input)
    broadcastDataChanged()
    return res
  })
  ipcMain.handle('subtasks:reorder', (_event, cardId: string, orderedIds: string[]) =>
    reorderSubtasks(cardId, orderedIds)
  )
  ipcMain.handle('subtasks:delete', (_event, id: string) => {
    deleteSubtask(id)
    broadcastDataChanged()
  })

  ipcMain.handle('logs:create', (_event, cardId: string, content: string) => {
    const res = createCardLog(cardId, content)
    broadcastDataChanged()
    return res
  })
  ipcMain.handle('logs:delete', (_event, id: string) => {
    deleteCardLog(id)
    broadcastDataChanged()
  })

  ipcMain.handle('attachments:save-image', (_event, input: SaveImageAttachmentInput) => {
    const res = saveImageAttachment(input)
    broadcastDataChanged()
    return res
  })
  ipcMain.handle('attachments:pick-image', async (event, cardId: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const result = win
      ? await dialog.showOpenDialog(win, {
          properties: ['openFile'],
          filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }]
        })
      : await dialog.showOpenDialog({
          properties: ['openFile'],
          filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }]
        })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }
    const res = saveImageAttachmentFromPath(cardId, result.filePaths[0])
    broadcastDataChanged()
    return res
  })
  ipcMain.handle('attachments:create-link', (_event, input: CreateLinkAttachmentInput) => {
    const res = createLinkAttachment(input)
    broadcastDataChanged()
    return res
  })
  ipcMain.handle('attachments:extract-text', async (_event, attachmentId: string) => {
    const filePath = getImageAttachmentFilePath(attachmentId)
    const recognized = await recognizeImageText(filePath)
    return updateAttachmentOcrText(attachmentId, recognized)
  })
  ipcMain.handle(
    'attachments:update-ocr',
    (_event, attachmentId: string, ocrText: string) => updateAttachmentOcrText(attachmentId, ocrText)
  )
  ipcMain.handle('attachments:delete', (_event, id: string) => {
    deleteAttachment(id)
    broadcastDataChanged()
  })

  ipcMain.handle('shell:open-external', async (_event, url: string) => {
    if (!/^https?:\/\//i.test(url)) {
      throw new Error('Only http/https URLs are supported')
    }
    await shell.openExternal(url)
  })

  ipcMain.handle('window:open-quick-capture', () => {
    openQuickCaptureWindow()
  })
  ipcMain.handle('window:hide-quick-capture', () => {
    if (quickWindow && !quickWindow.isDestroyed()) {
      quickWindow.hide()
    }
  })

  ipcMain.handle('pet:get-state', () => buildPetStateSnapshot())
  ipcMain.on('pet:hover-enter', (_event, source: 'pet' | 'bubble') => {
    handlePetHoverEnter(source)
  })
  ipcMain.on('pet:hover-leave', (_event, source: 'pet' | 'bubble') => {
    handlePetHoverLeave(source)
  })
  ipcMain.on('pet:drag-start', () => {
    handlePetDragStart()
  })
  ipcMain.on('pet:drag-move', (_event, dx: number, dy: number) => {
    handlePetDragMove(dx, dy)
  })
  ipcMain.on('pet:drag-end', () => {
    handlePetDragEnd()
  })
  ipcMain.on('pet:bubble-resize', (_event, height: number) => {
    handlePetBubbleResize(height)
  })
  ipcMain.handle('pet:open-main', (_event, card?: { boardId: string; cardId: string }) => {
    handlePetOpenMain(card)
  })
  ipcMain.on('pet:context-menu', () => {
    showPetContextMenu()
  })
  ipcMain.handle('pet:reset-position', () => {
    resetPetPosition()
  })
}

app.setName('ScrumNova')

const gotSingleLock = app.requestSingleInstanceLock()
if (!gotSingleLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showMainWindow()
  })

  app.whenReady().then(() => {
    initDatabase()

    protocol.handle('scrumnova-media', (request) => {
      const url = new URL(request.url)
      const fileName = basename(decodeURIComponent(url.pathname))
      const filePath = join(getAttachmentsDir(), fileName)
      return net.fetch(pathToFileURL(filePath).toString())
    })

    registerIpcHandlers()
    setupApplicationMenu({
      onOpenQuickCapture: () => openQuickCaptureWindow(),
      onNavigateMainWindow: (payload) => navigateMainWindow(payload)
    })
    createMainWindow()
    ensureQuickCaptureWindow()

    const settings = getSettings()
    registerGlobalCaptureShortcut(settings.quickCaptureShortcut)

    initTray({
      onShowMainWindow: () => showMainWindow(),
      onOpenQuickCapture: () => openQuickCaptureWindow(),
      onNavigateMainWindow: (payload) => navigateMainWindow(payload),
      onNotifyDataChanged: () => broadcastDataChanged(),
      onSyncPet: () => syncPetWindows()
    })

    initPetManager({
      onShowMainWindow: () => showMainWindow(),
      onNavigateMainWindow: (payload) => navigateMainWindow(payload),
      onNotifyDataChanged: () => broadcastDataChanged()
    })

    app.on('activate', () => {
      showMainWindow()
    })
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

let quitSyncHandled = false

app.on('before-quit', (event) => {
  if (quitSyncHandled) return
  const cfg = getResolvedLocalConfig()
  if (!cfg.syncAutoOnQuit || cfg.syncMode === 'off') {
    quitSyncHandled = true
    return
  }

  event.preventDefault()
  quitSyncHandled = true
  void pushCloudSync(false, 5000).finally(() => {
    app.quit()
  })
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
  destroyPetWindows()
  destroyTray()
  closeDatabase()
})

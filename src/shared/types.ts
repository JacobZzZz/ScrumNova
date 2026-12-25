export type CardStatus = 'inbox' | 'todo' | 'doing' | 'blocked' | 'done'
export type EpicStatus = 'active' | 'done'
export type CardSource = string
export type CardPriority = 'P0' | 'P1' | 'P2' | 'P3' | 'P4' | 'P5'
export type AttachmentType = 'image' | 'link'

export type AiProviderType = 'deepseek' | 'gemini'
export type SyncModeType = 'off' | 'folder' | 'webdav'
export type PetCharacterId = 'bot' | 'shiba' | 'capy' | 'ginger' | 'panda' | 'penguin' | 'duck'
export type PetDisplayMode = 'pet' | 'orb'
export type PetTaskScope = 'current' | 'all'

export interface PetDoingItem {
  id: string
  boardId: string
  boardName: string
  boardColor: string
  title: string
  priority: CardPriority
  isUrgentInsert: boolean
  estimateHours: number | null
  dueDate: string | null
  nextStep: string
  subtaskTotal: number
  subtaskDone: number
}

export interface PetStateSnapshot {
  enabled: boolean
  displayMode: PetDisplayMode
  character: PetCharacterId
  scope: PetTaskScope
  size: number
  activeBoardName: string
  activeBoardColor: string
  doingItems: PetDoingItem[]
  todoCount: number
}

export interface Board {
  id: string
  name: string
  color: string
  weeklyLimitHours: number
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface SourceConfig {
  id: string
  name: string
  color: string
  sortOrder: number
  createdAt: string
}

export interface Epic {
  id: string
  boardId: string
  title: string
  description: string
  color: string
  status: EpicStatus
  sortOrder: number
  totalCards: number
  doneCards: number
  totalHours: number
  doneHours: number
  createdAt: string
  updatedAt: string
}

export interface Card {
  id: string
  boardId: string
  epicId: string | null
  epicTitle: string | null
  epicColor: string | null
  title: string
  status: CardStatus
  source: CardSource
  priority: CardPriority
  isUrgentInsert: boolean
  estimateHours: number | null
  dueDate: string | null
  nextStep: string
  description: string
  sortOrder: number
  isArchived: boolean
  completedAt: string | null
  subtaskTotal: number
  subtaskDone: number
  attachmentCount: number
  coverImage: string | null
  logCount: number
  createdAt: string
  updatedAt: string
}

export interface Subtask {
  id: string
  cardId: string
  title: string
  isDone: boolean
  sortOrder: number
  createdAt: string
}

export interface CardLog {
  id: string
  cardId: string
  content: string
  createdAt: string
}

export interface Attachment {
  id: string
  cardId: string
  type: AttachmentType
  name: string
  value: string
  ocrText: string
  createdAt: string
}

export interface CardDetail {
  card: Card
  subtasks: Subtask[]
  logs: CardLog[]
  attachments: Attachment[]
}

export type SearchMatchField =
  | '最近更新'
  | '标题'
  | '下一步'
  | '需求详情'
  | '子任务'
  | '变更小记'
  | '截图OCR/附件'

export interface SearchResultItem {
  card: Card
  boardName: string
  boardColor: string
  matchField: SearchMatchField
  matchSnippet: string
}

export interface AppSettings {
  quickCaptureShortcut: string
  activeBoardId: string

  aiProvider: AiProviderType
  geminiModel: string
  geminiBaseUrl: string
  hasGeminiApiKey: boolean
  geminiApiKeyMask: string
  deepseekModel: string
  deepseekBaseUrl: string
  hasDeepseekApiKey: boolean
  deepseekApiKeyMask: string
  aiRolePrompt: string

  syncMode: SyncModeType
  syncAutoOnQuit: boolean
  syncFolderPath: string
  webdavUrl: string
  webdavUsername: string
  hasWebdavPassword: boolean
  webdavPasswordMask: string
  lastSyncId: string
  lastSyncAt: string
  lastSyncDevice: string

  petEnabled: boolean
  petDisplayMode: PetDisplayMode
  petCharacter: PetCharacterId
  petTaskScope: PetTaskScope
  petSize: number
  petPosX: number | null
  petPosY: number | null
}

export interface UpdateAppSettingsInput {
  quickCaptureShortcut?: string
  activeBoardId?: string

  aiProvider?: AiProviderType
  geminiModel?: string
  geminiBaseUrl?: string
  geminiApiKey?: string
  deepseekModel?: string
  deepseekBaseUrl?: string
  deepseekApiKey?: string
  aiRolePrompt?: string

  syncMode?: SyncModeType
  syncAutoOnQuit?: boolean
  syncFolderPath?: string
  webdavUrl?: string
  webdavUsername?: string
  webdavPassword?: string

  petEnabled?: boolean
  petDisplayMode?: PetDisplayMode
  petCharacter?: PetCharacterId
  petTaskScope?: PetTaskScope
  petSize?: number
  petPosX?: number | null
  petPosY?: number | null
}

export interface ConnectionTestResult {
  ok: boolean
  message: string
}

export interface TestAiConnectionInput {
  provider: AiProviderType
  model?: string
  baseUrl?: string
  apiKey?: string
}

export interface TestSyncConnectionInput {
  mode: SyncModeType
  folderPath?: string
  webdavUrl?: string
  webdavUsername?: string
  webdavPassword?: string

  petEnabled?: boolean
  petDisplayMode?: PetDisplayMode
  petCharacter?: PetCharacterId
  petTaskScope?: PetTaskScope
  petSize?: number
  petPosX?: number | null
  petPosY?: number | null
}

export interface RemoteSyncManifest {
  version: number
  syncId: string
  updatedAt: string
  deviceName: string
  boardCount: number
  cardCount: number
  attachments: string[]
}

export interface SyncStatusInfo {
  mode: SyncModeType
  configured: boolean
  lastSyncId: string
  lastSyncAt: string
  lastSyncDevice: string
  hasLocalUnsyncedChanges: boolean
  remoteManifest: RemoteSyncManifest | null
  hasRemoteUpdate: boolean
  error?: string
}

export interface SyncActionResult {
  status: 'ok' | 'conflict' | 'error'
  message: string
  manifest?: RemoteSyncManifest
  uploadedAttachments?: number
  downloadedAttachments?: number
}

export interface LocalBackupSnapshot {
  id: string
  reason: string
  createdAt: string
  boardCount: number
  cardCount: number
}

export interface AiDraftCard {
  title: string
  source: CardSource
  priority: CardPriority
  isUrgentInsert: boolean
  estimateHours: number | null
  nextStep: string
  description: string
  subtasks: string[]
}

export interface AiOrganizeInput {
  rawText: string
  imageDataUrls?: string[]
  epicContext?: {
    title: string
    description: string
  }
}

export interface AiOrganizeResult {
  provider: AiProviderType
  model: string
  usedLocalOcr: boolean
  cards: AiDraftCard[]
}

export interface BatchCreateCardItemInput {
  boardId: string
  epicId?: string | null
  title: string
  status: CardStatus
  source: CardSource
  priority: CardPriority
  isUrgentInsert: boolean
  estimateHours: number | null
  nextStep: string
  description: string
  subtasks: string[]
}

export interface BatchCreateCardsInput {
  items: BatchCreateCardItemInput[]
  attachImageDataUrls?: string[]
}

export interface AiChangelogSummaryResult {
  logSummary: string
  suggestedNextStep: string
}

export interface QuickCaptureToAiPayload {
  boardId?: string
  rawText: string
  imageDataUrls: string[]
}

export interface NavigateCommandPayload {
  type:
    | 'open-card'
    | 'open-search'
    | 'open-new-card'
    | 'open-ai-organize'
    | 'toggle-backlog'
    | 'open-archive'
    | 'open-settings'
  boardId?: string
  cardId?: string
  initialText?: string
  initialImages?: string[]
  settingsTab?: 'ai' | 'sync' | 'pet' | 'general'
}

export interface CreateBoardInput {
  name: string
  color?: string
  weeklyLimitHours?: number
}

export interface UpdateBoardInput {
  id: string
  name?: string
  color?: string
  weeklyLimitHours?: number
}

export interface CreateSourceInput {
  name: string
  color: string
}

export interface UpdateSourceInput {
  id: string
  name?: string
  color?: string
}

export interface CreateEpicInput {
  boardId: string
  title: string
  description?: string
  color?: string
}

export interface UpdateEpicInput {
  id: string
  title?: string
  description?: string
  color?: string
  status?: EpicStatus
  sortOrder?: number
}

export interface CreateCardInput {
  boardId: string
  epicId?: string | null
  title: string
  status?: CardStatus
  source?: CardSource
  priority?: CardPriority
  isUrgentInsert?: boolean
  estimateHours?: number | null
  dueDate?: string | null
  nextStep?: string
  description?: string
}

export interface UpdateCardInput {
  id: string
  epicId?: string | null
  title?: string
  status?: CardStatus
  source?: CardSource
  priority?: CardPriority
  isUrgentInsert?: boolean
  estimateHours?: number | null
  dueDate?: string | null
  nextStep?: string
  description?: string
  sortOrder?: number
  isArchived?: boolean
}

export interface CardOrderPatch {
  id: string
  status: CardStatus
  sortOrder: number
}

export interface UpdateSubtaskInput {
  id: string
  title?: string
  isDone?: boolean
  sortOrder?: number
}

export interface SaveImageAttachmentInput {
  cardId: string
  dataUrl: string
  name?: string
}

export interface CreateLinkAttachmentInput {
  cardId: string
  name: string
  url: string
}

export interface DbStatusInfo {
  dbPath: string
  boardCount: number
  cardCount: number
  sqliteVersion: string
}

export interface ScrumNovaApi {
  getDbStatus: () => Promise<DbStatusInfo>
  getSettings: () => Promise<AppSettings>
  updateSettings: (input: UpdateAppSettingsInput) => Promise<AppSettings>

  testAiConnection: (input: TestAiConnectionInput) => Promise<ConnectionTestResult>
  aiOrganizeRequirements: (input: AiOrganizeInput) => Promise<AiOrganizeResult>
  aiBreakdownSubtasks: (cardId: string) => Promise<Subtask[]>
  aiSummarizeAttachment: (attachmentId: string) => Promise<Attachment>
  aiSummarizeChangelog: (cardId: string, rawText: string) => Promise<AiChangelogSummaryResult>
  batchCreateCards: (input: BatchCreateCardsInput) => Promise<Card[]>
  openAiOrganizeFromQuickCapture: (payload: QuickCaptureToAiPayload) => Promise<void>

  pickSyncFolder: () => Promise<string | null>
  testSyncConnection: (input: TestSyncConnectionInput) => Promise<ConnectionTestResult>
  checkSyncStatus: () => Promise<SyncStatusInfo>
  pushCloudSync: (force?: boolean) => Promise<SyncActionResult>
  pullCloudSync: () => Promise<SyncActionResult>
  exportBackupZip: () => Promise<{ canceled: boolean; filePath?: string; message?: string }>
  importBackupZip: () => Promise<{ canceled: boolean; ok?: boolean; message?: string }>
  listLocalSnapshots: () => Promise<LocalBackupSnapshot[]>
  restoreLocalSnapshot: (snapshotId: string) => Promise<SyncActionResult>
  openDataDirectory: () => Promise<void>

  listBoards: () => Promise<Board[]>
  createBoard: (input: CreateBoardInput) => Promise<Board>
  updateBoard: (input: UpdateBoardInput) => Promise<Board>
  deleteBoard: (id: string) => Promise<void>

  listSources: () => Promise<SourceConfig[]>
  createSource: (input: CreateSourceInput) => Promise<SourceConfig>
  updateSource: (input: UpdateSourceInput) => Promise<SourceConfig>
  deleteSource: (id: string) => Promise<void>

  listEpics: (boardId: string) => Promise<Epic[]>
  listEpicCards: (epicId: string) => Promise<Card[]>
  createEpic: (input: CreateEpicInput) => Promise<Epic>
  updateEpic: (input: UpdateEpicInput) => Promise<Epic>
  deleteEpic: (id: string) => Promise<void>

  listCards: (boardId: string, includeArchived?: boolean) => Promise<Card[]>
  listArchivedCards: (boardId: string) => Promise<Card[]>
  countArchivedCards: (boardId: string) => Promise<number>
  archiveDoneCards: (boardId: string) => Promise<number>
  searchCards: (query: string) => Promise<SearchResultItem[]>
  getCardDetail: (cardId: string) => Promise<CardDetail>
  createCard: (input: CreateCardInput) => Promise<Card>
  updateCard: (input: UpdateCardInput) => Promise<Card>
  reorderCards: (patches: CardOrderPatch[]) => Promise<void>
  deleteCard: (id: string) => Promise<void>

  createSubtask: (cardId: string, title: string) => Promise<Subtask>
  updateSubtask: (input: UpdateSubtaskInput) => Promise<Subtask>
  reorderSubtasks: (cardId: string, orderedIds: string[]) => Promise<Subtask[]>
  deleteSubtask: (id: string) => Promise<void>

  createCardLog: (cardId: string, content: string) => Promise<CardLog>
  deleteCardLog: (id: string) => Promise<void>

  saveImageAttachment: (input: SaveImageAttachmentInput) => Promise<Attachment>
  pickImageAttachment: (cardId: string) => Promise<Attachment | null>
  createLinkAttachment: (input: CreateLinkAttachmentInput) => Promise<Attachment>
  extractAttachmentText: (attachmentId: string) => Promise<Attachment>
  updateAttachmentOcrText: (attachmentId: string, ocrText: string) => Promise<Attachment>
  deleteAttachment: (id: string) => Promise<void>
  openExternalLink: (url: string) => Promise<void>

  openQuickCapture: () => Promise<void>
  hideQuickCapture: () => Promise<void>

  getPetState: () => Promise<PetStateSnapshot>
  petHoverEnter: (source: 'pet' | 'bubble') => void
  petHoverLeave: (source: 'pet' | 'bubble') => void
  petDragStart: () => void
  petDragMove: (dx: number, dy: number) => void
  petDragEnd: () => void
  petBubbleResize: (height: number) => void
  petOpenMain: (card?: { boardId: string; cardId: string }) => Promise<void>
  petShowContextMenu: () => void
  petResetPosition: () => Promise<void>

  onDataChanged: (callback: () => void) => () => void
  onNavigateCommand: (callback: (payload: NavigateCommandPayload) => void) => () => void
}

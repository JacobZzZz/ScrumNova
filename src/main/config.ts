import { app, safeStorage } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import type {
  AiProviderType,
  AppSettings,
  PetCharacterId,
  PetDisplayMode,
  PetTaskScope,
  SyncModeType,
  UpdateAppSettingsInput
} from '@shared/types'

const VALID_PET_CHARACTERS: PetCharacterId[] = [
  'bot',
  'shiba',
  'capy',
  'ginger',
  'panda',
  'penguin',
  'duck'
]
const VALID_PET_DISPLAY_MODES: PetDisplayMode[] = ['pet', 'orb']
const VALID_PET_TASK_SCOPES: PetTaskScope[] = ['current', 'all']

function normalizePetCharacter(value: unknown): PetCharacterId {
  return VALID_PET_CHARACTERS.includes(value as PetCharacterId)
    ? (value as PetCharacterId)
    : 'bot'
}

function normalizePetDisplayMode(value: unknown): PetDisplayMode {
  return VALID_PET_DISPLAY_MODES.includes(value as PetDisplayMode)
    ? (value as PetDisplayMode)
    : 'pet'
}

function normalizePetTaskScope(value: unknown): PetTaskScope {
  return VALID_PET_TASK_SCOPES.includes(value as PetTaskScope)
    ? (value as PetTaskScope)
    : 'current'
}

function normalizePetCoord(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null
}

function normalizePetSize(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 96
  return Math.min(160, Math.max(56, Math.round(value)))
}

const DEFAULT_AI_ROLE_PROMPT =
  '游戏客户端开发（Unity/C#），日常涉及策划配置表核对、UI 预制体拼装与绑定、网络协议联调、数据埋点与跨天边界自测。'

interface StoredLocalConfig {
  aiProvider: AiProviderType
  geminiModel: string
  geminiBaseUrl: string
  geminiApiKeyCipher: string
  deepseekModel: string
  deepseekBaseUrl: string
  deepseekApiKeyCipher: string
  aiRolePrompt: string

  syncMode: SyncModeType
  syncAutoOnQuit: boolean
  syncFolderPath: string
  webdavUrl: string
  webdavUsername: string
  webdavPasswordCipher: string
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

export interface ResolvedLocalConfig {
  aiProvider: AiProviderType
  geminiModel: string
  geminiBaseUrl: string
  geminiApiKey: string
  deepseekModel: string
  deepseekBaseUrl: string
  deepseekApiKey: string
  aiRolePrompt: string

  syncMode: SyncModeType
  syncAutoOnQuit: boolean
  syncFolderPath: string
  webdavUrl: string
  webdavUsername: string
  webdavPassword: string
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

export type PublicLocalConfig = Omit<AppSettings, 'quickCaptureShortcut' | 'activeBoardId'>

let cachedConfig: StoredLocalConfig | null = null

function getConfigFilePath(): string {
  const userDataDir = app.getPath('userData')
  mkdirSync(userDataDir, { recursive: true })
  return join(userDataDir, 'local-config.json')
}

function createDefaultStoredConfig(): StoredLocalConfig {
  return {
    aiProvider: 'deepseek',
    geminiModel: 'gemini-2.5-flash',
    geminiBaseUrl: '',
    geminiApiKeyCipher: '',
    deepseekModel: 'deepseek-chat',
    deepseekBaseUrl: '',
    deepseekApiKeyCipher: '',
    aiRolePrompt: DEFAULT_AI_ROLE_PROMPT,

    syncMode: 'off',
    syncAutoOnQuit: false,
    syncFolderPath: '',
    webdavUrl: '',
    webdavUsername: '',
    webdavPasswordCipher: '',
    lastSyncId: '',
    lastSyncAt: '',
    lastSyncDevice: '',

    petEnabled: true,
    petDisplayMode: 'pet',
    petCharacter: 'bot',
    petTaskScope: 'current',
    petSize: 96,
    petPosX: null,
    petPosY: null
  }
}

function encryptSecret(plain: string): string {
  const trimmed = plain.trim()
  if (!trimmed) return ''
  if (safeStorage.isEncryptionAvailable()) {
    const encrypted = safeStorage.encryptString(trimmed)
    return `enc:${encrypted.toString('base64')}`
  }
  return `plain:${Buffer.from(trimmed, 'utf8').toString('base64')}`
}

function decryptSecret(stored: string): string {
  if (!stored) return ''
  try {
    if (stored.startsWith('enc:')) {
      if (!safeStorage.isEncryptionAvailable()) return ''
      const buf = Buffer.from(stored.slice(4), 'base64')
      return safeStorage.decryptString(buf)
    }
    if (stored.startsWith('plain:')) {
      return Buffer.from(stored.slice(6), 'base64').toString('utf8')
    }
    return ''
  } catch {
    return ''
  }
}

function maskSecret(plain: string): string {
  if (!plain) return ''
  if (plain.length <= 8) return '••••••••'
  return `${plain.slice(0, 4)}••••${plain.slice(-4)}`
}

function loadStoredConfig(): StoredLocalConfig {
  if (cachedConfig) return cachedConfig

  const filePath = getConfigFilePath()
  const defaults = createDefaultStoredConfig()
  if (!existsSync(filePath)) {
    cachedConfig = defaults
    return cachedConfig
  }

  try {
    const raw = JSON.parse(readFileSync(filePath, 'utf8')) as Partial<StoredLocalConfig>
    cachedConfig = {
      aiProvider: raw.aiProvider ?? defaults.aiProvider,
      geminiModel: raw.geminiModel ?? defaults.geminiModel,
      geminiBaseUrl: raw.geminiBaseUrl ?? defaults.geminiBaseUrl,
      geminiApiKeyCipher: raw.geminiApiKeyCipher ?? defaults.geminiApiKeyCipher,
      deepseekModel: raw.deepseekModel ?? defaults.deepseekModel,
      deepseekBaseUrl: raw.deepseekBaseUrl ?? defaults.deepseekBaseUrl,
      deepseekApiKeyCipher: raw.deepseekApiKeyCipher ?? defaults.deepseekApiKeyCipher,
      aiRolePrompt: raw.aiRolePrompt ?? defaults.aiRolePrompt,
      syncMode: raw.syncMode ?? defaults.syncMode,
      syncAutoOnQuit: raw.syncAutoOnQuit ?? defaults.syncAutoOnQuit,
      syncFolderPath: raw.syncFolderPath ?? defaults.syncFolderPath,
      webdavUrl: raw.webdavUrl ?? defaults.webdavUrl,
      webdavUsername: raw.webdavUsername ?? defaults.webdavUsername,
      webdavPasswordCipher: raw.webdavPasswordCipher ?? defaults.webdavPasswordCipher,
      lastSyncId: raw.lastSyncId ?? defaults.lastSyncId,
      lastSyncAt: raw.lastSyncAt ?? defaults.lastSyncAt,
      lastSyncDevice: raw.lastSyncDevice ?? defaults.lastSyncDevice,
      petEnabled: raw.petEnabled ?? defaults.petEnabled,
      petDisplayMode: normalizePetDisplayMode(raw.petDisplayMode),
      petCharacter: normalizePetCharacter(raw.petCharacter),
      petTaskScope: normalizePetTaskScope(raw.petTaskScope),
      petSize: normalizePetSize(raw.petSize),
      petPosX: normalizePetCoord(raw.petPosX),
      petPosY: normalizePetCoord(raw.petPosY)
    }
  } catch {
    cachedConfig = defaults
  }

  return cachedConfig
}

function persistStoredConfig(next: StoredLocalConfig): void {
  cachedConfig = next
  const filePath = getConfigFilePath()
  writeFileSync(filePath, JSON.stringify(next, null, 2), 'utf8')
}

export function getResolvedLocalConfig(): ResolvedLocalConfig {
  const stored = loadStoredConfig()
  return {
    aiProvider: stored.aiProvider,
    geminiModel: stored.geminiModel || 'gemini-2.5-flash',
    geminiBaseUrl: stored.geminiBaseUrl,
    geminiApiKey: decryptSecret(stored.geminiApiKeyCipher),
    deepseekModel: stored.deepseekModel || 'deepseek-chat',
    deepseekBaseUrl: stored.deepseekBaseUrl,
    deepseekApiKey: decryptSecret(stored.deepseekApiKeyCipher),
    aiRolePrompt: stored.aiRolePrompt,

    syncMode: stored.syncMode,
    syncAutoOnQuit: Boolean(stored.syncAutoOnQuit),
    syncFolderPath: stored.syncFolderPath,
    webdavUrl: stored.webdavUrl,
    webdavUsername: stored.webdavUsername,
    webdavPassword: decryptSecret(stored.webdavPasswordCipher),
    lastSyncId: stored.lastSyncId || '',
    lastSyncAt: stored.lastSyncAt,
    lastSyncDevice: stored.lastSyncDevice,

    petEnabled: Boolean(stored.petEnabled),
    petDisplayMode: normalizePetDisplayMode(stored.petDisplayMode),
    petCharacter: normalizePetCharacter(stored.petCharacter),
    petTaskScope: normalizePetTaskScope(stored.petTaskScope),
    petSize: normalizePetSize(stored.petSize),
    petPosX: normalizePetCoord(stored.petPosX),
    petPosY: normalizePetCoord(stored.petPosY)
  }
}

export function getPublicLocalConfig(): PublicLocalConfig {
  const resolved = getResolvedLocalConfig()
  return {
    aiProvider: resolved.aiProvider,
    geminiModel: resolved.geminiModel,
    geminiBaseUrl: resolved.geminiBaseUrl,
    hasGeminiApiKey: Boolean(resolved.geminiApiKey),
    geminiApiKeyMask: maskSecret(resolved.geminiApiKey),
    deepseekModel: resolved.deepseekModel,
    deepseekBaseUrl: resolved.deepseekBaseUrl,
    hasDeepseekApiKey: Boolean(resolved.deepseekApiKey),
    deepseekApiKeyMask: maskSecret(resolved.deepseekApiKey),
    aiRolePrompt: resolved.aiRolePrompt,

    syncMode: resolved.syncMode,
    syncAutoOnQuit: resolved.syncAutoOnQuit,
    syncFolderPath: resolved.syncFolderPath,
    webdavUrl: resolved.webdavUrl,
    webdavUsername: resolved.webdavUsername,
    hasWebdavPassword: Boolean(resolved.webdavPassword),
    webdavPasswordMask: resolved.webdavPassword ? '••••••••' : '',
    lastSyncId: resolved.lastSyncId,
    lastSyncAt: resolved.lastSyncAt,
    lastSyncDevice: resolved.lastSyncDevice,

    petEnabled: resolved.petEnabled,
    petDisplayMode: resolved.petDisplayMode,
    petCharacter: resolved.petCharacter,
    petTaskScope: resolved.petTaskScope,
    petSize: resolved.petSize,
    petPosX: resolved.petPosX,
    petPosY: resolved.petPosY
  }
}

export function updateLocalConfig(input: UpdateAppSettingsInput): void {
  const current = loadStoredConfig()
  const next: StoredLocalConfig = { ...current }

  if (input.aiProvider !== undefined) next.aiProvider = input.aiProvider
  if (input.geminiModel !== undefined) {
    next.geminiModel = input.geminiModel.trim() || 'gemini-2.5-flash'
  }
  if (input.geminiBaseUrl !== undefined) next.geminiBaseUrl = input.geminiBaseUrl.trim()
  if (input.geminiApiKey !== undefined) {
    next.geminiApiKeyCipher = encryptSecret(input.geminiApiKey)
  }

  if (input.deepseekModel !== undefined) {
    next.deepseekModel = input.deepseekModel.trim() || 'deepseek-chat'
  }
  if (input.deepseekBaseUrl !== undefined) next.deepseekBaseUrl = input.deepseekBaseUrl.trim()
  if (input.deepseekApiKey !== undefined) {
    next.deepseekApiKeyCipher = encryptSecret(input.deepseekApiKey)
  }
  if (input.aiRolePrompt !== undefined) next.aiRolePrompt = input.aiRolePrompt.trim()

  if (input.syncMode !== undefined) next.syncMode = input.syncMode
  if (input.syncAutoOnQuit !== undefined) next.syncAutoOnQuit = Boolean(input.syncAutoOnQuit)
  if (input.syncFolderPath !== undefined) next.syncFolderPath = input.syncFolderPath.trim()
  if (input.webdavUrl !== undefined) next.webdavUrl = input.webdavUrl.trim()
  if (input.webdavUsername !== undefined) next.webdavUsername = input.webdavUsername.trim()
  if (input.webdavPassword !== undefined) {
    next.webdavPasswordCipher = encryptSecret(input.webdavPassword)
  }

  if (input.petEnabled !== undefined) next.petEnabled = Boolean(input.petEnabled)
  if (input.petDisplayMode !== undefined) {
    next.petDisplayMode = normalizePetDisplayMode(input.petDisplayMode)
  }
  if (input.petCharacter !== undefined) {
    next.petCharacter = normalizePetCharacter(input.petCharacter)
  }
  if (input.petTaskScope !== undefined) {
    next.petTaskScope = normalizePetTaskScope(input.petTaskScope)
  }
  if (input.petSize !== undefined) {
    next.petSize = normalizePetSize(input.petSize)
  }
  if (input.petPosX !== undefined) {
    next.petPosX = input.petPosX === null ? null : normalizePetCoord(input.petPosX)
  }
  if (input.petPosY !== undefined) {
    next.petPosY = input.petPosY === null ? null : normalizePetCoord(input.petPosY)
  }

  persistStoredConfig(next)
}

export function updateSyncMeta(meta: {
  lastSyncId: string
  lastSyncAt: string
  lastSyncDevice: string
}): void {
  const current = loadStoredConfig()
  persistStoredConfig({
    ...current,
    lastSyncId: meta.lastSyncId,
    lastSyncAt: meta.lastSyncAt,
    lastSyncDevice: meta.lastSyncDevice
  })
}

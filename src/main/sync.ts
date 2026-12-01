import { app } from 'electron'
import {
  accessSync,
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'fs'
import { hostname, tmpdir } from 'os'
import { basename, join, resolve } from 'path'
import { randomUUID } from 'crypto'
import type {
  ConnectionTestResult,
  LocalBackupSnapshot,
  RemoteSyncManifest,
  SyncActionResult,
  SyncStatusInfo,
  TestSyncConnectionInput
} from '@shared/types'
import { getResolvedLocalConfig, updateSyncMeta } from './config'
import {
  exportDatabaseSnapshot,
  getAttachmentsDir,
  getDbStatus,
  getLatestLocalMutationAt,
  listReferencedImageFiles,
  replaceDatabaseFromFile,
  validateDatabaseFile
} from './db'
import { createZipBuffer, extractZipBuffer } from './zip'

const MAX_LOCAL_SNAPSHOTS = 5
let syncBusy = false

export function normalizeWebdavDirUrl(rawUrl: string): string {
  let trimmed = rawUrl.trim()
  if (!trimmed) {
    throw new Error('请先填写 WebDAV 目录地址')
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`
  }

  const parsed = new URL(trimmed)
  // 坚果云根目录 /dav/ 不允许直接存文件，若只填到 /dav 或 /dav/，自动补齐 ScrumNova/ 子目录
  if (
    parsed.hostname.includes('jianguoyun.com') &&
    (parsed.pathname === '/dav' || parsed.pathname === '/dav/')
  ) {
    parsed.pathname = '/dav/ScrumNova/'
  } else if (!parsed.pathname.endsWith('/')) {
    parsed.pathname = `${parsed.pathname}/`
  }

  return parsed.toString()
}

export function buildWebdavAuthHeader(username: string, password: string): string {
  const token = Buffer.from(`${username}:${password}`, 'utf8').toString('base64')
  return `Basic ${token}`
}

function getDeviceLabel(): string {
  const raw = hostname().replace(/\.local$/i, '').trim()
  return raw || (process.platform === 'darwin' ? 'Mac' : 'PC')
}

function getBackupsRootDir(): string {
  const dir = join(app.getPath('userData'), 'backups')
  mkdirSync(dir, { recursive: true })
  return dir
}

function formatManifestSummary(manifest: RemoteSyncManifest | null): string {
  if (!manifest?.updatedAt) {
    return '当前目录尚无历史云存档，后续可直接上传'
  }
  const timeStr = new Date(manifest.updatedAt).toLocaleString('zh-CN', { hour12: false })
  const dev = manifest.deviceName ? ` · 来自 ${manifest.deviceName}` : ''
  return `检测到已有云存档（${timeStr}${dev}，共 ${manifest.cardCount ?? 0} 张卡片）`
}

interface RemoteStorageDriver {
  readManifest: () => Promise<RemoteSyncManifest | null>
  ensureDirectories: () => Promise<void>
  hasAttachment: (fileName: string, prevManifest: RemoteSyncManifest | null) => Promise<boolean>
  uploadFile: (relPath: string, data: Buffer, contentType?: string) => Promise<void>
  downloadFile: (relPath: string) => Promise<Buffer | null>
}

function createFolderDriver(rawFolderPath: string): RemoteStorageDriver {
  const folder = rawFolderPath.trim()
  if (!folder) {
    throw new Error('尚未选择网盘同步文件夹')
  }
  if (resolve(folder) === resolve(app.getPath('userData'))) {
    throw new Error('不能使用软件自身的运行数据目录作为同步文件夹')
  }

  const writeAtomic = (targetPath: string, data: Buffer) => {
    const tmpPath = `${targetPath}.tmp-${randomUUID().slice(0, 8)}`
    writeFileSync(tmpPath, data)
    renameSync(tmpPath, targetPath)
  }

  return {
    async readManifest() {
      const p = join(folder, 'manifest.json')
      if (!existsSync(p)) return null
      try {
        return JSON.parse(readFileSync(p, 'utf8')) as RemoteSyncManifest
      } catch {
        return null
      }
    },
    async ensureDirectories() {
      mkdirSync(folder, { recursive: true })
      mkdirSync(join(folder, 'attachments'), { recursive: true })
      accessSync(folder, constants.R_OK | constants.W_OK)
    },
    async hasAttachment(fileName) {
      return existsSync(join(folder, 'attachments', basename(fileName)))
    },
    async uploadFile(relPath, data) {
      const fullPath = join(folder, relPath)
      mkdirSync(join(fullPath, '..'), { recursive: true })
      writeAtomic(fullPath, data)
    },
    async downloadFile(relPath) {
      const fullPath = join(folder, relPath)
      if (!existsSync(fullPath)) return null
      return readFileSync(fullPath)
    }
  }
}

function createWebdavDriver(
  rawUrl: string,
  rawUsername: string,
  rawPassword: string,
  timeoutMs = 20000
): RemoteStorageDriver {
  const dirUrl = normalizeWebdavDirUrl(rawUrl)
  const username = rawUsername.trim()
  const password = rawPassword.trim()
  if (!username || !password) {
    throw new Error('尚未完整配置 WebDAV 账号与应用密码')
  }
  const auth = buildWebdavAuthHeader(username, password)

  const ensureSingleDir = async (targetDirUrl: string) => {
    const propRes = await fetch(targetDirUrl, {
      method: 'PROPFIND',
      headers: { Authorization: auth, Depth: '0' },
      signal: AbortSignal.timeout(timeoutMs)
    })
    if (propRes.status === 401 || propRes.status === 403) {
      throw new Error('WebDAV 账号或应用密码验证失败')
    }
    if (propRes.status === 404) {
      const mkRes = await fetch(targetDirUrl, {
        method: 'MKCOL',
        headers: { Authorization: auth },
        signal: AbortSignal.timeout(timeoutMs)
      })
      if (!mkRes.ok && mkRes.status !== 405) {
        throw new Error(`创建远端目录失败 (HTTP ${mkRes.status})`)
      }
    } else if (!propRes.ok && propRes.status !== 207) {
      throw new Error(`访问 WebDAV 目录异常 (HTTP ${propRes.status})`)
    }
  }

  return {
    async readManifest() {
      const res = await fetch(`${dirUrl}manifest.json`, {
        method: 'GET',
        headers: { Authorization: auth, 'Cache-Control': 'no-cache' },
        signal: AbortSignal.timeout(timeoutMs)
      })
      if (res.status === 404) return null
      if (res.status === 401 || res.status === 403) {
        throw new Error('WebDAV 账号或应用密码验证失败')
      }
      if (!res.ok) {
        throw new Error(`读取云端 manifest 失败 (HTTP ${res.status})`)
      }
      return (await res.json()) as RemoteSyncManifest
    },
    async ensureDirectories() {
      await ensureSingleDir(dirUrl)
      await ensureSingleDir(`${dirUrl}attachments/`)
    },
    async hasAttachment(fileName, prevManifest) {
      const clean = basename(fileName)
      if (!prevManifest?.attachments?.includes(clean)) {
        return false
      }
      return true
    },
    async uploadFile(relPath, data, contentType = 'application/octet-stream') {
      const cleanRel = relPath
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/')
      const res = await fetch(`${dirUrl}${cleanRel}`, {
        method: 'PUT',
        headers: {
          Authorization: auth,
          'Content-Type': contentType
        },
        body: new Uint8Array(data),
        signal: AbortSignal.timeout(timeoutMs)
      })
      if (res.status === 401 || res.status === 403) {
        throw new Error('WebDAV 写入被拒绝，请检查账号权限与应用密码')
      }
      if (!res.ok) {
        throw new Error(`上传 ${relPath} 失败 (HTTP ${res.status})`)
      }
    },
    async downloadFile(relPath) {
      const cleanRel = relPath
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/')
      const res = await fetch(`${dirUrl}${cleanRel}`, {
        method: 'GET',
        headers: { Authorization: auth, 'Cache-Control': 'no-cache' },
        signal: AbortSignal.timeout(timeoutMs)
      })
      if (res.status === 404) return null
      if (!res.ok) {
        throw new Error(`下载 ${relPath} 失败 (HTTP ${res.status})`)
      }
      const arr = await res.arrayBuffer()
      return Buffer.from(arr)
    }
  }
}

function getConfiguredDriver(timeoutMs = 20000): RemoteStorageDriver | null {
  const cfg = getResolvedLocalConfig()
  if (cfg.syncMode === 'folder') {
    if (!cfg.syncFolderPath.trim()) return null
    return createFolderDriver(cfg.syncFolderPath)
  }
  if (cfg.syncMode === 'webdav') {
    if (!cfg.webdavUrl.trim() || !cfg.webdavUsername.trim() || !cfg.webdavPassword.trim()) {
      return null
    }
    return createWebdavDriver(cfg.webdavUrl, cfg.webdavUsername, cfg.webdavPassword, timeoutMs)
  }
  return null
}

// ==================== 本地自动回退快照（后悔药） ====================

export function createLocalSnapshot(reason: string): LocalBackupSnapshot {
  const root = getBackupsRootDir()
  const now = new Date()
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z')
  const id = `${stamp}_${randomUUID().slice(0, 6)}`
  const snapDir = join(root, id)
  const snapAttDir = join(snapDir, 'attachments')
  mkdirSync(snapAttDir, { recursive: true })

  const snapDbPath = join(snapDir, 'scrumnova.db')
  exportDatabaseSnapshot(snapDbPath)

  const stats = getDbStatus()
  const referencedImages = listReferencedImageFiles()
  const srcAttDir = getAttachmentsDir()
  for (const imgName of referencedImages) {
    const srcFile = join(srcAttDir, imgName)
    if (existsSync(srcFile)) {
      copyFileSync(srcFile, join(snapAttDir, imgName))
    }
  }

  const meta: LocalBackupSnapshot = {
    id,
    reason,
    createdAt: now.toISOString(),
    boardCount: stats.boardCount,
    cardCount: stats.cardCount
  }
  writeFileSync(join(snapDir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8')

  pruneOldSnapshots()
  return meta
}

function pruneOldSnapshots(): void {
  const all = listLocalSnapshots()
  if (all.length <= MAX_LOCAL_SNAPSHOTS) return
  const root = getBackupsRootDir()
  for (const old of all.slice(MAX_LOCAL_SNAPSHOTS)) {
    rmSync(join(root, basename(old.id)), { recursive: true, force: true })
  }
}

export function listLocalSnapshots(): LocalBackupSnapshot[] {
  const root = getBackupsRootDir()
  const entries = readdirSync(root, { withFileTypes: true })
  const list: LocalBackupSnapshot[] = []

  for (const ent of entries) {
    if (!ent.isDirectory()) continue
    const metaPath = join(root, ent.name, 'meta.json')
    const dbPath = join(root, ent.name, 'scrumnova.db')
    if (!existsSync(metaPath) || !existsSync(dbPath)) continue
    try {
      const parsed = JSON.parse(readFileSync(metaPath, 'utf8')) as LocalBackupSnapshot
      list.push(parsed)
    } catch {
      // 忽略损坏目录
    }
  }

  list.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return list
}

export function restoreLocalSnapshot(snapshotId: string): SyncActionResult {
  const safeId = basename(snapshotId)
  const snapDir = join(getBackupsRootDir(), safeId)
  const snapDbPath = join(snapDir, 'scrumnova.db')
  if (!existsSync(snapDbPath)) {
    return { status: 'error', message: '未找到对应的本地快照文件' }
  }

  try {
    validateDatabaseFile(snapDbPath)
    const snapAttDir = join(snapDir, 'attachments')
    const destAttDir = getAttachmentsDir()
    if (existsSync(snapAttDir)) {
      for (const name of readdirSync(snapAttDir)) {
        const clean = basename(name)
        const dest = join(destAttDir, clean)
        if (!existsSync(dest)) {
          copyFileSync(join(snapAttDir, clean), dest)
        }
      }
    }

    replaceDatabaseFromFile(snapDbPath)
    return {
      status: 'ok',
      message: '已成功恢复到所选本地快照 ✓'
    }
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : '恢复本地快照失败'
    }
  }
}

// ==================== 云存档状态检查 / 上传 / 拉取 ====================

export async function checkSyncStatus(): Promise<SyncStatusInfo> {
  const cfg = getResolvedLocalConfig()
  const latestLocal = getLatestLocalMutationAt()
  const hasLocalUnsyncedChanges =
    !cfg.lastSyncAt || Boolean(latestLocal && latestLocal > cfg.lastSyncAt)

  const baseInfo: SyncStatusInfo = {
    mode: cfg.syncMode,
    configured: false,
    lastSyncId: cfg.lastSyncId,
    lastSyncAt: cfg.lastSyncAt,
    lastSyncDevice: cfg.lastSyncDevice,
    hasLocalUnsyncedChanges,
    remoteManifest: null,
    hasRemoteUpdate: false
  }

  if (cfg.syncMode === 'off') {
    return baseInfo
  }

  let driver: RemoteStorageDriver | null = null
  try {
    driver = getConfiguredDriver(8000)
  } catch (err) {
    return {
      ...baseInfo,
      error: err instanceof Error ? err.message : '同步配置无效'
    }
  }

  if (!driver) {
    return baseInfo
  }

  try {
    const remoteManifest = await driver.readManifest()
    const hasRemoteUpdate = Boolean(
      remoteManifest &&
        remoteManifest.syncId !== cfg.lastSyncId &&
        (!cfg.lastSyncAt || remoteManifest.updatedAt > cfg.lastSyncAt)
    )

    return {
      ...baseInfo,
      configured: true,
      remoteManifest,
      hasRemoteUpdate
    }
  } catch (err) {
    return {
      ...baseInfo,
      configured: true,
      error: err instanceof Error ? err.message : '无法读取云端存档状态'
    }
  }
}

export async function pushCloudSync(
  force = false,
  timeoutMs = 25000
): Promise<SyncActionResult> {
  if (syncBusy) {
    return { status: 'error', message: '正在执行同步任务，请稍候' }
  }

  syncBusy = true
  const tempDbPath = join(tmpdir(), `scrumnova-push-${randomUUID()}.db`)

  try {
    const cfg = getResolvedLocalConfig()
    if (cfg.syncMode === 'off') {
      return { status: 'error', message: '当前为仅本地单机模式，请先在设置中启用云存档' }
    }

    const driver = getConfiguredDriver(timeoutMs)
    if (!driver) {
      return { status: 'error', message: '云存档配置尚未填写完整，请先在设置中补全' }
    }

    await driver.ensureDirectories()
    const prevManifest = await driver.readManifest()

    // 冲突保护：远端存在另一台设备产生的新 syncId，且用户未选强制覆盖
    if (!force && prevManifest && prevManifest.syncId !== cfg.lastSyncId) {
      const timeLabel = new Date(prevManifest.updatedAt).toLocaleString('zh-CN', {
        hour12: false
      })
      return {
        status: 'conflict',
        manifest: prevManifest,
        message: `检测到云端已有来自「${prevManifest.deviceName}」(${timeLabel}) 的存档记录，为防止误冲数据已暂停上传。`
      }
    }

    exportDatabaseSnapshot(tempDbPath)
    const dbBuffer = readFileSync(tempDbPath)
    const stats = getDbStatus()
    const referencedImages = listReferencedImageFiles()
    const attDir = getAttachmentsDir()

    let uploadedAttachments = 0
    for (const fileName of referencedImages) {
      const alreadyExists = await driver.hasAttachment(fileName, prevManifest)
      if (!alreadyExists) {
        const imgBuf = readFileSync(join(attDir, fileName))
        await driver.uploadFile(`attachments/${fileName}`, imgBuf)
        uploadedAttachments++
      }
    }

    await driver.uploadFile('scrumnova.db', dbBuffer)

    const now = new Date().toISOString()
    const manifest: RemoteSyncManifest = {
      version: 1,
      syncId: randomUUID(),
      updatedAt: now,
      deviceName: getDeviceLabel(),
      boardCount: stats.boardCount,
      cardCount: stats.cardCount,
      attachments: referencedImages
    }

    await driver.uploadFile(
      'manifest.json',
      Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'),
      'application/json'
    )

    updateSyncMeta({
      lastSyncId: manifest.syncId,
      lastSyncAt: manifest.updatedAt,
      lastSyncDevice: manifest.deviceName
    })

    const imgHint =
      uploadedAttachments > 0 ? `（含新增截图 ${uploadedAttachments} 张）` : '（图片无新增）'
    return {
      status: 'ok',
      manifest,
      uploadedAttachments,
      message: `云存档上传完成 ✓ ${imgHint}`
    }
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : '云存档上传失败'
    }
  } finally {
    rmSync(tempDbPath, { force: true })
    syncBusy = false
  }
}

export async function pullCloudSync(): Promise<SyncActionResult> {
  if (syncBusy) {
    return { status: 'error', message: '正在执行同步任务，请稍候' }
  }

  syncBusy = true
  const tempDbPath = join(tmpdir(), `scrumnova-pull-${randomUUID()}.db`)

  try {
    const cfg = getResolvedLocalConfig()
    if (cfg.syncMode === 'off') {
      return { status: 'error', message: '当前为仅本地单机模式，请先在设置中配置云存档' }
    }

    const driver = getConfiguredDriver(25000)
    if (!driver) {
      return { status: 'error', message: '云存档配置尚未填写完整' }
    }

    const remoteManifest = await driver.readManifest()
    if (!remoteManifest) {
      return {
        status: 'error',
        message: '云端目录尚无存档记录，请先在源电脑点击「上传云存档」'
      }
    }

    const dbBuf = await driver.downloadFile('scrumnova.db')
    if (!dbBuf) {
      return { status: 'error', message: '云端缺少 scrumnova.db 数据文件' }
    }

    writeFileSync(tempDbPath, dbBuf)
    // 先校验下载下来的数据库完好无损，再执行本地自动备份与替换
    validateDatabaseFile(tempDbPath)

    createLocalSnapshot('拉取云端存档前自动留档')

    const destAttDir = getAttachmentsDir()
    let downloadedAttachments = 0
    for (const rawName of remoteManifest.attachments ?? []) {
      const safeName = basename(rawName)
      if (!safeName) continue
      const localFile = join(destAttDir, safeName)
      if (!existsSync(localFile)) {
        const imgBuf = await driver.downloadFile(`attachments/${safeName}`)
        if (imgBuf) {
          writeFileSync(localFile, imgBuf)
          downloadedAttachments++
        }
      }
    }

    replaceDatabaseFromFile(tempDbPath)
    updateSyncMeta({
      lastSyncId: remoteManifest.syncId,
      lastSyncAt: remoteManifest.updatedAt,
      lastSyncDevice: remoteManifest.deviceName
    })

    const imgHint =
      downloadedAttachments > 0 ? `，同步新截图 ${downloadedAttachments} 张` : ''
    return {
      status: 'ok',
      manifest: remoteManifest,
      downloadedAttachments,
      message: `已同步来自「${remoteManifest.deviceName}」的最新云存档 ✓（共 ${remoteManifest.cardCount} 张卡片${imgHint}）`
    }
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : '拉取云存档失败'
    }
  } finally {
    rmSync(tempDbPath, { force: true })
    syncBusy = false
  }
}

// ==================== 本地离线 .zip 备份导出与导入 ====================

export function exportLocalBackupZipToFile(destZipPath: string): void {
  const tempDbPath = join(tmpdir(), `scrumnova-zip-${randomUUID()}.db`)
  try {
    exportDatabaseSnapshot(tempDbPath)
    const dbBuf = readFileSync(tempDbPath)
    const stats = getDbStatus()
    const referencedImages = listReferencedImageFiles()
    const attDir = getAttachmentsDir()

    const manifest: RemoteSyncManifest = {
      version: 1,
      syncId: randomUUID(),
      updatedAt: new Date().toISOString(),
      deviceName: getDeviceLabel(),
      boardCount: stats.boardCount,
      cardCount: stats.cardCount,
      attachments: referencedImages
    }

    const entries = [
      {
        name: 'manifest.json',
        data: Buffer.from(JSON.stringify(manifest, null, 2), 'utf8')
      },
      {
        name: 'scrumnova.db',
        data: dbBuf
      }
    ]

    for (const imgName of referencedImages) {
      const full = join(attDir, imgName)
      if (existsSync(full)) {
        entries.push({
          name: `attachments/${imgName}`,
          data: readFileSync(full)
        })
      }
    }

    const zipBuf = createZipBuffer(entries)
    writeFileSync(destZipPath, zipBuf)
  } finally {
    rmSync(tempDbPath, { force: true })
  }
}

export function importLocalBackupZipFromFile(srcZipPath: string): {
  boardCount: number
  cardCount: number
  restoredImages: number
} {
  const tempDbPath = join(tmpdir(), `scrumnova-import-${randomUUID()}.db`)
  try {
    const zipBuf = readFileSync(srcZipPath)
    const entries = extractZipBuffer(zipBuf)

    // 兼容直接根目录 scrumnova.db 或套了一层文件夹 xxx/scrumnova.db
    let dbEntryData: Buffer | undefined = entries.get('scrumnova.db')
    let prefix = ''
    if (!dbEntryData) {
      for (const [key, val] of entries.entries()) {
        if (key.endsWith('/scrumnova.db')) {
          dbEntryData = val
          prefix = key.slice(0, key.length - 'scrumnova.db'.length)
          break
        }
      }
    }

    if (!dbEntryData) {
      throw new Error('压缩包内未找到 scrumnova.db 数据文件')
    }

    writeFileSync(tempDbPath, dbEntryData)
    const counts = validateDatabaseFile(tempDbPath)

    createLocalSnapshot('导入 ZIP 备份包前自动留档')

    const destAttDir = getAttachmentsDir()
    const attPrefix = `${prefix}attachments/`
    let restoredImages = 0

    for (const [key, val] of entries.entries()) {
      if (key.startsWith(attPrefix)) {
        const safeName = basename(key.slice(attPrefix.length))
        if (safeName) {
          writeFileSync(join(destAttDir, safeName), val)
          restoredImages++
        }
      }
    }

    replaceDatabaseFromFile(tempDbPath)
    return {
      boardCount: counts.boardCount,
      cardCount: counts.cardCount,
      restoredImages
    }
  } finally {
    rmSync(tempDbPath, { force: true })
  }
}

// ==================== 设置页连接检测 ====================

export async function testSyncConnection(
  input: TestSyncConnectionInput
): Promise<ConnectionTestResult> {
  const cfg = getResolvedLocalConfig()

  if (input.mode === 'off') {
    return { ok: true, message: '当前为仅本地离线模式，无需测试远端连接' }
  }

  if (input.mode === 'folder') {
    const folder = (input.folderPath ?? cfg.syncFolderPath).trim()
    if (!folder) {
      return { ok: false, message: '请先选择本地网盘同步文件夹（如 iCloud / OneDrive / 坚果云目录）' }
    }
    if (resolve(folder) === resolve(app.getPath('userData'))) {
      return { ok: false, message: '不能选择软件自身的运行数据目录作为云同步文件夹，请另选网盘下的新文件夹' }
    }

    try {
      const driver = createFolderDriver(folder)
      await driver.ensureDirectories()
      const manifest = await driver.readManifest()
      return {
        ok: true,
        message: `同步目录可正常读写 ✓ · ${formatManifestSummary(manifest)}`
      }
    } catch (err) {
      return {
        ok: false,
        message: `目录无法读写：${err instanceof Error ? err.message : '请检查文件夹权限'}`
      }
    }
  }

  try {
    const webdavUrl = input.webdavUrl ?? cfg.webdavUrl
    const username = (input.webdavUsername ?? cfg.webdavUsername).trim()
    const password = input.webdavPassword?.trim() || cfg.webdavPassword

    if (!username || !password) {
      return { ok: false, message: '请完整填写 WebDAV 账号与应用密码' }
    }

    const driver = createWebdavDriver(webdavUrl, username, password, 12000)
    await driver.ensureDirectories()
    const manifest = await driver.readManifest()
    return {
      ok: true,
      message: `WebDAV 连接成功 ✓ · ${formatManifestSummary(manifest)}`
    }
  } catch (err) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      return { ok: false, message: 'WebDAV 连接超时（12s），请检查网络或地址拼写' }
    }
    const raw = err instanceof Error ? err.message : 'WebDAV 连接测试失败'
    if (/验证失败/.test(raw)) {
      return {
        ok: false,
        message:
          '账号或密码验证失败（坚果云请在网页端「账户信息 → 安全选项 → 第三方应用管理」生成应用密码，勿填登录密码）'
      }
    }
    return { ok: false, message: raw }
  }
}

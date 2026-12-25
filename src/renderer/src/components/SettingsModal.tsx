import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArchiveRestore,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Database,
  Download,
  FolderOpen,
  History,
  Keyboard,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Smile,
  Sparkles,
  Trash2,
  Upload,
  X
} from 'lucide-react'
import type {
  AiProviderType,
  AppSettings,
  ConnectionTestResult,
  DbStatusInfo,
  LocalBackupSnapshot,
  RemoteSyncManifest,
  SyncModeType,
  UpdateAppSettingsInput
} from '@shared/types'
import { PET_CHARACTERS, PetAvatar } from './PetAvatar'

export type SettingsTabKey = 'ai' | 'sync' | 'pet' | 'general'

interface SettingsModalProps {
  open: boolean
  initialTab?: SettingsTabKey
  onClose: () => void
  onSettingsUpdated: (settings: AppSettings) => void
}

const DEEPSEEK_PRESET_MODELS = [
  { id: 'deepseek-chat', label: 'deepseek-chat（推荐·极速）' },
  { id: 'deepseek-reasoner', label: 'deepseek-reasoner（深度思考）' }
]

const GEMINI_PRESET_MODELS = [
  { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash（推荐·看图快）' },
  { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro（复杂推理）' }
]

function keyEventToAccelerator(e: React.KeyboardEvent): string | null {
  const ignore = new Set(['Meta', 'Control', 'Shift', 'Alt'])
  if (ignore.has(e.key)) return null

  const parts: string[] = []
  if (e.metaKey || e.ctrlKey) parts.push('CommandOrControl')
  if (e.altKey) parts.push('Alt')
  if (e.shiftKey) parts.push('Shift')
  if (parts.length === 0) return null

  let key = e.key
  if (key === ' ') key = 'Space'
  else if (key.length === 1) key = key.toUpperCase()

  return [...parts, key].join('+')
}

export function SettingsModal({
  open,
  initialTab = 'ai',
  onClose,
  onSettingsUpdated
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTabKey>(initialTab)
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [dbStatus, setDbStatus] = useState<DbStatusInfo | null>(null)

  // 快捷键录制状态
  const [recording, setRecording] = useState(false)
  const [shortcutMsg, setShortcutMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // AI 表单状态
  const [aiProvider, setAiProvider] = useState<AiProviderType>('deepseek')
  const [deepseekModel, setDeepseekModel] = useState('deepseek-chat')
  const [deepseekBaseUrl, setDeepseekBaseUrl] = useState('')
  const [deepseekKeyDraft, setDeepseekKeyDraft] = useState('')
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-flash')
  const [geminiBaseUrl, setGeminiBaseUrl] = useState('')
  const [geminiKeyDraft, setGeminiKeyDraft] = useState('')
  const [aiRolePrompt, setAiRolePrompt] = useState('')
  const [aiTestState, setAiTestState] = useState<{
    loading: boolean
    result: ConnectionTestResult | null
  }>({ loading: false, result: null })

  // 云存档表单状态
  const [syncMode, setSyncMode] = useState<SyncModeType>('off')
  const [syncAutoOnQuit, setSyncAutoOnQuit] = useState(false)
  const [syncFolderPath, setSyncFolderPath] = useState('')
  const [webdavUrl, setWebdavUrl] = useState('')
  const [webdavUsername, setWebdavUsername] = useState('')
  const [webdavPasswordDraft, setWebdavPasswordDraft] = useState('')
  const [syncTestState, setSyncTestState] = useState<{
    loading: boolean
    result: ConnectionTestResult | null
  }>({ loading: false, result: null })
  const [syncActionBusy, setSyncActionBusy] = useState<'push' | 'pull' | 'zip' | 'restore' | null>(
    null
  )
  const [syncActionFeedback, setSyncActionFeedback] = useState<{
    ok: boolean
    text: string
  } | null>(null)
  const [conflictManifest, setConflictManifest] = useState<RemoteSyncManifest | null>(null)
  const [confirmPullInModal, setConfirmPullInModal] = useState(false)
  const [snapshots, setSnapshots] = useState<LocalBackupSnapshot[]>([])
  const [confirmSnapshotId, setConfirmSnapshotId] = useState<string | null>(null)

  const [saving, setSaving] = useState(false)
  const [globalSaveBanner, setGlobalSaveBanner] = useState<string | null>(null)

  const hydrateFromSettings = (s: AppSettings) => {
    setSettings(s)
    setAiProvider(s.aiProvider)
    setDeepseekModel(s.deepseekModel)
    setDeepseekBaseUrl(s.deepseekBaseUrl)
    setDeepseekKeyDraft('')
    setGeminiModel(s.geminiModel)
    setGeminiBaseUrl(s.geminiBaseUrl)
    setGeminiKeyDraft('')
    setAiRolePrompt(s.aiRolePrompt)

    setSyncMode(s.syncMode)
    setSyncAutoOnQuit(s.syncAutoOnQuit)
    setSyncFolderPath(s.syncFolderPath)
    setWebdavUrl(s.webdavUrl)
    setWebdavUsername(s.webdavUsername)
    setWebdavPasswordDraft('')
  }

  useEffect(() => {
    if (!open) return
    setActiveTab(initialTab)
    setRecording(false)
    setShortcutMsg(null)
    setGlobalSaveBanner(null)
    setAiTestState({ loading: false, result: null })
    setSyncTestState({ loading: false, result: null })
    setSyncActionFeedback(null)
    setConflictManifest(null)
    setConfirmPullInModal(false)
    setConfirmSnapshotId(null)

    void Promise.all([
      window.scrumNova.getSettings(),
      window.scrumNova.getDbStatus(),
      window.scrumNova.listLocalSnapshots()
    ]).then(([s, db, snaps]) => {
      hydrateFromSettings(s)
      setDbStatus(db)
      setSnapshots(snaps)
    })
  }, [open, initialTab])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !recording) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, recording, onClose])

  if (!open || !settings) return null

  const flashBanner = (msg: string) => {
    setGlobalSaveBanner(msg)
    window.setTimeout(() => {
      setGlobalSaveBanner((curr) => (curr === msg ? null : curr))
    }, 2400)
  }

  const buildPendingPatch = (): UpdateAppSettingsInput => {
    const patch: UpdateAppSettingsInput = {
      aiProvider,
      deepseekModel: deepseekModel.trim() || 'deepseek-chat',
      deepseekBaseUrl: deepseekBaseUrl.trim(),
      geminiModel: geminiModel.trim() || 'gemini-2.5-flash',
      geminiBaseUrl: geminiBaseUrl.trim(),
      aiRolePrompt: aiRolePrompt.trim(),

      syncMode,
      syncAutoOnQuit,
      syncFolderPath: syncFolderPath.trim(),
      webdavUrl: webdavUrl.trim(),
      webdavUsername: webdavUsername.trim()
    }

    if (deepseekKeyDraft.trim()) patch.deepseekApiKey = deepseekKeyDraft.trim()
    if (geminiKeyDraft.trim()) patch.geminiApiKey = geminiKeyDraft.trim()
    if (webdavPasswordDraft.trim()) patch.webdavPassword = webdavPasswordDraft.trim()

    return patch
  }

  const persistCurrentDraft = async (silent = false): Promise<AppSettings> => {
    setSaving(true)
    try {
      const updated = await window.scrumNova.updateSettings(buildPendingPatch())
      hydrateFromSettings(updated)
      onSettingsUpdated(updated)
      if (!silent) {
        flashBanner('设置已加密保存 ✓')
      }
      return updated
    } finally {
      setSaving(false)
    }
  }

  const updatePetSetting = async (patch: UpdateAppSettingsInput, notice?: string) => {
    const updated = await window.scrumNova.updateSettings(patch)
    setSettings(updated)
    onSettingsUpdated(updated)
    if (notice) flashBanner(notice)
  }

  const clearStoredSecret = async (field: keyof UpdateAppSettingsInput, notice: string) => {
    const updated = await window.scrumNova.updateSettings({ [field]: '' })
    hydrateFromSettings(updated)
    onSettingsUpdated(updated)
    flashBanner(notice)
  }

  const saveShortcut = async (shortcut: string) => {
    setShortcutMsg(null)
    try {
      const updated = await window.scrumNova.updateSettings({ quickCaptureShortcut: shortcut })
      setSettings(updated)
      onSettingsUpdated(updated)
      setRecording(false)
      setShortcutMsg({ ok: true, text: '全局快捷键已生效 ✓' })
    } catch (err) {
      setShortcutMsg({
        ok: false,
        text: err instanceof Error ? err.message : '快捷键保存失败'
      })
    }
  }

  const handleTestAi = async () => {
    setAiTestState({ loading: true, result: null })
    try {
      await persistCurrentDraft(true)
      const result = await window.scrumNova.testAiConnection({
        provider: aiProvider,
        model: aiProvider === 'deepseek' ? deepseekModel : geminiModel,
        baseUrl: aiProvider === 'deepseek' ? deepseekBaseUrl : geminiBaseUrl
      })
      setAiTestState({ loading: false, result })
    } catch (err) {
      setAiTestState({
        loading: false,
        result: { ok: false, message: err instanceof Error ? err.message : '测试失败' }
      })
    }
  }

  const handlePickSyncFolder = async () => {
    const picked = await window.scrumNova.pickSyncFolder()
    if (picked) {
      setSyncFolderPath(picked)
      setSyncMode('folder')
      setSyncTestState({ loading: false, result: null })
    }
  }

  const handleTestSync = async () => {
    setSyncTestState({ loading: true, result: null })
    try {
      await persistCurrentDraft(true)
      const result = await window.scrumNova.testSyncConnection({
        mode: syncMode,
        folderPath: syncFolderPath,
        webdavUrl,
        webdavUsername
      })
      setSyncTestState({ loading: false, result })
    } catch (err) {
      setSyncTestState({
        loading: false,
        result: { ok: false, message: err instanceof Error ? err.message : '连接检测失败' }
      })
    }
  }

  const refreshModalMeta = async () => {
    const [s, db, snaps] = await Promise.all([
      window.scrumNova.getSettings(),
      window.scrumNova.getDbStatus(),
      window.scrumNova.listLocalSnapshots()
    ])
    hydrateFromSettings(s)
    setDbStatus(db)
    setSnapshots(snaps)
    onSettingsUpdated(s)
  }

  const handleModalPushSync = async (force = false) => {
    setSyncActionBusy('push')
    setSyncActionFeedback(null)
    setConfirmPullInModal(false)
    try {
      await persistCurrentDraft(true)
      const res = await window.scrumNova.pushCloudSync(force)
      if (res.status === 'conflict') {
        setConflictManifest(res.manifest ?? null)
        setSyncActionFeedback({ ok: false, text: res.message })
      } else if (res.status === 'ok') {
        setConflictManifest(null)
        setSyncActionFeedback({ ok: true, text: res.message })
        await refreshModalMeta()
      } else {
        setSyncActionFeedback({ ok: false, text: res.message })
      }
    } finally {
      setSyncActionBusy(null)
    }
  }

  const handleModalPullSync = async () => {
    setSyncActionBusy('pull')
    setSyncActionFeedback(null)
    setConfirmPullInModal(false)
    setConflictManifest(null)
    try {
      await persistCurrentDraft(true)
      const res = await window.scrumNova.pullCloudSync()
      setSyncActionFeedback({ ok: res.status === 'ok', text: res.message })
      if (res.status === 'ok') {
        await refreshModalMeta()
      }
    } finally {
      setSyncActionBusy(null)
    }
  }

  const handleExportZip = async () => {
    setSyncActionBusy('zip')
    setSyncActionFeedback(null)
    try {
      const res = await window.scrumNova.exportBackupZip()
      if (!res.canceled && res.message) {
        setSyncActionFeedback({ ok: true, text: `${res.message}（${res.filePath ?? ''}）` })
      }
    } catch (err) {
      setSyncActionFeedback({
        ok: false,
        text: err instanceof Error ? err.message : '导出备份包失败'
      })
    } finally {
      setSyncActionBusy(null)
    }
  }

  const handleImportZip = async () => {
    setSyncActionBusy('zip')
    setSyncActionFeedback(null)
    try {
      const res = await window.scrumNova.importBackupZip()
      if (!res.canceled && res.message) {
        setSyncActionFeedback({ ok: Boolean(res.ok), text: res.message })
        if (res.ok) {
          await refreshModalMeta()
        }
      }
    } finally {
      setSyncActionBusy(null)
    }
  }

  const handleRestoreSnapshot = async (snapshotId: string) => {
    setSyncActionBusy('restore')
    setSyncActionFeedback(null)
    setConfirmSnapshotId(null)
    try {
      const res = await window.scrumNova.restoreLocalSnapshot(snapshotId)
      setSyncActionFeedback({ ok: res.status === 'ok', text: res.message })
      if (res.status === 'ok') {
        await refreshModalMeta()
      }
    } finally {
      setSyncActionBusy(null)
    }
  }

  const aiReady =
    aiProvider === 'deepseek' ? settings.hasDeepseekApiKey : settings.hasGeminiApiKey
  const syncReady =
    (syncMode === 'folder' && Boolean(syncFolderPath.trim())) ||
    (syncMode === 'webdav' &&
      Boolean(webdavUrl.trim()) &&
      Boolean(webdavUsername.trim()) &&
      (settings.hasWebdavPassword || Boolean(webdavPasswordDraft.trim())))

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* 顶栏标题 */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-extrabold text-slate-900">私人助理与系统设置</h3>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <ShieldCheck className="h-3 w-3" />
              密钥经系统钥匙串本地加密，不上传云端
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 4 分组切换栏 */}
        <div className="grid shrink-0 grid-cols-4 gap-1.5 border-b border-slate-200 bg-slate-50/90 px-5 py-2">
          <button
            type="button"
            onClick={() => setActiveTab('ai')}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
              activeTab === 'ai'
                ? 'bg-white text-violet-700 shadow-xs ring-1 ring-slate-200'
                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-violet-600" />
            <span>AI 私人助理</span>
            {aiReady && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sync')}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
              activeTab === 'sync'
                ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200'
                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
            }`}
          >
            <Cloud className="h-3.5 w-3.5 text-blue-600" />
            <span>跨机云存档</span>
            {syncReady && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pet')}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
              activeTab === 'pet'
                ? 'bg-white text-amber-700 shadow-xs ring-1 ring-slate-200'
                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
            }`}
          >
            <Smile className="h-3.5 w-3.5 text-amber-500" />
            <span>桌面宠物</span>
            {settings.petEnabled && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('general')}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
              activeTab === 'general'
                ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5 text-slate-600" />
            <span>快捷与数据</span>
          </button>
        </div>

        {/* 主内容滚动区 */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* ==================== Tab 1: AI 私人助理 ==================== */}
          {activeTab === 'ai' && (
            <>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    1. 选择当前使用的 AI 服务商（配 1 个即可激活全部 AI 功能）
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAiProvider('deepseek')
                      setAiTestState({ loading: false, result: null })
                    }}
                    className={`rounded-xl border p-3 text-left transition ${
                      aiProvider === 'deepseek'
                        ? 'border-blue-500 bg-blue-50/60 ring-2 ring-blue-500/15'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-900">DeepSeek</span>
                      {settings.hasDeepseekApiKey ? (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          已配 Key
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400">未配置</span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-500">
                      国内直连快、性价比极高；贴图时自动配合本地离线 OCR 抽字分析
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAiProvider('gemini')
                      setAiTestState({ loading: false, result: null })
                    }}
                    className={`rounded-xl border p-3 text-left transition ${
                      aiProvider === 'gemini'
                        ? 'border-violet-500 bg-violet-50/60 ring-2 ring-violet-500/15'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-900">Google Gemini</span>
                      {settings.hasGeminiApiKey ? (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          已配 Key
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400">未配置</span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-500">
                      原生多模态视觉，擅长直接看懂复杂策划数值表与 UI 标注截图
                    </p>
                  </button>
                </div>
              </div>

              {/* 当前选中服务商的详细表单 */}
              {aiProvider === 'deepseek' ? (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800">DeepSeek API Key</label>
                    {settings.hasDeepseekApiKey && (
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="font-mono text-emerald-600">
                          已保存：{settings.deepseekApiKeyMask}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void clearStoredSecret('deepseekApiKey', '已清除 DeepSeek API Key')
                          }
                          className="inline-flex items-center gap-0.5 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3 w-3" />
                          清除
                        </button>
                      </div>
                    )}
                  </div>
                  <input
                    type="password"
                    value={deepseekKeyDraft}
                    onChange={(e) => setDeepseekKeyDraft(e.target.value)}
                    placeholder={
                      settings.hasDeepseekApiKey
                        ? '已加密保存，留空保持不变；输入新 Key 可覆盖...'
                        : '粘贴 sk-... 开头的 API Key'
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs outline-none focus:border-blue-500"
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        模型名称
                      </label>
                      <input
                        value={deepseekModel}
                        onChange={(e) => setDeepseekModel(e.target.value)}
                        placeholder="deepseek-chat"
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-blue-500"
                      />
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {DEEPSEEK_PRESET_MODELS.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setDeepseekModel(m.id)}
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              deepseekModel === m.id
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        自定义接口地址 Base URL（可选）
                      </label>
                      <input
                        value={deepseekBaseUrl}
                        onChange={(e) => setDeepseekBaseUrl(e.target.value)}
                        placeholder="默认 https://api.deepseek.com"
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-blue-500"
                      />
                      <p className="mt-1 text-[10px] text-slate-400">
                        官方直连留空即可；也支持填硅基流动/火山方舟等 OpenAI 兼容地址
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800">Google Gemini API Key</label>
                    {settings.hasGeminiApiKey && (
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="font-mono text-emerald-600">
                          已保存：{settings.geminiApiKeyMask}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void clearStoredSecret('geminiApiKey', '已清除 Gemini API Key')
                          }
                          className="inline-flex items-center gap-0.5 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3 w-3" />
                          清除
                        </button>
                      </div>
                    )}
                  </div>
                  <input
                    type="password"
                    value={geminiKeyDraft}
                    onChange={(e) => setGeminiKeyDraft(e.target.value)}
                    placeholder={
                      settings.hasGeminiApiKey
                        ? '已加密保存，留空保持不变；输入新 Key 可覆盖...'
                        : '粘贴 Google AI Studio 生成的 AIza... Key'
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs outline-none focus:border-violet-500"
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        模型名称
                      </label>
                      <input
                        value={geminiModel}
                        onChange={(e) => setGeminiModel(e.target.value)}
                        placeholder="gemini-2.5-flash"
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-violet-500"
                      />
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {GEMINI_PRESET_MODELS.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setGeminiModel(m.id)}
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              geminiModel === m.id
                                ? 'bg-violet-600 text-white'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        自定义反代地址 Base URL（可选）
                      </label>
                      <input
                        value={geminiBaseUrl}
                        onChange={(e) => setGeminiBaseUrl(e.target.value)}
                        placeholder="默认 https://generativelanguage.googleapis.com"
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-violet-500"
                      />
                      <p className="mt-1 text-[10px] text-slate-400">
                        开系统代理时留空即可；若有自建网关可在此填入域名
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* 测试连接栏 */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                <div className="min-w-0 flex-1 text-xs">
                  {aiTestState.result ? (
                    <span
                      className={`font-semibold ${
                        aiTestState.result.ok ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {aiTestState.result.message}
                    </span>
                  ) : (
                    <span className="text-slate-500">
                      填好 Key 后点击右侧按钮，将自动保存并验证模型连通性
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={aiTestState.loading}
                  onClick={() => void handleTestAi()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                >
                  {aiTestState.loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  保存并测试连接
                </button>
              </div>

              {/* 个人开发角色背景词 */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <label className="mb-1 block text-xs font-bold text-slate-800">
                  2. 个人工作背景说明（让 AI 拆出来的子任务更贴合你的日常开发）
                </label>
                <textarea
                  rows={2}
                  value={aiRolePrompt}
                  onChange={(e) => setAiRolePrompt(e.target.value)}
                  placeholder="例如：游戏客户端开发（Unity/C#），日常涉及配置表核对、UI 预制体拼装、网络协议联调、埋点与跨天自测..."
                  className="w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed text-slate-800 outline-none focus:border-blue-500"
                />
              </div>
            </>
          )}

          {/* ==================== Tab 2: 跨机云存档 ==================== */}
          {activeTab === 'sync' && (
            <>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="mb-2 text-xs font-bold text-slate-800">
                  选择跨电脑同步方式（平时本地 0 延迟，仅手动或退出时增量同步）
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSyncMode('off')
                      setSyncTestState({ loading: false, result: null })
                    }}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      syncMode === 'off'
                        ? 'border-slate-800 bg-white ring-2 ring-slate-900/10'
                        : 'border-slate-200 bg-white/70 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">仅本地单机</div>
                    <p className="mt-0.5 text-[10px] leading-snug text-slate-500">
                      不同步云端，仅存本机硬盘
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSyncMode('folder')
                      setSyncTestState({ loading: false, result: null })
                    }}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      syncMode === 'folder'
                        ? 'border-blue-500 bg-blue-50/60 ring-2 ring-blue-500/15'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">网盘同步文件夹</div>
                    <p className="mt-0.5 text-[10px] leading-snug text-slate-500">
                      最省事：选 iCloud / OneDrive / 坚果云本地目录
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSyncMode('webdav')
                      setSyncTestState({ loading: false, result: null })
                    }}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      syncMode === 'webdav'
                        ? 'border-blue-500 bg-blue-50/60 ring-2 ring-blue-500/15'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">WebDAV 直连</div>
                    <p className="mt-0.5 text-[10px] leading-snug text-slate-500">
                      免装网盘客户端：连坚果云 WebDAV 或 NAS
                    </p>
                  </button>
                </div>
              </div>

              {syncMode === 'folder' && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
                  <label className="block text-xs font-bold text-slate-800">
                    网盘本地同步文件夹路径
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      value={syncFolderPath}
                      onChange={(e) => setSyncFolderPath(e.target.value)}
                      placeholder="点击右侧按钮选择 iCloud Drive / OneDrive / 坚果云 下的子文件夹..."
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => void handlePickSyncFolder()}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      选择文件夹
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    提示：建议在网盘里新建一个专属子文件夹（如 <code className="rounded bg-slate-100 px-1">ScrumNovaSync</code>），请勿直接选择软件自身的本地存档目录。
                  </p>
                </div>
              )}

              {syncMode === 'webdav' && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-800">
                      WebDAV 目录地址
                    </label>
                    <input
                      value={webdavUrl}
                      onChange={(e) => setWebdavUrl(e.target.value)}
                      placeholder="https://dav.jianguoyun.com/dav/ScrumNova/"
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        账号（如坚果云注册邮箱）
                      </label>
                      <input
                        value={webdavUsername}
                        onChange={(e) => setWebdavUsername(e.target.value)}
                        placeholder="your-email@example.com"
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-slate-600">
                          应用密码
                        </label>
                        {settings.hasWebdavPassword && (
                          <button
                            type="button"
                            onClick={() =>
                              void clearStoredSecret('webdavPassword', '已清除 WebDAV 密码')
                            }
                            className="text-[10px] text-slate-400 hover:text-rose-600"
                          >
                            已保存 · 清除
                          </button>
                        )}
                      </div>
                      <input
                        type="password"
                        value={webdavPasswordDraft}
                        onChange={(e) => setWebdavPasswordDraft(e.target.value)}
                        placeholder={
                          settings.hasWebdavPassword
                            ? '已加密保存，留空不变；输入可覆盖'
                            : '填写第三方应用专用密码'
                        }
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <p className="text-[11px] leading-relaxed text-slate-500">
                    坚果云配置说明：登录网页版坚果云 → 右上角「账户信息 → 安全选项 → 第三方应用管理 → 添加应用」，即可复制服务器地址与生成的应用密码（若远端尚无 <code className="rounded bg-slate-100 px-1">ScrumNova</code> 子文件夹会自动创建）。
                  </p>
                </div>
              )}

              {syncMode !== 'off' && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                    <div className="min-w-0 flex-1 text-xs">
                      {syncTestState.result ? (
                        <span
                          className={`font-semibold ${
                            syncTestState.result.ok ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {syncTestState.result.message}
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          点击右侧检测目录读写权限及远端是否已有云存档
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={syncTestState.loading}
                      onClick={() => void handleTestSync()}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                    >
                      {syncTestState.loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      保存并检测云存档目录
                    </button>
                  </div>

                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-3">
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        退出 ScrumNova 时自动上传最新云存档
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        下班关软件自动增量上传（若检测到云端有冲突则安全跳过，绝不静默覆盖）
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={syncAutoOnQuit}
                      onChange={(e) => setSyncAutoOnQuit(e.target.checked)}
                      className="h-4 w-4 accent-blue-600"
                    />
                  </label>

                  {/* 立即执行云端上传/拉取 */}
                  <div className="space-y-2.5 rounded-xl border border-blue-200/80 bg-blue-50/40 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-slate-900">立即跨机同步</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {settings.lastSyncAt
                            ? `上次同步：${new Date(settings.lastSyncAt).toLocaleString('zh-CN', {
                                hour12: false
                              })}${settings.lastSyncDevice ? ` · ${settings.lastSyncDevice}` : ''}`
                            : '本机尚未执行过云同步'}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={syncActionBusy !== null}
                          onClick={() => void handleModalPushSync(false)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                          {syncActionBusy === 'push' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CloudUpload className="h-3.5 w-3.5" />
                          )}
                          上传本机存档
                        </button>

                        {confirmPullInModal ? (
                          <button
                            type="button"
                            disabled={syncActionBusy !== null}
                            onClick={() => void handleModalPullSync()}
                            onMouseLeave={() => setConfirmPullInModal(false)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                          >
                            确认拉取并覆盖本机（会自动留快照）
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={syncActionBusy !== null}
                            onClick={() => setConfirmPullInModal(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                          >
                            {syncActionBusy === 'pull' ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CloudDownload className="h-3.5 w-3.5" />
                            )}
                            从云端拉取
                          </button>
                        )}
                      </div>
                    </div>

                    {conflictManifest && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                          云端存在来自「{conflictManifest.deviceName}」的存档，请选择：
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleModalPullSync()}
                            className="rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-700"
                          >
                            先拉取云端
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleModalPushSync(true)}
                            className="rounded-md border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                          >
                            仍用本机覆盖云端
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* 离线完整备份包 (.zip) —— 任何模式下皆可用 */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-800">
                      本地离线备份包 (.zip)
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      一键打包全部空间、卡片与截图原图，适合手动留档或 U 盘/聊天软件拷贝迁移
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={syncActionBusy !== null}
                      onClick={() => void handleExportZip()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      导出 .zip
                    </button>
                    <button
                      type="button"
                      disabled={syncActionBusy !== null}
                      onClick={() => void handleImportZip()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      从 .zip 恢复
                    </button>
                  </div>
                </div>

                {syncActionFeedback && (
                  <p
                    className={`mt-2 text-xs font-semibold ${
                      syncActionFeedback.ok ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {syncActionFeedback.text}
                  </p>
                )}
              </div>

              {/* 自动回退快照（后悔药列表） */}
              {snapshots.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <History className="h-3.5 w-3.5 text-slate-600" />
                      本机自动回退快照（最近 {snapshots.length} 份后悔药）
                    </span>
                    <span className="text-[10px] text-slate-400">
                      每次拉取云端或导入备份前自动生成
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {snapshots.map((snap) => {
                      const confirming = confirmSnapshotId === snap.id
                      return (
                        <div
                          key={snap.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-800">
                              {snap.reason}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {new Date(snap.createdAt).toLocaleString('zh-CN', {
                                hour12: false
                              })}{' '}
                              · {snap.boardCount} 个空间 / {snap.cardCount} 张卡片
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={syncActionBusy !== null}
                            onClick={() => {
                              if (confirming) {
                                void handleRestoreSnapshot(snap.id)
                              } else {
                                setConfirmSnapshotId(snap.id)
                              }
                            }}
                            onMouseLeave={() => {
                              if (confirming) setConfirmSnapshotId(null)
                            }}
                            className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                              confirming
                                ? 'bg-amber-600 text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            <ArchiveRestore className="h-3 w-3" />
                            {confirming ? '确认回退此版本?' : '回退'}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {/* ==================== Tab 3: 桌面宠物 ==================== */}
          {activeTab === 'pet' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div>
                  <div className="text-xs font-bold text-slate-800">启用桌面宠物悬浮窗</div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    悬停查看进行中任务与下一步，不抢输入焦点；点击可打开主窗口定位卡片
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void window.scrumNova.petResetPosition().then(() => {
                        flashBanner('已重置到屏幕右下角 ✓')
                      })
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                  >
                    <RotateCcw className="h-3 w-3" />
                    重置位置
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.petEnabled}
                    onClick={() =>
                      void updatePetSetting(
                        { petEnabled: !settings.petEnabled },
                        !settings.petEnabled ? '桌面宠物已开启 ✓' : '桌面宠物已隐藏'
                      )
                    }
                    className={`relative h-6 w-11 rounded-full transition ${
                      settings.petEnabled ? 'bg-blue-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
                        settings.petEnabled ? 'translate-x-5.5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="mb-2 text-xs font-bold text-slate-800">外观模式</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void updatePetSetting({ petDisplayMode: 'pet' })}
                    className={`flex items-center gap-3 rounded-xl border bg-white p-3 text-left transition ${
                      settings.petDisplayMode === 'pet'
                        ? 'border-blue-500 ring-2 ring-blue-500/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <PetAvatar
                      mode="pet"
                      character={settings.petCharacter}
                      state="doing"
                      className="h-12 w-12 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">桌宠模式</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        根据状态切换表情与微动作
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => void updatePetSetting({ petDisplayMode: 'orb' })}
                    className={`flex items-center gap-3 rounded-xl border bg-white p-3 text-left transition ${
                      settings.petDisplayMode === 'orb'
                        ? 'border-blue-500 ring-2 ring-blue-500/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <PetAvatar
                      mode="orb"
                      character={settings.petCharacter}
                      state="doing"
                      doingCount={1}
                      className="h-12 w-12 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">极简球模式</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        小巧贴边无打扰，保留数量徽标
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">宠物大小</span>
                  <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-blue-700 ring-1 ring-slate-200">
                    {settings.petSize}px
                  </span>
                </div>
                <div className="mb-2.5 grid grid-cols-4 gap-2">
                  {[
                    { size: 64, label: '小 64' },
                    { size: 96, label: '中 96' },
                    { size: 120, label: '大 120' },
                    { size: 144, label: '特大 144' }
                  ].map((preset) => {
                    const active = settings.petSize === preset.size
                    return (
                      <button
                        key={preset.size}
                        type="button"
                        onClick={() => void updatePetSetting({ petSize: preset.size })}
                        className={`rounded-lg border py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'border-blue-500 bg-blue-50 text-blue-700 ring-1 ring-blue-500/20'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {preset.label}
                      </button>
                    )
                  })}
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] text-slate-400">56px</span>
                  <input
                    type="range"
                    min={56}
                    max={160}
                    step={4}
                    value={settings.petSize}
                    onChange={(e) =>
                      void updatePetSetting({ petSize: Number(e.target.value) })
                    }
                    className="flex-1 accent-blue-600"
                  />
                  <span className="text-[11px] text-slate-400">160px</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">桌宠形象（7 款内置）</span>
                  <span className="text-[11px] text-slate-400">点击即刻切换</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {PET_CHARACTERS.map((ch) => {
                    const active = settings.petCharacter === ch.id
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() =>
                          void updatePetSetting({ petCharacter: ch.id, petDisplayMode: 'pet' })
                        }
                        className={`flex flex-col items-center rounded-xl border bg-white px-2 py-2.5 text-center transition ${
                          active
                            ? 'border-blue-500 ring-2 ring-blue-500/20'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <PetAvatar
                          mode="pet"
                          character={ch.id}
                          state="doing"
                          className="h-12 w-12"
                        />
                        <div className="mt-1 text-xs font-bold text-slate-900">{ch.name}</div>
                        <div className="text-[10px] text-slate-500">{ch.tag}</div>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="mb-2 text-xs font-bold text-slate-800">悬停气泡展示范围</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void updatePetSetting({ petTaskScope: 'current' })}
                    className={`rounded-xl border bg-white p-2.5 text-left transition ${
                      settings.petTaskScope === 'current'
                        ? 'border-blue-500 ring-2 ring-blue-500/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">仅当前选中空间（默认）</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      聚焦你当前打开的看板中的进行中任务
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => void updatePetSetting({ petTaskScope: 'all' })}
                    className={`rounded-xl border bg-white p-2.5 text-left transition ${
                      settings.petTaskScope === 'all'
                        ? 'border-blue-500 ring-2 ring-blue-500/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">所有空间进行中任务</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      聚合全部看板正在推进的卡片并标出空间
                    </div>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-600">
                <span className="font-bold text-slate-800">操作说明：</span>
                悬停弹出任务气泡（纯看进度与下一步） · 左键点击打开主窗口 · 按住拖拽自由移动（靠近屏幕左右边缘自动吸附） · 右键可快速切换模式、形象、范围或临时隐藏。
              </div>
            </>
          )}

          {/* ==================== Tab 4: 快捷与数据 ==================== */}
          {activeTab === 'general' && (
            <>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Keyboard className="h-4 w-4 text-blue-600" />
                  全局秒记快捷键（任意软件下直接唤起）
                </div>
                <p className="mb-2.5 text-[11px] text-slate-500">
                  在写代码或看聊天软件时按下快捷键，即可弹出秒记条，回车存卡片
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRecording(true)
                      setShortcutMsg(null)
                    }}
                    onKeyDown={(e) => {
                      if (!recording) return
                      e.preventDefault()
                      if (e.key === 'Escape') {
                        setRecording(false)
                        return
                      }
                      const acc = keyEventToAccelerator(e)
                      if (acc) {
                        void saveShortcut(acc)
                      }
                    }}
                    className={`flex-1 rounded-lg border px-3 py-1.5 text-left font-mono text-xs font-semibold transition ${
                      recording
                        ? 'border-blue-500 bg-blue-50 text-blue-700 ring-2 ring-blue-500/20'
                        : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400'
                    }`}
                  >
                    {recording
                      ? '请按下新的组合键（如 Cmd+Shift+Space）...'
                      : settings.quickCaptureShortcut}
                  </button>

                  <button
                    type="button"
                    onClick={() => void saveShortcut('CommandOrControl+Shift+N')}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                  >
                    恢复默认
                  </button>
                </div>

                {shortcutMsg && (
                  <p
                    className={`mt-1.5 text-[11px] font-semibold ${
                      shortcutMsg.ok ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {shortcutMsg.text}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="mb-2 text-xs font-bold text-slate-800">内置快捷键速查</div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11px] text-slate-600">
                  <div className="flex items-center justify-between">
                    <span>全局历史搜索</span>
                    <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] ring-1 ring-slate-200">
                      ⌘K
                    </kbd>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>新建任务卡片</span>
                    <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] ring-1 ring-slate-200">
                      ⌘N
                    </kbd>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>AI 整理需求入池</span>
                    <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] ring-1 ring-slate-200">
                      ⌘⇧I
                    </kbd>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>显示/收起需求池</span>
                    <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] ring-1 ring-slate-200">
                      ⌘B
                    </kbd>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>打开归档箱</span>
                    <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] ring-1 ring-slate-200">
                      ⌘⇧A
                    </kbd>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>详情页粘贴截图</span>
                    <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] ring-1 ring-slate-200">
                      ⌘V
                    </kbd>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>偏好与助理设置</span>
                    <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] ring-1 ring-slate-200">
                      ⌘,
                    </kbd>
                  </div>
                </div>
              </div>

              {dbStatus && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-[11px] text-slate-500 select-text">
                  <div className="mb-1.5 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-bold text-slate-800">
                      <Database className="h-3.5 w-3.5 text-emerald-600" />
                      本地离线存档目录（当前共 {dbStatus.boardCount} 个空间 · {dbStatus.cardCount} 张卡片）
                    </div>
                    <button
                      type="button"
                      onClick={() => void window.scrumNova.openDataDirectory()}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <FolderOpen className="h-3 w-3" />
                      打开目录
                    </button>
                  </div>
                  <div className="break-all font-mono text-[10px] text-slate-500">
                    {dbStatus.dbPath}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* 底部保存操作栏 */}
        <div className="flex shrink-0 items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
          <div className="text-xs">
            {globalSaveBanner ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {globalSaveBanner}
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">
                不配置任何联网项也可正常单机使用，需要哪块填哪块即可
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
            >
              关闭
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void persistCurrentDraft(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              保存设置
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

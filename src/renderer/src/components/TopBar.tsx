import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Archive,
  Cloud,
  CloudDownload,
  CloudUpload,
  Flame,
  Gauge,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  SlidersHorizontal,
  Sparkles
} from 'lucide-react'
import type {
  Board,
  Card,
  Epic,
  RemoteSyncManifest,
  SourceConfig,
  SyncStatusInfo,
  UpdateBoardInput
} from '@shared/types'
import { BOARD_PRESET_COLORS, type EpicFilter, type SourceFilter } from '../constants'
import type { SettingsTabKey } from './SettingsModal'

interface TopBarProps {
  board: Board | undefined
  cards: Card[]
  allBoardCards: Card[]
  epics: Epic[]
  epicFilter: EpicFilter
  onChangeEpicFilter: (filter: EpicFilter) => void
  sources: SourceConfig[]
  archivedCount: number
  sourceFilter: SourceFilter
  syncStatus: SyncStatusInfo | null
  onRefreshSyncStatus: () => Promise<void>
  onSyncDataChanged: () => Promise<void>
  onChangeFilter: (filter: SourceFilter) => void
  onUpdateBoard: (input: UpdateBoardInput) => Promise<void>
  onOpenSearch: () => void
  onOpenArchive: () => void
  onOpenSettings: (tab?: SettingsTabKey) => void
  onOpenAiOrganize: () => void
  onOpenQuickNewCard: () => void
}

export function TopBar({
  board,
  cards,
  allBoardCards,
  epics,
  epicFilter,
  onChangeEpicFilter,
  sources,
  archivedCount,
  sourceFilter,
  syncStatus,
  onRefreshSyncStatus,
  onSyncDataChanged,
  onChangeFilter,
  onUpdateBoard,
  onOpenSearch,
  onOpenArchive,
  onOpenSettings,
  onOpenAiOrganize,
  onOpenQuickNewCard
}: TopBarProps) {
  const [editingBoard, setEditingBoard] = useState(false)
  const [editName, setEditName] = useState('')
  const [editLimit, setEditLimit] = useState('30')
  const [editColor, setEditColor] = useState(BOARD_PRESET_COLORS[0])

  const [syncPopoverOpen, setSyncPopoverOpen] = useState(false)
  const [syncBusy, setSyncBusy] = useState<'push' | 'pull' | 'check' | null>(null)
  const [syncNotice, setSyncNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const [conflictManifest, setConflictManifest] = useState<RemoteSyncManifest | null>(null)
  const [confirmPull, setConfirmPull] = useState(false)
  const syncWrapRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (board) {
      setEditName(board.name)
      setEditLimit(String(board.weeklyLimitHours))
      setEditColor(board.color)
    }
    setEditingBoard(false)
  }, [board?.id])

  useEffect(() => {
    if (!syncPopoverOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (syncWrapRef.current && !syncWrapRef.current.contains(e.target as Node)) {
        setSyncPopoverOpen(false)
        setConfirmPull(false)
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    return () => window.removeEventListener('mousedown', onPointerDown)
  }, [syncPopoverOpen])

  const boardCards = cards.filter((c) => c.status !== 'inbox')
  const totalBoardNonInbox = allBoardCards.filter((c) => c.status !== 'inbox')
  const activeWorkloadCards = totalBoardNonInbox.filter((c) => c.status !== 'done')
  const scheduledHours = activeWorkloadCards.reduce((sum, c) => sum + (c.estimateHours ?? 0), 0)
  const doneHours = totalBoardNonInbox
    .filter((c) => c.status === 'done')
    .reduce((sum, c) => sum + (c.estimateHours ?? 0), 0)

  const limitHours = board?.weeklyLimitHours ?? 30
  const ratio = limitHours > 0 ? scheduledHours / limitHours : 0
  const percent = Math.min(100, Math.round(ratio * 100))

  const barColor =
    ratio > 1 ? 'bg-red-500' : ratio >= 0.8 ? 'bg-amber-500' : 'bg-emerald-500'

  const urgentCount = boardCards.filter((c) => c.isUrgentInsert).length

  const handleSaveBoard = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!board || !editName.trim()) return
    const parsedLimit = Number(editLimit)
    await onUpdateBoard({
      id: board.id,
      name: editName.trim(),
      color: editColor,
      weeklyLimitHours: Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 30
    })
    setEditingBoard(false)
  }

  const handleClickSyncButton = () => {
    if (!syncStatus || syncStatus.mode === 'off' || !syncStatus.configured) {
      onOpenSettings('sync')
      return
    }
    setSyncNotice(null)
    setConfirmPull(false)
    setSyncPopoverOpen((v) => !v)
  }

  const handleCheckRemoteNow = async () => {
    setSyncBusy('check')
    setSyncNotice(null)
    try {
      await onRefreshSyncStatus()
    } finally {
      setSyncBusy(null)
    }
  }

  const handlePushNow = async (force = false) => {
    setSyncBusy('push')
    setSyncNotice(null)
    setConfirmPull(false)
    try {
      const res = await window.scrumNova.pushCloudSync(force)
      if (res.status === 'conflict') {
        setConflictManifest(res.manifest ?? null)
        setSyncNotice({ ok: false, text: res.message })
      } else if (res.status === 'ok') {
        setConflictManifest(null)
        setSyncNotice({ ok: true, text: res.message })
        await onSyncDataChanged()
      } else {
        setSyncNotice({ ok: false, text: res.message })
      }
    } finally {
      setSyncBusy(null)
    }
  }

  const handlePullNow = async () => {
    setSyncBusy('pull')
    setSyncNotice(null)
    setConfirmPull(false)
    setConflictManifest(null)
    try {
      const res = await window.scrumNova.pullCloudSync()
      setSyncNotice({ ok: res.status === 'ok', text: res.message })
      if (res.status === 'ok') {
        await onSyncDataChanged()
      }
    } finally {
      setSyncBusy(null)
    }
  }

  const isSyncConfigured = Boolean(syncStatus && syncStatus.mode !== 'off' && syncStatus.configured)
  const hasRemoteUpdate = Boolean(isSyncConfigured && syncStatus?.hasRemoteUpdate)

  return (
    <header className="relative shrink-0 border-b border-slate-200 bg-white">
      {/* 第一行：主栏（空间标识 + 全局搜索 + 全局操作） */}
      <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          {board && (
            <>
              <span
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: board.color }}
              />
              <h2 className="min-w-0 max-w-48 truncate text-sm font-bold text-slate-900">
                {board.name}
              </h2>
              <button
                type="button"
                onClick={() => setEditingBoard((v) => !v)}
                title="空间名称与每周负载上限设置"
                className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <Settings2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onOpenSearch}
            title="全局搜索所有空间与历史归档卡片 (Cmd+K)"
            className="ml-1 inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-500 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-800"
          >
            <Search className="h-3.5 w-3.5" />
            <span>搜索</span>
            <kbd className="rounded bg-white px-1 py-0.2 font-mono text-[10px] font-semibold text-slate-400 ring-1 ring-slate-200">
              ⌘K
            </kbd>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* 跨机云存档按钮与快捷浮层 */}
          <div ref={syncWrapRef} className="relative">
            <button
              type="button"
              onClick={handleClickSyncButton}
              title={
                !isSyncConfigured
                  ? '点击配置跨机云存档（网盘目录 / WebDAV）'
                  : hasRemoteUpdate
                    ? '检测到另一台电脑上传的新存档，点击拉取'
                    : '打开云存档快捷面板（一键上传 / 拉取）'
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                hasRemoteUpdate
                  ? 'border-blue-400 bg-blue-50 font-bold text-blue-700 ring-2 ring-blue-500/15 hover:bg-blue-100/80'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Cloud className={`h-3.5 w-3.5 ${hasRemoteUpdate ? 'text-blue-600' : ''}`} />
              <span>{hasRemoteUpdate ? '云端有更新' : '云存档'}</span>
              {isSyncConfigured && (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    hasRemoteUpdate
                      ? 'animate-pulse bg-blue-600'
                      : syncStatus?.hasLocalUnsyncedChanges
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                  }`}
                />
              )}
            </button>

            {syncPopoverOpen && syncStatus && (
              <div className="absolute top-10 right-0 z-40 w-82 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xl">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900">
                    跨机云存档 · {syncStatus.mode === 'webdav' ? 'WebDAV 直连' : '网盘文件夹'}
                  </span>
                  <button
                    type="button"
                    disabled={syncBusy !== null}
                    onClick={() => void handleCheckRemoteNow()}
                    title="重新检测云端存档状态"
                    className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncBusy === 'check' ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <div className="space-y-1.5 rounded-xl bg-slate-50 p-2.5 text-[11px] text-slate-600">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">本机状态</span>
                    <span className="font-medium text-slate-800">
                      {syncStatus.lastSyncAt
                        ? `${new Date(syncStatus.lastSyncAt).toLocaleString('zh-CN', {
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false
                          })}${syncStatus.hasLocalUnsyncedChanges ? '（有新改动待上传）' : '（已同步）'}`
                        : '尚未同步'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">云端最新</span>
                    {syncStatus.remoteManifest ? (
                      <span
                        className={`font-medium ${
                          hasRemoteUpdate ? 'font-bold text-blue-700' : 'text-slate-800'
                        }`}
                      >
                        {syncStatus.remoteManifest.deviceName} ·{' '}
                        {new Date(syncStatus.remoteManifest.updatedAt).toLocaleString('zh-CN', {
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: false
                        })}{' '}
                        ({syncStatus.remoteManifest.cardCount}卡)
                      </span>
                    ) : (
                      <span className="text-slate-400">暂无云端记录</span>
                    )}
                  </div>
                </div>

                {syncStatus.error && (
                  <p className="mt-2 text-[11px] font-medium text-rose-600">{syncStatus.error}</p>
                )}

                {conflictManifest ? (
                  <div className="mt-2.5 space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                    <div className="flex items-start gap-1.5 font-semibold">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span>
                        云端已有来自「{conflictManifest.deviceName}」的新存档，为防误覆盖请选择：
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={syncBusy !== null}
                        onClick={() => void handlePullNow()}
                        className="rounded-lg bg-blue-600 py-1.5 font-bold text-white hover:bg-blue-700"
                      >
                        先拉取云端
                      </button>
                      <button
                        type="button"
                        disabled={syncBusy !== null}
                        onClick={() => void handlePushNow(true)}
                        className="rounded-lg border border-amber-400 bg-white py-1.5 font-bold text-amber-900 hover:bg-amber-100"
                      >
                        用本机覆盖云端
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={syncBusy !== null}
                      onClick={() => void handlePushNow(false)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-2.5 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {syncBusy === 'push' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CloudUpload className="h-3.5 w-3.5" />
                      )}
                      上传存档
                    </button>

                    {confirmPull ? (
                      <button
                        type="button"
                        disabled={syncBusy !== null}
                        onClick={() => void handlePullNow()}
                        className="inline-flex items-center justify-center rounded-xl bg-amber-600 px-2 py-2 text-[11px] font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                      >
                        确认拉取?(已自动留备份)
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={syncBusy !== null || !syncStatus.remoteManifest}
                        onClick={() => {
                          if (syncStatus.hasLocalUnsyncedChanges && syncStatus.lastSyncAt) {
                            setConfirmPull(true)
                          } else {
                            void handlePullNow()
                          }
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition disabled:opacity-45 ${
                          hasRemoteUpdate
                            ? 'border-blue-500 bg-blue-50 text-blue-700 hover:bg-blue-100'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {syncBusy === 'pull' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CloudDownload className="h-3.5 w-3.5" />
                        )}
                        拉取云端
                      </button>
                    )}
                  </div>
                )}

                {syncNotice && (
                  <p
                    className={`mt-2 text-[11px] font-semibold ${
                      syncNotice.ok ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {syncNotice.text}
                  </p>
                )}

                <div className="mt-2.5 border-t border-slate-100 pt-2 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setSyncPopoverOpen(false)
                      onOpenSettings('sync')
                    }}
                    className="text-[11px] font-semibold text-slate-500 hover:text-blue-600"
                  >
                    云存档设置与本地回退快照 →
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenArchive}
            title="查看当前空间已归档卡片"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>归档箱</span>
            {archivedCount > 0 && (
              <span className="rounded-full bg-slate-200 px-1.5 py-0.2 text-[10px] font-bold text-slate-700">
                {archivedCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenSettings('ai')}
            title="私人助理与系统设置：AI / 云存档 / 快捷键 (Cmd+,)"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>设置</span>
          </button>

          <div className="mx-0.5 h-4 w-px bg-slate-200" />

          <button
            type="button"
            onClick={onOpenAiOrganize}
            title="粘贴飞书/微信长文本或截图，AI 自动拆解成结构化卡片 (Cmd+Shift+I)"
            className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-xs font-bold text-violet-700 transition hover:bg-violet-100"
          >
            <Sparkles className="h-3.5 w-3.5 text-violet-600" />
            <span>AI 整理</span>
          </button>

          <button
            type="button"
            onClick={onOpenQuickNewCard}
            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            新建卡片
          </button>
        </div>
      </div>

      {/* 第二行：次栏（视图筛选 + 负载进度） */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-slate-100 bg-slate-50/70 px-4 py-1.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          {epics.length > 0 && (
            <select
              value={epicFilter}
              onChange={(e) => onChangeEpicFilter(e.target.value as EpicFilter)}
              title="按大需求项目筛选面板"
              className={`max-w-44 shrink-0 rounded-lg border px-2 py-1 text-xs font-semibold outline-none transition ${
                epicFilter !== 'all'
                  ? 'border-violet-300 bg-violet-50 text-violet-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
              }`}
            >
              <option value="all">全部项目视图</option>
              <option value="none">仅独立散单</option>
              {epics.map((ep) => (
                <option key={ep.id} value={ep.id}>
                  📦 {ep.title} ({ep.doneCards}/{ep.totalCards})
                </option>
              ))}
            </select>
          )}

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/65 p-0.5">
            <button
              type="button"
              onClick={() => onChangeFilter('all')}
              className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                sourceFilter === 'all'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
              }`}
            >
              全部 ({boardCards.length})
            </button>

            {sources.map((s) => {
              const active = sourceFilter === s.id
              const count = boardCards.filter((c) => c.source === s.id).length
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onChangeFilter(active ? 'all' : s.id)}
                  className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? 'text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                  }`}
                  style={active ? { backgroundColor: s.color } : undefined}
                >
                  {s.name} ({count})
                </button>
              )
            })}

            <button
              type="button"
              onClick={() => onChangeFilter(sourceFilter === 'urgent' ? 'all' : 'urgent')}
              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                sourceFilter === 'urgent'
                  ? 'bg-orange-600 text-white shadow-xs'
                  : 'text-orange-700 hover:bg-orange-100/70'
              }`}
            >
              <Flame className="h-3 w-3" />
              仅插单 ({urgentCount})
            </button>
          </div>
        </div>

        <div className="shrink-0">
          <div
            onClick={() => setEditingBoard(true)}
            title={`未完成负载 ${scheduledHours}h / 建议上限 ${limitHours}h（已完成 ${doneHours}h），点击可调整上限`}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1 hover:bg-slate-100/80"
          >
            <Gauge
              className={`h-4 w-4 ${
                ratio > 1 ? 'text-red-600' : ratio >= 0.8 ? 'text-amber-600' : 'text-emerald-600'
              }`}
            />
            <div className="min-w-28">
              <div className="mb-1 flex items-center justify-between gap-2 text-[11px] leading-none font-semibold">
                <span className={ratio > 1 ? 'text-red-600' : 'text-slate-700'}>
                  已排 {scheduledHours}h / {limitHours}h
                </span>
                {ratio > 1 && <span className="font-bold text-red-600">超载!</span>}
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div className={`h-full transition-all ${barColor}`} style={{ width: `${percent}%` }} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {editingBoard && board && (
        <form
          onSubmit={(e) => void handleSaveBoard(e)}
          className="absolute top-12 left-4 z-30 w-72 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl"
        >
          <div className="mb-2 text-xs font-bold text-slate-800">空间与负载上限设置</div>
          <label className="block text-[11px] font-medium text-slate-500">空间名称</label>
          <input
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            className="mt-1 mb-2.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
          />

          <label className="block text-[11px] font-medium text-slate-500">
            看板建议负载上限（小时）
          </label>
          <input
            type="number"
            step="1"
            min="1"
            value={editLimit}
            onChange={(e) => setEditLimit(e.target.value)}
            className="mt-1 mb-2.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
          />

          <label className="block text-[11px] font-medium text-slate-500">主题色</label>
          <div className="mt-1.5 mb-3 flex items-center gap-2">
            {BOARD_PRESET_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setEditColor(c)}
                className={`h-5 w-5 rounded-full ${
                  editColor === c ? 'ring-2 ring-slate-900 ring-offset-1' : 'opacity-75'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>

          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setEditingBoard(false)}
              className="rounded-md px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-100"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-md bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
            >
              保存
            </button>
          </div>
        </form>
      )}
    </header>
  )
}

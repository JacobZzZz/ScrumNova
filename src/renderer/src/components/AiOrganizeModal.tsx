import { useEffect, useRef, useState } from 'react'
import {
  CheckSquare,
  Flame,
  ImagePlus,
  Loader2,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  X
} from 'lucide-react'
import type {
  AppSettings,
  CardPriority,
  CardSource,
  CardStatus,
  Epic,
  SourceConfig
} from '@shared/types'
import { PRIORITIES } from '../constants'
import type { SettingsTabKey } from './SettingsModal'

interface EditableDraftCard {
  uid: string
  selected: boolean
  title: string
  status: CardStatus
  source: CardSource
  priority: CardPriority
  isUrgentInsert: boolean
  estimateInput: string
  nextStep: string
  description: string
  subtasks: string[]
}

interface AiOrganizeModalProps {
  open: boolean
  boardId: string
  sources: SourceConfig[]
  epics: Epic[]
  defaultEpicId?: string | null
  defaultStatus?: CardStatus
  initialText?: string
  initialImages?: string[]
  onClose: () => void
  onCreated: () => Promise<void>
  onOpenSettings: (tab?: SettingsTabKey) => void
}

export function AiOrganizeModal({
  open,
  boardId,
  sources,
  epics,
  defaultEpicId = null,
  defaultStatus = 'inbox',
  initialText = '',
  initialImages = [],
  onClose,
  onCreated,
  onOpenSettings
}: AiOrganizeModalProps) {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [rawText, setRawText] = useState('')
  const [images, setImages] = useState<string[]>([])
  const [selectedEpicId, setSelectedEpicId] = useState<string>('')
  const [targetStatus, setTargetStatus] = useState<CardStatus>(defaultStatus)
  const [attachOriginalImages, setAttachOriginalImages] = useState(true)

  const [analyzing, setAnalyzing] = useState(false)
  const [creating, setCreating] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [engineBadge, setEngineBadge] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<EditableDraftCard[]>([])

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!open) return
    setRawText(initialText)
    setImages(initialImages)
    setSelectedEpicId(defaultEpicId ?? '')
    setTargetStatus(defaultStatus)
    setErrorMsg(null)
    setEngineBadge(null)
    setDrafts([])
    void window.scrumNova.getSettings().then(setSettings)
  }, [open, initialText, initialImages, defaultEpicId, defaultStatus])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !analyzing && !creating) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, analyzing, creating, onClose])

  if (!open) return null

  const isAiConfigured = settings
    ? settings.aiProvider === 'deepseek'
      ? settings.hasDeepseekApiKey
      : settings.hasGeminiApiKey
    : true

  const activeProviderLabel = settings
    ? settings.aiProvider === 'deepseek'
      ? `DeepSeek · ${settings.deepseekModel}`
      : `Gemini · ${settings.geminiModel}`
    : 'AI 助理'

  const readFilesAsDataUrls = async (files: File[]) => {
    const imageFiles = files.filter((f) => f.type.startsWith('image/'))
    if (imageFiles.length === 0) return

    const urls = await Promise.all(
      imageFiles.map(
        (file) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result))
            reader.onerror = () => reject(reader.error)
            reader.readAsDataURL(file)
          })
      )
    )
    setImages((prev) => [...prev, ...urls].slice(0, 6))
  }

  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = Array.from(e.clipboardData.items)
    const imageFiles = items
      .filter((it) => it.type.startsWith('image/'))
      .map((it) => it.getAsFile())
      .filter((f): f is File => Boolean(f))

    if (imageFiles.length > 0) {
      e.preventDefault()
      await readFilesAsDataUrls(imageFiles)
    }
  }

  const handleAnalyze = async () => {
    if (analyzing) return
    if (!rawText.trim() && images.length === 0) {
      setErrorMsg('请先粘贴需求文本或至少一张截图')
      return
    }

    setAnalyzing(true)
    setErrorMsg(null)
    try {
      const boundEpic = epics.find((e) => e.id === selectedEpicId)
      const res = await window.scrumNova.aiOrganizeRequirements({
        rawText,
        imageDataUrls: images,
        epicContext: boundEpic
          ? { title: boundEpic.title, description: boundEpic.description }
          : undefined
      })

      setEngineBadge(
        `${res.provider === 'gemini' ? 'Gemini 视觉直读' : res.usedLocalOcr ? 'DeepSeek + 本地离线 OCR' : 'DeepSeek'} · ${res.model}`
      )

      const mapped: EditableDraftCard[] = res.cards.map((c, idx) => ({
        uid: `${Date.now()}-${idx}`,
        selected: true,
        title: c.title,
        status: targetStatus,
        source: sources.some((s) => s.id === c.source) ? c.source : (sources[0]?.id ?? 'planner'),
        priority: c.priority,
        isUrgentInsert: c.isUrgentInsert,
        estimateInput: c.estimateHours !== null ? String(c.estimateHours) : '',
        nextStep: c.nextStep,
        description: c.description,
        subtasks: c.subtasks.length > 0 ? c.subtasks : ['']
      }))

      setDrafts(mapped)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI 整理失败')
    } finally {
      setAnalyzing(false)
    }
  }

  const updateDraft = (uid: string, patch: Partial<EditableDraftCard>) => {
    setDrafts((prev) => prev.map((d) => (d.uid === uid ? { ...d, ...patch } : d)))
  }

  const handleApplyStatusToAll = (nextStatus: CardStatus) => {
    setTargetStatus(nextStatus)
    setDrafts((prev) => prev.map((d) => ({ ...d, status: nextStatus })))
  }

  const selectedDrafts = drafts.filter((d) => d.selected && d.title.trim())

  const handleBatchCreate = async () => {
    if (creating || selectedDrafts.length === 0 || !boardId) return
    setCreating(true)
    setErrorMsg(null)
    try {
      await window.scrumNova.batchCreateCards({
        items: selectedDrafts.map((d) => {
          const parsedEst = d.estimateInput.trim() === '' ? null : Number(d.estimateInput.trim())
          return {
            boardId,
            epicId: selectedEpicId || null,
            title: d.title.trim(),
            status: d.status,
            source: d.source,
            priority: d.priority,
            isUrgentInsert: d.isUrgentInsert,
            estimateHours:
              parsedEst !== null && Number.isFinite(parsedEst) && parsedEst >= 0 ? parsedEst : null,
            nextStep: d.nextStep.trim(),
            description: d.description.trim(),
            subtasks: d.subtasks.map((s) => s.trim()).filter(Boolean)
          }
        }),
        attachImageDataUrls: attachOriginalImages && images.length > 0 ? images : undefined
      })

      await onCreated()
      onClose()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '批量创建卡片失败')
    } finally {
      setCreating(false)
    }
  }

  return (
    <div
      onClick={() => {
        if (!analyzing && !creating) onClose()
      }}
      onPaste={(e) => void handlePaste(e)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[84vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* 顶栏 */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">
                  AI 整理需求 · 图文一键拆卡片
                </h3>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                  {activeProviderLabel}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                粘贴飞书/微信聊天记录或需求文档，支持 Cmd+V 贴表格与标注截图，AI 自动拆成结构化候选卡片
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenSettings('ai')
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <Settings className="h-3.5 w-3.5" />
              切换模型
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 未配置 Key 引导条 */}
        {!isAiConfigured && (
          <div className="flex shrink-0 items-center justify-between border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-xs text-amber-900">
            <span>当前选中的 AI 服务商尚未配置 API Key，配置后即可使用一键拆卡与子任务拆解。</span>
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenSettings('ai')
              }}
              className="rounded-lg bg-amber-600 px-3 py-1 font-bold text-white hover:bg-amber-700"
            >
              去设置填写 API Key →
            </button>
          </div>
        )}

        {/* 主体双栏 */}
        <div className="grid min-h-0 flex-1 grid-cols-12 divide-x divide-slate-200 overflow-hidden">
          {/* 左栏：原始文本与截图输入 */}
          <div className="col-span-5 flex min-h-0 flex-col bg-slate-50/60 p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">1. 粘贴原始记录或截图</span>
              <span className="text-[10px] text-slate-400">Cmd+Enter 快速提炼</span>
            </div>

            <textarea
              autoFocus
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault()
                  void handleAnalyze()
                }
              }}
              placeholder={`直接粘贴策划发来的大段文字、群聊记录或会议纪要...\n\n例如：\n「1. 周五前把新签到活动的界面和领奖协议接完，倒计时结束保留24h入口；\n2. 背包红点跨天偶发不消失帮忙修一下，比较急！」`}
              className="min-h-0 flex-1 resize-none rounded-xl border border-slate-300 bg-white p-3 text-xs leading-relaxed text-slate-800 outline-none focus:border-violet-500"
            />

            {/* 截图粘贴预览条 */}
            <div className="mt-3 rounded-xl border border-slate-200 bg-white p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-600">
                  附带截图 ({images.length}/6) · 支持直接 Cmd+V 粘贴
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                >
                  <ImagePlus className="h-3 w-3 text-violet-600" />
                  选本地图
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  onChange={(e) => {
                    const list = e.target.files ? Array.from(e.target.files) : []
                    void readFilesAsDataUrls(list)
                    e.currentTarget.value = ''
                  }}
                />
              </div>

              {images.length > 0 && (
                <>
                  <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                    {images.map((url, idx) => (
                      <div
                        key={idx}
                        className="group relative h-16 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                      >
                        <img src={url} alt="" className="h-full w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 rounded-full bg-slate-900/70 p-0.5 text-white hover:bg-rose-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <label className="mt-1.5 flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600">
                    <input
                      type="checkbox"
                      checked={attachOriginalImages}
                      onChange={(e) => setAttachOriginalImages(e.target.checked)}
                      className="h-3.5 w-3.5 accent-violet-600"
                    />
                    入库时自动将截图保存为卡片附件（保留原始凭证）
                  </label>
                </>
              )}
            </div>

            {/* 默认目标位置 + 归属大需求 + 开始提炼按钮 */}
            <div className="mt-3 space-y-2">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <select
                  value={selectedEpicId}
                  onChange={(e) => setSelectedEpicId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 outline-none"
                >
                  <option value="">无所属大需求（独立散单）</option>
                  {epics.map((ep) => (
                    <option key={ep.id} value={ep.id}>
                      归属大需求：{ep.title}
                    </option>
                  ))}
                </select>

                <select
                  value={targetStatus}
                  onChange={(e) => handleApplyStatusToAll(e.target.value as CardStatus)}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 outline-none"
                >
                  <option value="inbox">默认放入：需求池</option>
                  <option value="todo">默认放入：待办列</option>
                  <option value="doing">默认放入：进行中</option>
                </select>
              </div>

              <button
                type="button"
                disabled={analyzing || (!rawText.trim() && images.length === 0)}
                onClick={() => void handleAnalyze()}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-violet-700 disabled:opacity-45"
              >
                {analyzing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {analyzing ? 'AI 正在拆解小需求...' : drafts.length > 0 ? '重新提炼拆解' : '开始 AI 提炼小需求'}
              </button>
            </div>
          </div>

          {/* 右栏：候选卡片预览与微调 */}
          <div className="col-span-7 flex min-h-0 flex-col bg-white">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-800">
                  2. 预览与微调候选卡片
                </span>
                {drafts.length > 0 && (
                  <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                    已选 {selectedDrafts.length} / {drafts.length} 张
                  </span>
                )}
                {engineBadge && (
                  <span className="text-[10px] text-slate-400">{engineBadge}</span>
                )}
              </div>

              {drafts.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const allSelected = drafts.every((d) => d.selected)
                    setDrafts((prev) => prev.map((d) => ({ ...d, selected: !allSelected })))
                  }}
                  className="text-[11px] font-semibold text-violet-600 hover:underline"
                >
                  {drafts.every((d) => d.selected) ? '取消全选' : '全选'}
                </button>
              )}
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              {analyzing && (
                <div className="flex h-full flex-col items-center justify-center gap-2.5 text-slate-500">
                  <Loader2 className="h-6 w-6 animate-spin text-violet-600" />
                  <p className="text-xs font-semibold">
                    正在结合你的工作背景提炼标题、优先级与开发步骤...
                  </p>
                </div>
              )}

              {!analyzing && drafts.length === 0 && (
                <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 px-6 text-center text-xs leading-relaxed text-slate-400">
                  <Sparkles className="mb-2 h-6 w-6 text-slate-300" />
                  <p className="font-semibold text-slate-500">候选卡片将在此处生成预览</p>
                  <p className="mt-1">
                    落库前可自由勾选、修改标题、调整优先级与增删子任务，确认无误后再一键创建
                  </p>
                </div>
              )}

              {!analyzing &&
                drafts.map((d, index) => (
                  <div
                    key={d.uid}
                    className={`rounded-xl border p-3.5 transition ${
                      d.selected
                        ? 'border-violet-300 bg-violet-50/20 shadow-2xs'
                        : 'border-slate-200 bg-slate-50/60 opacity-60'
                    }`}
                  >
                    {/* 卡片头部：勾选 + 标题 + 删除候选 */}
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={d.selected}
                        onChange={(e) => updateDraft(d.uid, { selected: e.target.checked })}
                        className="h-4 w-4 shrink-0 cursor-pointer accent-violet-600"
                      />
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                        #{index + 1}
                      </span>
                      <input
                        value={d.title}
                        onChange={(e) => updateDraft(d.uid, { title: e.target.value })}
                        placeholder="卡片标题..."
                        className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-900 outline-none focus:border-violet-500"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDrafts((prev) => prev.filter((item) => item.uid !== d.uid))
                        }
                        title="移除此候选卡片"
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* 属性行 */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <select
                        value={d.status}
                        onChange={(e) =>
                          updateDraft(d.uid, { status: e.target.value as CardStatus })
                        }
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700"
                      >
                        <option value="inbox">进需求池</option>
                        <option value="todo">进待办</option>
                        <option value="doing">进进行中</option>
                      </select>

                      <select
                        value={d.source}
                        onChange={(e) => updateDraft(d.uid, { source: e.target.value })}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700"
                      >
                        {sources.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>

                      <select
                        value={d.priority}
                        onChange={(e) =>
                          updateDraft(d.uid, { priority: e.target.value as CardPriority })
                        }
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700"
                      >
                        {PRIORITIES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>

                      <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600">
                        <span>估时</span>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={d.estimateInput}
                          onChange={(e) => updateDraft(d.uid, { estimateInput: e.target.value })}
                          placeholder="-"
                          className="w-10 text-center font-semibold text-slate-800 outline-none"
                        />
                        <span>h</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => updateDraft(d.uid, { isUrgentInsert: !d.isUrgentInsert })}
                        className={`inline-flex items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-semibold ${
                          d.isUrgentInsert
                            ? 'bg-orange-100 text-orange-700 ring-1 ring-orange-300'
                            : 'bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <Flame className="h-3 w-3" />
                        插单
                      </button>
                    </div>

                    {/* 下一步 & 详情 */}
                    <div className="mt-2.5 space-y-2">
                      <input
                        value={d.nextStep}
                        onChange={(e) => updateDraft(d.uid, { nextStep: e.target.value })}
                        placeholder="建议开工第一步（展示在看板卡片正面）..."
                        className="w-full rounded-lg border border-amber-200 bg-amber-50/60 px-2.5 py-1 text-[11px] text-slate-800 outline-none focus:border-amber-400"
                      />

                      <textarea
                        rows={2}
                        value={d.description}
                        onChange={(e) => updateDraft(d.uid, { description: e.target.value })}
                        placeholder="提炼后的需求详情与边界条件..."
                        className="w-full resize-none rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-700 outline-none focus:border-violet-500"
                      />
                    </div>

                    {/* 子任务微调 */}
                    <div className="mt-2.5 rounded-lg border border-slate-200/80 bg-white p-2.5">
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="flex items-center gap-1 text-[11px] font-bold text-slate-700">
                          <CheckSquare className="h-3 w-3 text-violet-600" />
                          初始子步骤 ({d.subtasks.filter((s) => s.trim()).length})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft(d.uid, { subtasks: [...d.subtasks, ''] })
                          }
                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-violet-600 hover:underline"
                        >
                          <Plus className="h-3 w-3" />
                          加一步
                        </button>
                      </div>

                      <div className="space-y-1">
                        {d.subtasks.map((sub, sIdx) => (
                          <div key={sIdx} className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] text-slate-400">
                              {sIdx + 1}.
                            </span>
                            <input
                              value={sub}
                              onChange={(e) => {
                                const next = [...d.subtasks]
                                next[sIdx] = e.target.value
                                updateDraft(d.uid, { subtasks: next })
                              }}
                              placeholder="输入执行步骤..."
                              className="min-w-0 flex-1 rounded border border-transparent px-1.5 py-0.5 text-[11px] text-slate-800 outline-none hover:border-slate-200 focus:border-violet-400"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft(d.uid, {
                                  subtasks: d.subtasks.filter((_, i) => i !== sIdx)
                                })
                              }
                              className="text-slate-300 hover:text-rose-600"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>

        {/* 底部确认栏 */}
        <div className="flex shrink-0 items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
          <div className="min-w-0 flex-1 pr-4 text-xs">
            {errorMsg ? (
              <span className="font-semibold text-rose-600">{errorMsg}</span>
            ) : (
              <span className="text-[11px] text-slate-400">
                提示：切到 Gemini 可直接理解复杂表格和 UI 标注图；切到 DeepSeek 时将自动配合本地离线 OCR 识别图片文字
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
            >
              取消
            </button>
            <button
              type="button"
              disabled={creating || selectedDrafts.length === 0}
              onClick={() => void handleBatchCreate()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800 disabled:opacity-40"
            >
              {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              确认批量创建 ({selectedDrafts.length} 张卡片)
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

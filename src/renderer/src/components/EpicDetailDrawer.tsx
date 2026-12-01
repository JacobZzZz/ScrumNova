import { useCallback, useEffect, useState } from 'react'
import {
  Archive,
  CheckCircle2,
  CheckSquare,
  Clock,
  Layers,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Unlink,
  X
} from 'lucide-react'
import type {
  Card,
  CardPriority,
  CardSource,
  CardStatus,
  CreateCardInput,
  Epic,
  SourceConfig,
  UpdateEpicInput
} from '@shared/types'
import {
  EPIC_PRESET_COLORS,
  PRIORITIES,
  PRIORITY_META,
  STATUS_META
} from '../constants'

interface EpicDetailDrawerProps {
  epic: Epic | null
  sources: SourceConfig[]
  defaultSource: CardSource
  onClose: () => void
  onUpdateEpic: (input: UpdateEpicInput) => Promise<void>
  onDeleteEpic: (epicId: string) => Promise<void>
  onQuickCreateSubCard: (input: CreateCardInput) => Promise<void>
  onOpenCardDetail: (cardId: string) => void
  onUnlinkCard: (cardId: string) => Promise<void>
  onOpenAiSplitForEpic: (epic: Epic, currentDescription: string) => void
}

export function EpicDetailDrawer({
  epic,
  sources,
  defaultSource,
  onClose,
  onUpdateEpic,
  onDeleteEpic,
  onQuickCreateSubCard,
  onOpenCardDetail,
  onUnlinkCard,
  onOpenAiSplitForEpic
}: EpicDetailDrawerProps) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [epicCards, setEpicCards] = useState<Card[]>([])
  const [confirmDelete, setConfirmDelete] = useState(false)

  // 快速连拆小需求输入项
  const [subCardTitle, setSubCardTitle] = useState('')
  const [subCardStatus, setSubCardStatus] = useState<'todo' | 'inbox'>('todo')
  const [subCardSource, setSubCardSource] = useState<CardSource>(defaultSource)
  const [subCardPriority, setSubCardPriority] = useState<CardPriority>('P1')
  const [subCardHours, setSubCardHours] = useState('')

  const reloadEpicCards = useCallback(async (epicId: string) => {
    const list = await window.scrumNova.listEpicCards(epicId)
    setEpicCards(list)
  }, [])

  useEffect(() => {
    if (!epic) {
      setEpicCards([])
      return
    }
    setTitle(epic.title)
    setDescription(epic.description)
    setConfirmDelete(false)
    setSubCardSource(defaultSource || sources[0]?.id || 'planner')
    void reloadEpicCards(epic.id)
  }, [epic?.id, defaultSource, sources, reloadEpicCards])

  // 当外部看板卡片更新后，保持抽屉内小需求列表同步
  useEffect(() => {
    if (!epic) return
    void reloadEpicCards(epic.id)
  }, [epic?.totalCards, epic?.doneCards, epic?.totalHours, epic?.id, reloadEpicCards])

  useEffect(() => {
    if (!epic) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [epic, onClose])

  if (!epic) return null

  const percent = epic.totalCards > 0 ? Math.round((epic.doneCards / epic.totalCards) * 100) : 0

  const handleTitleBlur = async () => {
    const trimmed = title.trim()
    if (!trimmed) {
      setTitle(epic.title)
      return
    }
    if (trimmed !== epic.title) {
      await onUpdateEpic({ id: epic.id, title: trimmed })
    }
  }

  const handleDescriptionBlur = async () => {
    if (description !== epic.description) {
      await onUpdateEpic({ id: epic.id, description })
    }
  }

  const handleQuickAddSubCard = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = subCardTitle.trim()
    if (!trimmed) return

    const parsedHours = subCardHours.trim() ? Number(subCardHours.trim()) : null
    await onQuickCreateSubCard({
      boardId: epic.boardId,
      epicId: epic.id,
      title: trimmed,
      status: subCardStatus as CardStatus,
      source: sources.some((s) => s.id === subCardSource)
        ? subCardSource
        : (sources[0]?.id ?? 'planner'),
      priority: subCardPriority,
      estimateHours:
        parsedHours !== null && Number.isFinite(parsedHours) && parsedHours >= 0
          ? parsedHours
          : null
    })

    setSubCardTitle('')
    setSubCardHours('')
    await reloadEpicCards(epic.id)
  }

  return (
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[1px]"
      />

      <aside className="fixed top-0 right-0 z-50 flex h-full w-[540px] max-w-full flex-col border-l border-slate-200 bg-white shadow-2xl select-text">
        {/* 顶部项目主题色条 */}
        <div className="h-1.5 w-full shrink-0" style={{ backgroundColor: epic.color }} />

        {/* 顶栏 */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-bold text-violet-700">
              <Layers className="h-3.5 w-3.5" />
              大需求 / 项目
            </span>

            {epic.status === 'active' ? (
              <button
                type="button"
                onClick={() => void onUpdateEpic({ id: epic.id, status: 'done' })}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                标为已完结
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onUpdateEpic({ id: epic.id, status: 'active' })}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                重新激活推进
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (confirmDelete) {
                  void onDeleteEpic(epic.id)
                } else {
                  setConfirmDelete(true)
                }
              }}
              onMouseLeave={() => setConfirmDelete(false)}
              title="仅删除大需求分类，旗下的小需求卡片将保留为独立散单"
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                confirmDelete
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-400 hover:bg-rose-50 hover:text-rose-600'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {confirmDelete ? '确认删除（保留小卡）?' : '删除'}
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

        {/* 主体内容 */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* 标题与主题色 */}
          <div>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => void handleTitleBlur()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
              placeholder="大需求名称..."
              className="w-full rounded-lg border border-transparent px-1.5 py-1 text-lg font-extrabold text-slate-900 outline-none hover:border-slate-200 focus:border-violet-500"
            />

            <div className="mt-2 flex items-center gap-2 px-1.5">
              <span className="text-[11px] font-medium text-slate-400">标识色：</span>
              {EPIC_PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => void onUpdateEpic({ id: epic.id, color: c })}
                  className={`h-4 w-4 rounded-full transition ${
                    epic.color === c
                      ? 'scale-110 ring-2 ring-slate-900 ring-offset-1'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          {/* 总体完成进度概览 */}
          <section className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800">
                整体推进进度：{epic.doneCards} / {epic.totalCards} 个小需求已完成（{percent}%）
              </span>
              {epic.totalHours > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                  <Clock className="h-3.5 w-3.5" />
                  {epic.doneHours}h / {epic.totalHours}h
                </span>
              )}
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full transition-all"
                style={{
                  width: `${percent}%`,
                  backgroundColor: percent === 100 && epic.totalCards > 0 ? '#10b981' : epic.color
                }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              注：看板已完成列与归档箱内的已完成小需求均自动计入总进度，清理归档不会回退进度。
            </p>
          </section>

          {/* 大需求总体目标与背景说明 + AI 一键拆小需求 */}
          <section className="rounded-xl border border-slate-200 p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">大需求整体目标 / 总文档备注</span>
              <button
                type="button"
                onClick={async () => {
                  if (description !== epic.description) {
                    await onUpdateEpic({ id: epic.id, description })
                  }
                  onOpenAiSplitForEpic(epic, description)
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-bold text-violet-700 hover:bg-violet-100"
              >
                <Sparkles className="h-3 w-3" />
                AI 拆分成小需求
              </button>
            </div>

            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={() => void handleDescriptionBlur()}
              placeholder="记录这个大项目的核心目标、上线时间节点或整体范围说明...（写完可直接点右上角「AI 拆分成小需求」批量生成面板卡片）"
              className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs leading-relaxed text-slate-800 outline-none focus:border-violet-500 focus:bg-white"
            />
          </section>

          {/* 手动连拆小需求到面板 */}
          <section className="rounded-xl border border-violet-200/80 bg-violet-50/30 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                快速细分小需求放入面板（回车连续添加）
              </span>
            </div>

            <form onSubmit={(e) => void handleQuickAddSubCard(e)} className="space-y-2">
              <div className="flex gap-1.5">
                <input
                  value={subCardTitle}
                  onChange={(e) => setSubCardTitle(e.target.value)}
                  placeholder="输入一个小需求标题（如：主界面入口与红点逻辑），按回车直接进面板..."
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-violet-500"
                />
                <button
                  type="submit"
                  disabled={!subCardTitle.trim()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-violet-700 disabled:opacity-45"
                >
                  <Plus className="h-3.5 w-3.5" />
                  添加小需求
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <select
                  value={subCardStatus}
                  onChange={(e) => setSubCardStatus(e.target.value as 'todo' | 'inbox')}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-700"
                >
                  <option value="todo">放入：待办列</option>
                  <option value="inbox">放入：需求池</option>
                </select>

                <select
                  value={subCardSource}
                  onChange={(e) => setSubCardSource(e.target.value)}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 font-medium text-slate-700"
                >
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>

                <select
                  value={subCardPriority}
                  onChange={(e) => setSubCardPriority(e.target.value as CardPriority)}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 font-bold text-slate-700"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>

                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={subCardHours}
                  onChange={(e) => setSubCardHours(e.target.value)}
                  placeholder="估时h"
                  className="w-16 rounded-md border border-slate-200 bg-white px-2 py-1 outline-none focus:border-violet-500"
                />
              </div>
            </form>
          </section>

          {/* 旗下全部小需求列表 */}
          <section className="rounded-xl border border-slate-200 p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                包含的小需求卡片 ({epicCards.length})
              </span>
              <span className="text-[11px] text-slate-400">点击任意小需求可打开详情</span>
            </div>

            {epicCards.length > 0 ? (
              <div className="space-y-1.5">
                {epicCards.map((c) => {
                  const isDone = c.status === 'done' || c.isArchived
                  const prioMeta = PRIORITY_META[c.priority] ?? PRIORITY_META.P2
                  return (
                    <div
                      key={c.id}
                      onClick={() => onOpenCardDetail(c.id)}
                      className="group flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-200/90 bg-slate-50/70 px-3 py-2 text-xs transition hover:border-violet-300 hover:bg-white"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${prioMeta.badgeClass}`}
                        >
                          {prioMeta.label}
                        </span>

                        {c.isArchived ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            <Archive className="h-2.5 w-2.5" />
                            已归档
                          </span>
                        ) : (
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              STATUS_META[c.status].badgeClass
                            }`}
                          >
                            {STATUS_META[c.status].label.split(' ')[0]}
                          </span>
                        )}

                        <span
                          className={`truncate font-semibold ${
                            isDone ? 'line-through text-slate-400' : 'text-slate-800'
                          }`}
                        >
                          {c.title}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 text-[11px] text-slate-400">
                        {c.subtaskTotal > 0 && (
                          <span className="inline-flex items-center gap-0.5">
                            <CheckSquare className="h-3 w-3" />
                            {c.subtaskDone}/{c.subtaskTotal}
                          </span>
                        )}
                        {c.estimateHours !== null && <span>{c.estimateHours}h</span>}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void onUnlinkCard(c.id).then(() => reloadEpicCards(epic.id))
                          }}
                          title="移出此大需求（转为独立散单）"
                          className="rounded p-1 text-slate-400 opacity-0 transition group-hover:opacity-100 hover:bg-slate-200 hover:text-rose-600"
                        >
                          <Unlink className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">
                这个大需求下还没有小需求，可在上方输入回车快速拆分，或点击「AI 拆分成小需求」
              </div>
            )}
          </section>
        </div>
      </aside>
    </>
  )
}

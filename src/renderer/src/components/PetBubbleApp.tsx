import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, CheckSquare, Flame, Layers } from 'lucide-react'
import type { PetStateSnapshot } from '@shared/types'
import { DOING_WIP_SOFT_LIMIT, getDueDateInfo, PRIORITY_META } from '../constants'

export function PetBubbleApp() {
  const [petState, setPetState] = useState<PetStateSnapshot | null>(null)
  const cardRef = useRef<HTMLDivElement | null>(null)

  const refreshState = useCallback(async () => {
    try {
      const next = await window.scrumNova.getPetState()
      setPetState(next)
    } catch {
      // 忽略瞬时读取失败
    }
  }, [])

  useEffect(() => {
    document.documentElement.style.background = 'transparent'
    document.body.style.background = 'transparent'
    document.body.style.overflow = 'hidden'

    void refreshState()
    const unsub = window.scrumNova.onDataChanged(() => {
      void refreshState()
    })
    return () => {
      unsub()
    }
  }, [refreshState])

  useLayoutEffect(() => {
    const el = cardRef.current
    if (!el) return

    const sendHeight = () => {
      const nextHeight = Math.ceil(el.getBoundingClientRect().height) + 16
      window.scrumNova.petBubbleResize(nextHeight)
    }

    sendHeight()
    const observer = new ResizeObserver(sendHeight)
    observer.observe(el)
    return () => observer.disconnect()
  }, [petState])

  const items = petState?.doingItems ?? []
  const isOverload = items.length > DOING_WIP_SOFT_LIMIT
  const scope = petState?.scope ?? 'current'
  const visibleItems = items.slice(0, 4)
  const overflowCount = Math.max(0, items.length - visibleItems.length)

  return (
    <div
      onMouseEnter={() => window.scrumNova.petHoverEnter('bubble')}
      onMouseLeave={() => window.scrumNova.petHoverLeave('bubble')}
      className="p-2 select-none"
    >
      <div
        ref={cardRef}
        className="overflow-hidden rounded-2xl border border-slate-200/95 bg-white/97 text-slate-900 shadow-xl backdrop-blur-md"
      >
        {/* 顶栏：范围 + 状态计数 */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/90 px-3 py-2">
          <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-slate-600">
            {scope === 'all' ? (
              <>
                <Layers className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                <span className="truncate">所有空间 · 进行中</span>
              </>
            ) : (
              <>
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: petState?.activeBoardColor ?? '#2563eb' }}
                />
                <span className="truncate">{petState?.activeBoardName || '当前空间'}</span>
              </>
            )}
          </div>

          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
              items.length === 0
                ? 'bg-slate-200/80 text-slate-600'
                : isOverload
                  ? 'bg-red-100 text-red-700'
                  : 'bg-blue-100 text-blue-700'
            }`}
          >
            {items.length === 0
              ? '空闲中'
              : isOverload
                ? `进行中 ${items.length} · 超上限 ${DOING_WIP_SOFT_LIMIT}`
                : `进行中 ${items.length}`}
          </span>
        </div>

        {/* 主体：空闲态 / 进行中任务列表 */}
        {items.length === 0 ? (
          <button
            type="button"
            onClick={() => void window.scrumNova.petOpenMain()}
            className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition hover:bg-slate-50"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-800">
                当前没有正在进行的任务
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {(petState?.todoCount ?? 0) > 0
                  ? `待办列还有 ${petState?.todoCount} 项，点此挑一件开干`
                  : '歇一会儿，或点此打开主窗口规划'}
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-blue-600" />
          </button>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleItems.map((item) => {
              const priorityMeta = PRIORITY_META[item.priority] ?? PRIORITY_META.P3
              const dueInfo = getDueDateInfo(item.dueDate, false)
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    void window.scrumNova.petOpenMain({
                      boardId: item.boardId,
                      cardId: item.id
                    })
                  }
                  className="block w-full px-3 py-2.5 text-left transition hover:bg-blue-50/55"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    {scope === 'all' && (
                      <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: item.boardColor }}
                        />
                        {item.boardName}
                      </span>
                    )}
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${priorityMeta.badgeClass}`}
                    >
                      {priorityMeta.label}
                    </span>
                    {item.isUrgentInsert && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-700">
                        <Flame className="h-2.5 w-2.5" />
                        插单
                      </span>
                    )}
                    {dueInfo && (
                      <span className={`rounded px-1.5 py-0.5 text-[10px] ${dueInfo.className}`}>
                        {dueInfo.text}
                      </span>
                    )}
                    {item.subtaskTotal > 0 && (
                      <span className="ml-auto inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-500">
                        <CheckSquare className="h-3 w-3" />
                        {item.subtaskDone}/{item.subtaskTotal}
                      </span>
                    )}
                  </div>

                  <div className="mt-1 line-clamp-2 text-xs font-bold leading-snug text-slate-900">
                    {item.title}
                  </div>

                  {item.nextStep.trim() && (
                    <div className="mt-1 line-clamp-2 rounded-md bg-slate-100/80 px-2 py-1 text-[11px] leading-snug text-slate-600">
                      <span className="font-semibold text-blue-700">下一步：</span>
                      {item.nextStep.trim()}
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        )}

        {/* 底部打开主窗口提示 */}
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => void window.scrumNova.petOpenMain()}
            className="flex w-full items-center justify-between border-t border-slate-100 bg-slate-50/70 px-3 py-1.5 text-[11px] font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-blue-600"
          >
            <span>
              {overflowCount > 0 ? `还有 ${overflowCount} 项进行中任务` : '点击卡片定位详情'}
            </span>
            <span className="inline-flex items-center gap-1 text-blue-600">
              打开主窗口
              <ArrowRight className="h-3 w-3" />
            </span>
          </button>
        )}
      </div>
    </div>
  )
}

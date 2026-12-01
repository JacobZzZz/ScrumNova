import { useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FolderKanban,
  Inbox,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings2,
  Trash2
} from 'lucide-react'
import type { Board, CreateBoardInput, CreateEpicInput, Epic } from '@shared/types'
import { BOARD_PRESET_COLORS, EPIC_PRESET_COLORS, type EpicFilter } from '../constants'

interface SidebarProps {
  collapsed: boolean
  onToggleCollapse: () => void
  boards: Board[]
  activeBoardId: string
  onSelectBoard: (boardId: string) => void
  onCreateBoard: (input: CreateBoardInput) => Promise<void>
  onDeleteBoard: (boardId: string) => Promise<void>
  epics: Epic[]
  epicFilter: EpicFilter
  onChangeEpicFilter: (filter: EpicFilter) => void
  onCreateEpic: (input: CreateEpicInput) => Promise<void>
  onOpenEpicDetail: (epicId: string) => void
  totalBoardCardCount: number
  unassignedCardCount: number
  backlogOpen: boolean
  onToggleBacklog: () => void
  inboxCount: number
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  boards,
  activeBoardId,
  onSelectBoard,
  onCreateBoard,
  onDeleteBoard,
  epics,
  epicFilter,
  onChangeEpicFilter,
  onCreateEpic,
  onOpenEpicDetail,
  totalBoardCardCount,
  unassignedCardCount,
  backlogOpen,
  onToggleBacklog,
  inboxCount
}: SidebarProps) {
  const [creatingBoard, setCreatingBoard] = useState(false)
  const [boardName, setBoardName] = useState('')
  const [boardColor, setBoardColor] = useState(BOARD_PRESET_COLORS[0])
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  const [creatingEpic, setCreatingEpic] = useState(false)
  const [epicTitle, setEpicTitle] = useState('')
  const [epicColor, setEpicColor] = useState(EPIC_PRESET_COLORS[0])
  const [showDoneEpics, setShowDoneEpics] = useState(false)

  const activeEpics = epics.filter((e) => e.status === 'active')
  const doneEpics = epics.filter((e) => e.status === 'done')

  const handleCreateBoardSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!boardName.trim()) return
    await onCreateBoard({ name: boardName.trim(), color: boardColor, weeklyLimitHours: 30 })
    setBoardName('')
    setCreatingBoard(false)
  }

  const handleCreateEpicSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!epicTitle.trim() || !activeBoardId) return
    await onCreateEpic({
      boardId: activeBoardId,
      title: epicTitle.trim(),
      color: epicColor
    })
    setEpicTitle('')
    setCreatingEpic(false)
  }

  if (collapsed) {
    return (
      <aside className="flex w-13 shrink-0 flex-col items-center border-r border-slate-200 bg-slate-50 py-3 text-slate-700">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="展开侧边栏"
          className="mb-4 rounded-lg p-2 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleBacklog}
          title={`需求池 (${inboxCount})`}
          className={`relative mb-4 rounded-lg p-2 transition ${
            backlogOpen
              ? 'bg-blue-100 text-blue-700 ring-1 ring-blue-200'
              : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
          }`}
        >
          <Inbox className="h-4 w-4" />
          {inboxCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white">
              {inboxCount}
            </span>
          )}
        </button>

        <div className="flex flex-1 flex-col items-center gap-2 overflow-y-auto">
          {boards.map((board) => {
            const active = board.id === activeBoardId
            return (
              <button
                key={board.id}
                type="button"
                onClick={() => onSelectBoard(board.id)}
                title={`空间：${board.name}`}
                className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold transition ${
                  active
                    ? 'ring-2 ring-blue-600 ring-offset-2 ring-offset-slate-50'
                    : 'opacity-75 hover:opacity-100'
                }`}
                style={{ backgroundColor: board.color, color: '#fff' }}
              >
                {board.name.slice(0, 1)}
              </button>
            )
          })}

          {activeEpics.length > 0 && <div className="my-1 h-px w-6 bg-slate-200" />}

          {activeEpics.map((ep) => {
            const selected = epicFilter === ep.id
            return (
              <button
                key={ep.id}
                type="button"
                onClick={() => onChangeEpicFilter(selected ? 'all' : ep.id)}
                title={`大需求：${ep.title} (${ep.doneCards}/${ep.totalCards})`}
                className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold transition ${
                  selected
                    ? 'ring-2 ring-slate-900 ring-offset-2 ring-offset-slate-50'
                    : 'opacity-70 hover:opacity-100'
                }`}
                style={{ backgroundColor: ep.color, color: '#fff' }}
              >
                {ep.title.slice(0, 1)}
              </button>
            )
          })}
        </div>
      </aside>
    )
  }

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-slate-200 bg-slate-50 p-3 text-slate-800">
      {/* 品牌与收起 */}
      <div className="mb-3 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-xs font-black text-white shadow-xs">
            SN
          </div>
          <span className="text-sm font-bold tracking-tight text-slate-900">ScrumNova</span>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          title="收起侧边栏"
          className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* 需求池抽屉开关 */}
      <button
        type="button"
        onClick={onToggleBacklog}
        className={`mb-3.5 flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition ${
          backlogOpen
            ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
            : 'bg-white text-slate-700 ring-1 ring-slate-200/90 hover:bg-slate-100'
        }`}
      >
        <span className="flex items-center gap-2">
          <Inbox className={`h-4 w-4 ${backlogOpen ? 'text-blue-600' : 'text-slate-500'}`} />
          需求池 (Backlog)
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
            backlogOpen ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-700'
          }`}
        >
          {inboxCount}
        </span>
      </button>

      {/* ==================== 1. 空间 / 看板 ==================== */}
      <div className="mb-1.5 flex items-center justify-between px-1.5 text-[11px] font-semibold tracking-wider text-slate-500">
        <span className="flex items-center gap-1.5">
          <FolderKanban className="h-3.5 w-3.5" />
          空间 / 看板
        </span>
        <button
          type="button"
          onClick={() => setCreatingBoard((v) => !v)}
          title="新建空间"
          className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="max-h-40 shrink-0 space-y-1 overflow-y-auto">
        {boards.map((board) => {
          const active = board.id === activeBoardId
          const isConfirming = confirmDeleteId === board.id
          return (
            <div
              key={board.id}
              onClick={() => {
                setConfirmDeleteId(null)
                onSelectBoard(board.id)
              }}
              className={`group flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                    active ? 'ring-2 ring-white/80' : ''
                  }`}
                  style={{ backgroundColor: board.color }}
                />
                <span className="truncate">{board.name}</span>
              </div>

              {boards.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    if (isConfirming) {
                      setConfirmDeleteId(null)
                      void onDeleteBoard(board.id)
                    } else {
                      setConfirmDeleteId(board.id)
                    }
                  }}
                  onMouseLeave={() => setConfirmDeleteId(null)}
                  title={isConfirming ? '再点一次确认删除空间' : '删除空间'}
                  className={`rounded px-1.5 py-0.5 text-[10px] transition ${
                    isConfirming
                      ? 'bg-rose-600 font-bold text-white opacity-100'
                      : active
                        ? 'text-white/75 opacity-0 group-hover:opacity-100 hover:bg-slate-700 hover:text-white'
                        : 'text-slate-400 opacity-0 group-hover:opacity-100 hover:bg-slate-300/70 hover:text-rose-600'
                  }`}
                >
                  {isConfirming ? '确认删?' : <Trash2 className="h-3 w-3" />}
                </button>
              )}
            </div>
          )
        })}
      </div>

      {creatingBoard && (
        <form
          onSubmit={(e) => void handleCreateBoardSubmit(e)}
          className="mt-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs"
        >
          <input
            autoFocus
            value={boardName}
            onChange={(e) => setBoardName(e.target.value)}
            placeholder="输入新空间名称..."
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 outline-none focus:border-blue-500"
          />
          <div className="mt-2 flex items-center gap-1.5">
            {BOARD_PRESET_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setBoardColor(c)}
                className={`h-4 w-4 rounded-full transition ${
                  boardColor === c
                    ? 'scale-110 ring-2 ring-slate-800 ring-offset-1'
                    : 'opacity-75 hover:opacity-100'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <div className="mt-2 flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setCreatingBoard(false)}
              className="rounded-md px-2 py-0.5 text-[11px] text-slate-500 hover:bg-slate-100"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-md bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-slate-800"
            >
              创建
            </button>
          </div>
        </form>
      )}

      <div className="my-3 border-t border-slate-200/90" />

      {/* ==================== 2. 当前空间的大需求 / 项目 ==================== */}
      <div className="mb-1.5 flex items-center justify-between px-1.5 text-[11px] font-semibold tracking-wider text-slate-500">
        <span className="flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-violet-600" />
          大需求 / 项目
        </span>
        <button
          type="button"
          onClick={() => setCreatingEpic((v) => !v)}
          title="新建大需求项目"
          className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[11px] font-bold text-violet-600 hover:bg-violet-100/70"
        >
          <Plus className="h-3 w-3" />
          新建
        </button>
      </div>

      {/* 新建大需求表单 */}
      {creatingEpic && (
        <form
          onSubmit={(e) => void handleCreateEpicSubmit(e)}
          className="mb-2 rounded-xl border border-violet-200 bg-white p-2.5 shadow-xs"
        >
          <input
            autoFocus
            value={epicTitle}
            onChange={(e) => setEpicTitle(e.target.value)}
            placeholder="大需求名称（如：春节大活动）..."
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-violet-500"
          />
          <div className="mt-2 flex items-center gap-1.5">
            {EPIC_PRESET_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setEpicColor(c)}
                className={`h-4 w-4 rounded-full transition ${
                  epicColor === c
                    ? 'scale-110 ring-2 ring-slate-800 ring-offset-1'
                    : 'opacity-75 hover:opacity-100'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <div className="mt-2 flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setCreatingEpic(false)}
              className="rounded-md px-2 py-0.5 text-[11px] text-slate-500 hover:bg-slate-100"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-md bg-violet-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-violet-700"
            >
              创建大需求
            </button>
          </div>
        </form>
      )}

      {/* 快捷视图切换：全部小需求 / 未归类散单 */}
      <div className="mb-2 grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => onChangeEpicFilter('all')}
          className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
            epicFilter === 'all'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'bg-white text-slate-600 ring-1 ring-slate-200/80 hover:bg-slate-100'
          }`}
        >
          <span>全部面板</span>
          <span className={epicFilter === 'all' ? 'text-blue-100' : 'text-slate-400'}>
            {totalBoardCardCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onChangeEpicFilter(epicFilter === 'none' ? 'all' : 'none')}
          className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
            epicFilter === 'none'
              ? 'bg-slate-800 text-white shadow-2xs'
              : 'bg-white text-slate-600 ring-1 ring-slate-200/80 hover:bg-slate-100'
          }`}
        >
          <span>独立散单</span>
          <span className={epicFilter === 'none' ? 'text-slate-300' : 'text-slate-400'}>
            {unassignedCardCount}
          </span>
        </button>
      </div>

      {/* 大需求滚动列表 */}
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {activeEpics.map((ep) => {
          const selected = epicFilter === ep.id
          const pct = ep.totalCards > 0 ? Math.round((ep.doneCards / ep.totalCards) * 100) : 0

          return (
            <div
              key={ep.id}
              onClick={() => onChangeEpicFilter(selected ? 'all' : ep.id)}
              className={`group cursor-pointer rounded-xl border p-2 transition ${
                selected
                  ? 'border-violet-400 bg-white shadow-xs ring-2 ring-violet-500/15'
                  : 'border-slate-200/80 bg-white/80 hover:border-slate-300 hover:bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: ep.color }}
                  />
                  <span
                    className={`truncate text-xs ${
                      selected ? 'font-extrabold text-slate-900' : 'font-semibold text-slate-800'
                    }`}
                  >
                    {ep.title}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <span className="font-mono text-[10px] font-semibold text-slate-500">
                    {ep.doneCards}/{ep.totalCards}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onOpenEpicDetail(ep.id)
                    }}
                    title="管理大需求说明与快拆小需求"
                    className="rounded p-0.5 text-slate-400 opacity-0 transition group-hover:opacity-100 hover:bg-slate-100 hover:text-slate-800"
                  >
                    <Settings2 className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: pct === 100 && ep.totalCards > 0 ? '#10b981' : ep.color
                  }}
                />
              </div>
            </div>
          )
        })}

        {activeEpics.length === 0 && !creatingEpic && (
          <button
            type="button"
            onClick={() => setCreatingEpic(true)}
            className="w-full rounded-xl border border-dashed border-slate-300 px-3 py-4 text-center text-[11px] leading-relaxed text-slate-400 transition hover:border-violet-300 hover:bg-white/60 hover:text-violet-600"
          >
            暂无进行中的大需求
            <br />
            点击新建一个大项目再拆小需求
          </button>
        )}

        {doneEpics.length > 0 && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowDoneEpics((v) => !v)}
              className="flex w-full items-center justify-between rounded-md px-1.5 py-1 text-[11px] font-semibold text-slate-400 hover:bg-slate-200/50 hover:text-slate-600"
            >
              <span className="flex items-center gap-1">
                {showDoneEpics ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
                已完结项目 ({doneEpics.length})
              </span>
            </button>

            {showDoneEpics && (
              <div className="mt-1 space-y-1">
                {doneEpics.map((ep) => {
                  const selected = epicFilter === ep.id
                  return (
                    <div
                      key={ep.id}
                      onClick={() => onChangeEpicFilter(selected ? 'all' : ep.id)}
                      className={`group flex cursor-pointer items-center justify-between rounded-lg border px-2 py-1.5 text-xs transition ${
                        selected
                          ? 'border-emerald-300 bg-emerald-50/50 font-bold text-slate-800'
                          : 'border-transparent text-slate-500 hover:bg-white/80'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600" />
                        <span className="truncate line-through">{ep.title}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onOpenEpicDetail(ep.id)
                        }}
                        className="rounded p-0.5 text-slate-400 opacity-0 group-hover:opacity-100 hover:text-slate-700"
                      >
                        <Settings2 className="h-3 w-3" />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}

import { BrowserWindow, Menu, screen, type MenuItemConstructorOptions, type Rectangle } from 'electron'
import { join } from 'path'
import { getSettings, listBoards, listCards, updateSettings } from './db'
import type {
  NavigateCommandPayload,
  PetCharacterId,
  PetDoingItem,
  PetStateSnapshot
} from '@shared/types'

const BUBBLE_WIDTH = 320
const BUBBLE_MIN_HEIGHT = 86
const BUBBLE_MAX_HEIGHT = 380
const BUBBLE_GAP = 6
const EDGE_SNAP_MARGIN = 24
const EDGE_PADDING = 6
const DEFAULT_CORNER_MARGIN = 24
const HIDE_DELAY_MS = 220

const PET_SIZE_PRESETS = [
  { size: 64, label: '小 (64px)' },
  { size: 96, label: '中 (96px · 默认)' },
  { size: 120, label: '大 (120px)' },
  { size: 144, label: '特大 (144px)' }
]

const PET_CHARACTER_MENU: Array<{ id: PetCharacterId; label: string }> = [
  { id: 'bot', label: 'BitBot（赛博机器人）' },
  { id: 'shiba', label: '打工人阿柴（治愈柴犬）' },
  { id: 'capy', label: '卡皮巴拉（头顶小橘子）' },
  { id: 'ginger', label: '圆脸小橘（治愈橘猫）' },
  { id: 'panda', label: '团子熊猫（黑白萌熊）' },
  { id: 'penguin', label: '耳机企鹅（酷萌企鹅）' },
  { id: 'duck', label: '元气小鸭（开心加油鸭）' }
]

interface PetManagerCallbacks {
  onShowMainWindow: () => void
  onNavigateMainWindow: (payload: NavigateCommandPayload) => void
  onNotifyDataChanged: () => void
}

let petWindow: BrowserWindow | null = null
let petBubbleWindow: BrowserWindow | null = null
let callbacks: PetManagerCallbacks | null = null

let hoveredPet = false
let hoveredBubble = false
let hideTimer: ReturnType<typeof setTimeout> | null = null

let isDragging = false
let dragStartBounds: Rectangle | null = null
let bubbleHeight = 132

function getPetVisualSize(mode: 'pet' | 'orb', petSize: number): number {
  return mode === 'orb' ? Math.max(44, Math.round(petSize * 0.72)) : petSize
}

function getPetWindowSize(mode: 'pet' | 'orb', petSize: number): number {
  return Math.round(getPetVisualSize(mode, petSize) * 1.28)
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min
  return Math.min(max, Math.max(min, value))
}

function clearHideTimer(): void {
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
}

function loadRendererHash(win: BrowserWindow, hash: 'pet' | 'pet-bubble'): void {
  if (process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#${hash}`)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'), { hash })
  }
}

function createFloatingWindow(width: number, height: number, hash: 'pet' | 'pet-bubble'): BrowserWindow {
  const win = new BrowserWindow({
    width,
    height,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    focusable: false,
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

  loadRendererHash(win, hash)
  return win
}

function ensurePetWindow(): BrowserWindow {
  if (petWindow && !petWindow.isDestroyed()) {
    return petWindow
  }

  const settings = getSettings()
  const size = getPetWindowSize(settings.petDisplayMode, settings.petSize)
  const win = createFloatingWindow(size, size, 'pet')
  const pos = resolveSafePetPosition(size, settings.petPosX, settings.petPosY)
  win.setBounds({ x: pos.x, y: pos.y, width: size, height: size }, false)

  win.on('closed', () => {
    if (petWindow === win) {
      petWindow = null
    }
  })

  petWindow = win
  return win
}

function ensureBubbleWindow(): BrowserWindow {
  if (petBubbleWindow && !petBubbleWindow.isDestroyed()) {
    return petBubbleWindow
  }

  const win = createFloatingWindow(BUBBLE_WIDTH, bubbleHeight, 'pet-bubble')
  win.on('closed', () => {
    if (petBubbleWindow === win) {
      petBubbleWindow = null
    }
  })

  petBubbleWindow = win
  return win
}

function resolveSafePetPosition(
  size: number,
  savedX: number | null,
  savedY: number | null
): { x: number; y: number } {
  if (savedX !== null && savedY !== null) {
    const center = { x: Math.round(savedX + size / 2), y: Math.round(savedY + size / 2) }
    const displays = screen.getAllDisplays()
    const matched = displays.find((d) => {
      const b = d.workArea
      return (
        center.x >= b.x &&
        center.x <= b.x + b.width &&
        center.y >= b.y &&
        center.y <= b.y + b.height
      )
    })

    if (matched) {
      const wa = matched.workArea
      return {
        x: clamp(savedX, wa.x, wa.x + wa.width - size),
        y: clamp(savedY, wa.y, wa.y + wa.height - size)
      }
    }
  }

  const wa = screen.getPrimaryDisplay().workArea
  return {
    x: wa.x + wa.width - size - DEFAULT_CORNER_MARGIN,
    y: wa.y + wa.height - size - DEFAULT_CORNER_MARGIN
  }
}

function getAllDisplaysUnionBounds(): Rectangle {
  const displays = screen.getAllDisplays()
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const d of displays) {
    const wa = d.workArea
    minX = Math.min(minX, wa.x)
    minY = Math.min(minY, wa.y)
    maxX = Math.max(maxX, wa.x + wa.width)
    maxY = Math.max(maxY, wa.y + wa.height)
  }

  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY)
  }
}

function positionBubbleRelativeToPet(): void {
  if (!petWindow || petWindow.isDestroyed() || !petBubbleWindow || petBubbleWindow.isDestroyed()) {
    return
  }

  const petBounds = petWindow.getBounds()
  const display = screen.getDisplayNearestPoint({
    x: petBounds.x + Math.round(petBounds.width / 2),
    y: petBounds.y + Math.round(petBounds.height / 2)
  })
  const wa = display.workArea
  const h = clamp(bubbleHeight, BUBBLE_MIN_HEIGHT, BUBBLE_MAX_HEIGHT)

  const petCenterX = petBounds.x + petBounds.width / 2
  const placeLeft = petCenterX >= wa.x + wa.width / 2

  const rawX = placeLeft
    ? petBounds.x - BUBBLE_WIDTH - BUBBLE_GAP
    : petBounds.x + petBounds.width + BUBBLE_GAP
  const rawY = petBounds.y + Math.round((petBounds.height - h) / 2)

  const x = clamp(rawX, wa.x + EDGE_PADDING, wa.x + wa.width - BUBBLE_WIDTH - EDGE_PADDING)
  const y = clamp(rawY, wa.y + EDGE_PADDING, wa.y + wa.height - h - EDGE_PADDING)

  petBubbleWindow.setBounds({ x, y, width: BUBBLE_WIDTH, height: h }, false)
}

function notifyWindowDataChanged(win: BrowserWindow | null): void {
  if (win && !win.isDestroyed()) {
    win.webContents.send('app:data-changed')
  }
}

export function buildPetStateSnapshot(): PetStateSnapshot {
  const settings = getSettings()
  const boards = listBoards()
  const activeBoard = boards.find((b) => b.id === settings.activeBoardId) ?? boards[0]
  const scope = settings.petTaskScope

  const doingItems: PetDoingItem[] = []
  let todoCount = 0

  const targetBoards = scope === 'all' ? boards : activeBoard ? [activeBoard] : []
  for (const board of targetBoards) {
    const cards = listCards(board.id, false)
    for (const card of cards) {
      if (card.status === 'doing') {
        doingItems.push({
          id: card.id,
          boardId: board.id,
          boardName: board.name,
          boardColor: board.color,
          title: card.title,
          priority: card.priority,
          isUrgentInsert: card.isUrgentInsert,
          estimateHours: card.estimateHours,
          dueDate: card.dueDate,
          nextStep: card.nextStep,
          subtaskTotal: card.subtaskTotal,
          subtaskDone: card.subtaskDone
        })
      } else if (card.status === 'todo') {
        todoCount += 1
      }
    }
  }

  return {
    enabled: settings.petEnabled,
    displayMode: settings.petDisplayMode,
    character: settings.petCharacter,
    scope,
    size: settings.petSize,
    activeBoardName: activeBoard?.name ?? '',
    activeBoardColor: activeBoard?.color ?? '#2563eb',
    doingItems,
    todoCount
  }
}

export function initPetManager(cb: PetManagerCallbacks): void {
  callbacks = cb
  syncPetWindows()
}

export function syncPetWindows(): void {
  const settings = getSettings()

  if (!settings.petEnabled) {
    clearHideTimer()
    hoveredPet = false
    hoveredBubble = false
    if (petBubbleWindow && !petBubbleWindow.isDestroyed()) {
      petBubbleWindow.hide()
    }
    if (petWindow && !petWindow.isDestroyed()) {
      petWindow.hide()
    }
    return
  }

  const win = ensurePetWindow()
  const desiredSize = getPetWindowSize(settings.petDisplayMode, settings.petSize)
  const currentBounds = win.getBounds()

  if (currentBounds.width !== desiredSize || currentBounds.height !== desiredSize) {
    const centerX = currentBounds.x + currentBounds.width / 2
    const centerY = currentBounds.y + currentBounds.height / 2
    const display = screen.getDisplayNearestPoint({
      x: Math.round(centerX),
      y: Math.round(centerY)
    })
    const wa = display.workArea
    const nextX = clamp(Math.round(centerX - desiredSize / 2), wa.x, wa.x + wa.width - desiredSize)
    const nextY = clamp(Math.round(centerY - desiredSize / 2), wa.y, wa.y + wa.height - desiredSize)
    win.setBounds({ x: nextX, y: nextY, width: desiredSize, height: desiredSize }, false)
    updateSettings({ petPosX: nextX, petPosY: nextY })
  }

  if (!win.isVisible()) {
    win.showInactive()
  }

  notifyWindowDataChanged(win)
  if (petBubbleWindow && !petBubbleWindow.isDestroyed()) {
    notifyWindowDataChanged(petBubbleWindow)
    if (petBubbleWindow.isVisible()) {
      positionBubbleRelativeToPet()
    }
  }
}

export function handlePetHoverEnter(source: 'pet' | 'bubble'): void {
  if (isDragging) return
  const settings = getSettings()
  if (!settings.petEnabled) return

  clearHideTimer()
  if (source === 'pet') hoveredPet = true
  if (source === 'bubble') hoveredBubble = true

  if (source === 'pet') {
    const bubble = ensureBubbleWindow()
    notifyWindowDataChanged(bubble)
    positionBubbleRelativeToPet()
    if (!bubble.isVisible()) {
      bubble.showInactive()
    }
  }
}

export function handlePetHoverLeave(source: 'pet' | 'bubble'): void {
  if (source === 'pet') hoveredPet = false
  if (source === 'bubble') hoveredBubble = false

  clearHideTimer()
  hideTimer = setTimeout(() => {
    if (!hoveredPet && !hoveredBubble && petBubbleWindow && !petBubbleWindow.isDestroyed()) {
      petBubbleWindow.hide()
    }
  }, HIDE_DELAY_MS)
}

export function handlePetDragStart(): void {
  if (!petWindow || petWindow.isDestroyed()) return
  isDragging = true
  clearHideTimer()
  hoveredBubble = false
  if (petBubbleWindow && !petBubbleWindow.isDestroyed() && petBubbleWindow.isVisible()) {
    petBubbleWindow.hide()
  }
  dragStartBounds = petWindow.getBounds()
}

export function handlePetDragMove(dx: number, dy: number): void {
  if (!isDragging || !dragStartBounds || !petWindow || petWindow.isDestroyed()) return
  const union = getAllDisplaysUnionBounds()
  const nextX = clamp(
    Math.round(dragStartBounds.x + dx),
    union.x,
    union.x + union.width - dragStartBounds.width
  )
  const nextY = clamp(
    Math.round(dragStartBounds.y + dy),
    union.y,
    union.y + union.height - dragStartBounds.height
  )
  petWindow.setBounds(
    { x: nextX, y: nextY, width: dragStartBounds.width, height: dragStartBounds.height },
    false
  )
}

export function handlePetDragEnd(): void {
  if (!isDragging) return
  isDragging = false
  dragStartBounds = null

  if (!petWindow || petWindow.isDestroyed()) return
  const bounds = petWindow.getBounds()
  const display = screen.getDisplayNearestPoint({
    x: bounds.x + Math.round(bounds.width / 2),
    y: bounds.y + Math.round(bounds.height / 2)
  })
  const wa = display.workArea

  let finalX = clamp(bounds.x, wa.x, wa.x + wa.width - bounds.width)
  const finalY = clamp(bounds.y, wa.y, wa.y + wa.height - bounds.height)

  if (finalX - wa.x <= EDGE_SNAP_MARGIN) {
    finalX = wa.x + EDGE_PADDING
  } else if (wa.x + wa.width - (finalX + bounds.width) <= EDGE_SNAP_MARGIN) {
    finalX = wa.x + wa.width - bounds.width - EDGE_PADDING
  }

  petWindow.setBounds({ x: finalX, y: finalY, width: bounds.width, height: bounds.height }, false)
  updateSettings({ petPosX: finalX, petPosY: finalY })
}

export function handlePetBubbleResize(height: number): void {
  if (!Number.isFinite(height)) return
  const nextHeight = clamp(Math.ceil(height), BUBBLE_MIN_HEIGHT, BUBBLE_MAX_HEIGHT)
  if (nextHeight === bubbleHeight) return
  bubbleHeight = nextHeight
  if (petBubbleWindow && !petBubbleWindow.isDestroyed() && petBubbleWindow.isVisible()) {
    positionBubbleRelativeToPet()
  }
}

export function handlePetOpenMain(card?: { boardId: string; cardId: string }): void {
  clearHideTimer()
  hoveredPet = false
  hoveredBubble = false
  if (petBubbleWindow && !petBubbleWindow.isDestroyed()) {
    petBubbleWindow.hide()
  }
  if (card?.boardId && card?.cardId) {
    callbacks?.onNavigateMainWindow({
      type: 'open-card',
      boardId: card.boardId,
      cardId: card.cardId
    })
  } else {
    callbacks?.onShowMainWindow()
  }
}

export function resetPetPosition(): void {
  const settings = getSettings()
  const size = getPetWindowSize(settings.petDisplayMode, settings.petSize)
  const pos = resolveSafePetPosition(size, null, null)
  updateSettings({ petPosX: null, petPosY: null })
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.setBounds({ x: pos.x, y: pos.y, width: size, height: size }, false)
    if (petBubbleWindow && !petBubbleWindow.isDestroyed() && petBubbleWindow.isVisible()) {
      positionBubbleRelativeToPet()
    }
  }
}

export function showPetContextMenu(): void {
  if (!petWindow || petWindow.isDestroyed()) return
  const settings = getSettings()

  const template: MenuItemConstructorOptions[] = [
    {
      label: '打开 ScrumNova 主窗口',
      click: () => handlePetOpenMain()
    },
    { type: 'separator' },
    {
      label: settings.petDisplayMode === 'pet' ? '切换为极简球模式' : '切换为桌宠模式',
      click: () => {
        updateSettings({
          petDisplayMode: settings.petDisplayMode === 'pet' ? 'orb' : 'pet'
        })
        syncPetWindows()
        callbacks?.onNotifyDataChanged()
      }
    },
    {
      label: '切换桌宠形象',
      submenu: PET_CHARACTER_MENU.map((item) => ({
        label: item.label,
        type: 'radio',
        checked: settings.petCharacter === item.id,
        click: () => {
          updateSettings({ petCharacter: item.id, petDisplayMode: 'pet' })
          syncPetWindows()
          callbacks?.onNotifyDataChanged()
        }
      }))
    },
    {
      label: '调整大小',
      submenu: PET_SIZE_PRESETS.map((preset) => ({
        label: preset.label,
        type: 'radio',
        checked: settings.petSize === preset.size,
        click: () => {
          updateSettings({ petSize: preset.size })
          syncPetWindows()
          callbacks?.onNotifyDataChanged()
        }
      }))
    },
    {
      label: '展示任务范围',
      submenu: [
        {
          label: '仅当前选中空间',
          type: 'radio',
          checked: settings.petTaskScope === 'current',
          click: () => {
            updateSettings({ petTaskScope: 'current' })
            syncPetWindows()
            callbacks?.onNotifyDataChanged()
          }
        },
        {
          label: '所有空间进行中任务',
          type: 'radio',
          checked: settings.petTaskScope === 'all',
          click: () => {
            updateSettings({ petTaskScope: 'all' })
            syncPetWindows()
            callbacks?.onNotifyDataChanged()
          }
        }
      ]
    },
    {
      label: '重置位置到右下角',
      click: () => resetPetPosition()
    },
    {
      label: '桌面宠物设置…',
      click: () => {
        clearHideTimer()
        if (petBubbleWindow && !petBubbleWindow.isDestroyed()) {
          petBubbleWindow.hide()
        }
        callbacks?.onNavigateMainWindow({
          type: 'open-settings',
          settingsTab: 'pet'
        })
      }
    },
    { type: 'separator' },
    {
      label: '隐藏桌面宠物',
      click: () => {
        updateSettings({ petEnabled: false })
        syncPetWindows()
        callbacks?.onNotifyDataChanged()
      }
    }
  ]

  Menu.buildFromTemplate(template).popup({ window: petWindow })
}

export function destroyPetWindows(): void {
  clearHideTimer()
  if (petBubbleWindow && !petBubbleWindow.isDestroyed()) {
    petBubbleWindow.destroy()
  }
  petBubbleWindow = null
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.destroy()
  }
  petWindow = null
}

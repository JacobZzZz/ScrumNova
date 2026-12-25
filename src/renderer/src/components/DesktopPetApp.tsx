import { useCallback, useEffect, useRef, useState } from 'react'
import type { PetStateSnapshot } from '@shared/types'
import { PetAvatar, resolvePetVisualState } from './PetAvatar'

export function DesktopPetApp() {
  const [petState, setPetState] = useState<PetStateSnapshot | null>(null)
  const [dragging, setDragging] = useState(false)

  const dragRef = useRef<{
    active: boolean
    moved: boolean
    pointerId: number
    startX: number
    startY: number
  }>({
    active: false,
    moved: false,
    pointerId: -1,
    startX: 0,
    startY: 0
  })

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

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      active: true,
      moved: false,
      pointerId: e.pointerId,
      startX: e.screenX,
      startY: e.screenY
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag.active || e.pointerId !== drag.pointerId) return
    const dx = e.screenX - drag.startX
    const dy = e.screenY - drag.startY

    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 5) return
      drag.moved = true
      setDragging(true)
      window.scrumNova.petDragStart()
    }
    window.scrumNova.petDragMove(dx, dy)
  }

  const finishPointer = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const drag = dragRef.current
    if (!drag.active || e.pointerId !== drag.pointerId) return
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }

    const wasMoved = drag.moved
    drag.active = false
    drag.moved = false
    setDragging(false)

    if (wasMoved) {
      window.scrumNova.petDragEnd()
    } else if (!cancelled) {
      void window.scrumNova.petOpenMain()
    }
  }

  const mode = petState?.displayMode ?? 'pet'
  const character = petState?.character ?? 'bot'
  const petSize = petState?.size ?? 96
  const visualSize = mode === 'orb' ? Math.max(44, Math.round(petSize * 0.72)) : petSize
  const items = petState?.doingItems ?? []
  const visualState = resolvePetVisualState(items)

  return (
    <div
      onMouseEnter={() => {
        if (!dragRef.current.moved) {
          window.scrumNova.petHoverEnter('pet')
        }
      }}
      onMouseLeave={() => {
        window.scrumNova.petHoverLeave('pet')
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        window.scrumNova.petShowContextMenu()
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPointer(e, false)}
      onPointerCancel={(e) => finishPointer(e, true)}
      className={`flex h-full w-full items-center justify-center select-none ${
        dragging ? 'cursor-grabbing' : 'cursor-pointer'
      }`}
    >
      <PetAvatar
        mode={mode}
        character={character}
        state={visualState}
        doingCount={items.length}
        className=""
        style={{ width: visualSize, height: visualSize }}
      />
    </div>
  )
}

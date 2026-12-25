import type { PetCharacterId, PetDisplayMode, PetDoingItem } from '@shared/types'
import { DOING_WIP_SOFT_LIMIT, getLocalDateString } from '../constants'

export type PetVisualState = 'idle' | 'doing' | 'urgent' | 'overload'

export const PET_CHARACTERS: Array<{
  id: PetCharacterId
  name: string
  tag: string
}> = [
  { id: 'bot', name: 'BitBot', tag: '赛博机器人' },
  { id: 'shiba', name: '打工人阿柴', tag: '治愈柴犬' },
  { id: 'capy', name: '卡皮巴拉', tag: '头顶小橘子' },
  { id: 'ginger', name: '圆脸小橘', tag: '治愈橘猫' },
  { id: 'panda', name: '团子熊猫', tag: '黑白萌熊' },
  { id: 'penguin', name: '耳机企鹅', tag: '酷萌企鹅' },
  { id: 'duck', name: '元气小鸭', tag: '开心加油鸭' }
]

export function resolvePetVisualState(items: PetDoingItem[]): PetVisualState {
  if (items.length === 0) return 'idle'
  const today = getLocalDateString(0)
  const hasUrgentOrOverdue = items.some(
    (item) => item.isUrgentInsert || (item.dueDate !== null && item.dueDate < today)
  )
  if (hasUrgentOrOverdue) return 'urgent'
  if (items.length > DOING_WIP_SOFT_LIMIT) return 'overload'
  return 'doing'
}

function getAnimClass(state: PetVisualState): string {
  if (state === 'idle') return 'pet-anim-sleep'
  if (state === 'urgent') return 'pet-anim-urgent'
  if (state === 'overload') return 'pet-anim-overload'
  return 'pet-anim-float'
}

function ExtraBadge({ state, zX = 45, zY = 16 }: { state: PetVisualState; zX?: number; zY?: number }) {
  if (state === 'idle') {
    return (
      <text x={zX} y={zY} fontSize="12" fontWeight="700" fill="#64748b" className="pet-anim-zzz">
        zZ
      </text>
    )
  }
  if (state === 'urgent') {
    return (
      <g>
        <circle cx="49" cy="16" r="8" fill="#f97316" />
        <text x="49" y="20" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff">
          !
        </text>
      </g>
    )
  }
  if (state === 'overload') {
    return (
      <path
        d="M49 14 C49 14 53 20 53 22.5 A4 4 0 0 1 45 22.5 C45 20 49 14 49 14 Z"
        fill="#38bdf8"
      />
    )
  }
  return null
}

function OrbGraphic({ state, count }: { state: PetVisualState; count: number }) {
  const dot =
    state === 'urgent'
      ? '#f97316'
      : state === 'overload'
        ? '#ef4444'
        : state === 'idle'
          ? '#94a3b8'
          : '#2563eb'
  const badge =
    state === 'urgent' ? '!' : state === 'idle' ? '' : String(count > 0 ? count : 1)

  return (
    <g>
      {state !== 'idle' && (
        <circle
          cx="32"
          cy="32"
          r="20"
          fill="none"
          stroke={dot}
          strokeWidth="2"
          className="pet-anim-ring"
        />
      )}
      <circle cx="32" cy="32" r="19" fill={dot} fillOpacity="0.16" stroke={dot} strokeWidth="2.2" />
      <circle cx="32" cy="32" r="9" fill={dot} />
      <circle cx="29" cy="29" r="3" fill="#fff" opacity="0.58" />
      {badge && (
        <g>
          <circle cx="46" cy="18" r="9" fill={dot} />
          <text x="46" y="22" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">
            {badge}
          </text>
        </g>
      )}
    </g>
  )
}

function BotGraphic({ state }: { state: PetVisualState }) {
  const ledColor =
    state === 'urgent'
      ? '#f97316'
      : state === 'overload'
        ? '#ef4444'
        : state === 'idle'
          ? '#94a3b8'
          : '#22d3ee'

  return (
    <g>
      <g className={getAnimClass(state)}>
        <ellipse cx="32" cy="54" rx="15" ry="3" fill="#0f172a" opacity="0.14" />
        <line x1="32" y1="12" x2="32" y2="21" stroke="#64748b" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="32" cy="11" r="4" fill={ledColor} />
        <rect x="9" y="31" width="5" height="12" rx="2.5" fill="#94a3b8" />
        <rect x="50" y="31" width="5" height="12" rx="2.5" fill="#94a3b8" />
        <rect x="13" y="20" width="38" height="31" rx="11" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="2" />
        <rect x="18" y="26" width="28" height="20" rx="6" fill="#0f172a" />
        {state === 'idle' && (
          <>
            <rect x="22" y="35" width="7" height="2.4" rx="1.2" fill="#64748b" />
            <rect x="35" y="35" width="7" height="2.4" rx="1.2" fill="#64748b" />
          </>
        )}
        {state === 'urgent' && (
          <>
            <circle cx="25.5" cy="35" r="3.5" fill="#fb923c" />
            <circle cx="38.5" cy="35" r="3.5" fill="#fb923c" />
            <rect x="29" y="41" width="6" height="2.5" rx="1" fill="#fb923c" />
          </>
        )}
        {state === 'overload' && (
          <>
            <path d="M22 32 L28 35.5 L22 39" fill="none" stroke="#f87171" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M42 32 L36 35.5 L42 39" fill="none" stroke="#f87171" strokeWidth="2.4" strokeLinecap="round" />
            <rect x="28" y="41" width="8" height="2" rx="1" fill="#f87171" />
          </>
        )}
        {state === 'doing' && (
          <>
            <rect x="22" y="31.5" width="7" height="7" rx="3.5" fill="#22d3ee" />
            <rect x="35" y="31.5" width="7" height="7" rx="3.5" fill="#22d3ee" />
            <path d="M28 41.5 Q32 44 36 41.5" fill="none" stroke="#22d3ee" strokeWidth="2" strokeLinecap="round" />
          </>
        )}
      </g>
      <ExtraBadge state={state} zX={45} zY={18} />
    </g>
  )
}

function ShibaGraphic({ state }: { state: PetVisualState }) {
  return (
    <g>
      <g className={getAnimClass(state)}>
        <ellipse cx="32" cy="54" rx="15" ry="3" fill="#0f172a" opacity="0.14" />
        <polygon points="15,27 19,12 29,21" fill="#d97706" />
        <polygon points="18,24 20,16 26,22" fill="#fef3c7" />
        <polygon points="49,27 45,12 35,21" fill="#d97706" />
        <polygon points="46,24 44,16 38,22" fill="#fef3c7" />
        <ellipse cx="32" cy="35" rx="18" ry="16" fill="#f59e0b" />
        <ellipse cx="25" cy="39" rx="9" ry="8" fill="#fef3c7" />
        <ellipse cx="39" cy="39" rx="9" ry="8" fill="#fef3c7" />
        <ellipse cx="32" cy="40" rx="10" ry="7.5" fill="#fef3c7" />
        <ellipse cx="25" cy="27" rx="2.5" ry="1.8" fill="#fef3c7" opacity="0.9" />
        <ellipse cx="39" cy="27" rx="2.5" ry="1.8" fill="#fef3c7" opacity="0.9" />
        {state === 'doing' && <path d="M16 25 Q32 21 48 25 L48 28 Q32 24 16 28 Z" fill="#ef4444" />}
        {state === 'idle' && (
          <>
            <path d="M22 33 Q25 30 28 33" fill="none" stroke="#451a03" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M36 33 Q39 30 42 33" fill="none" stroke="#451a03" strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
        {state === 'urgent' && (
          <>
            <circle cx="25" cy="33" r="3.2" fill="#451a03" />
            <circle cx="39" cy="33" r="3.2" fill="#451a03" />
            <circle cx="26" cy="32" r="1.1" fill="#fff" />
            <circle cx="40" cy="32" r="1.1" fill="#fff" />
          </>
        )}
        {state === 'overload' && (
          <>
            <path d="M22 30 L28 33 L22 36" fill="none" stroke="#451a03" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M42 30 L36 33 L42 36" fill="none" stroke="#451a03" strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
        {state === 'doing' && (
          <>
            <circle cx="25" cy="33" r="2.6" fill="#451a03" />
            <circle cx="39" cy="33" r="2.6" fill="#451a03" />
            <circle cx="26" cy="32" r="0.9" fill="#fff" />
            <circle cx="40" cy="32" r="0.9" fill="#fff" />
          </>
        )}
        <ellipse cx="32" cy="37" rx="3" ry="2.2" fill="#451a03" />
        <path d="M28 41 Q32 45 36 41" fill="none" stroke="#451a03" strokeWidth="1.8" strokeLinecap="round" />
        {state === 'overload' && <ellipse cx="32" cy="44" rx="2.8" ry="3" fill="#fb7185" />}
      </g>
      <ExtraBadge state={state} />
    </g>
  )
}

function CapyGraphic({ state }: { state: PetVisualState }) {
  return (
    <g>
      <g className={getAnimClass(state)}>
        <ellipse cx="32" cy="54" rx="15" ry="3" fill="#0f172a" opacity="0.14" />
        <circle cx="17" cy="24" r="5" fill="#8b5e3c" />
        <circle cx="17" cy="24" r="2.6" fill="#5c3a21" />
        <circle cx="47" cy="24" r="5" fill="#8b5e3c" />
        <circle cx="47" cy="24" r="2.6" fill="#5c3a21" />
        <g className={state === 'urgent' ? 'pet-anim-orange-hop' : undefined}>
          <circle cx="32" cy="16.5" r="5.5" fill="#f97316" />
          <ellipse cx="30" cy="14.5" rx="1.6" ry="1" fill="#fed7aa" opacity="0.8" />
          <path d="M32 11 C32 8 36 7 37.5 9.5 C35 11.5 33 11.5 32 11 Z" fill="#22c55e" />
        </g>
        <rect x="13" y="21" width="38" height="30" rx="15" fill="#b08258" />
        <ellipse cx="32" cy="41.5" rx="11.5" ry="8" fill="#8b5e3c" />
        <ellipse cx="19" cy="39" rx="3" ry="1.8" fill="#f9a8d4" opacity="0.55" />
        <ellipse cx="45" cy="39" rx="3" ry="1.8" fill="#f9a8d4" opacity="0.55" />
        {state === 'idle' && (
          <>
            <path d="M21 34 Q24 36.5 27 34" fill="none" stroke="#451a03" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M37 34 Q40 36.5 43 34" fill="none" stroke="#451a03" strokeWidth="2.1" strokeLinecap="round" />
          </>
        )}
        {state === 'urgent' && (
          <>
            <circle cx="24" cy="33" r="3.2" fill="#451a03" />
            <circle cx="40" cy="33" r="3.2" fill="#451a03" />
            <circle cx="25" cy="32" r="1.1" fill="#fff" />
            <circle cx="41" cy="32" r="1.1" fill="#fff" />
          </>
        )}
        {state === 'overload' && (
          <>
            <path d="M21 31 L27 36 M27 31 L21 36" fill="none" stroke="#451a03" strokeWidth="2" strokeLinecap="round" />
            <path d="M37 31 L43 36 M43 31 L37 36" fill="none" stroke="#451a03" strokeWidth="2" strokeLinecap="round" />
          </>
        )}
        {state === 'doing' && (
          <>
            <line x1="21" y1="33" x2="27" y2="33" stroke="#451a03" strokeWidth="2.3" strokeLinecap="round" />
            <line x1="37" y1="33" x2="43" y2="33" stroke="#451a03" strokeWidth="2.3" strokeLinecap="round" />
          </>
        )}
        <ellipse cx="29.5" cy="39" rx="1.4" ry="1" fill="#451a03" />
        <ellipse cx="34.5" cy="39" rx="1.4" ry="1" fill="#451a03" />
        <path d="M29 43 Q32 45 35 43" fill="none" stroke="#451a03" strokeWidth="1.7" strokeLinecap="round" />
      </g>
      <ExtraBadge state={state} zX={46} zY={15} />
    </g>
  )
}

function GingerGraphic({ state }: { state: PetVisualState }) {
  return (
    <g>
      <g className={getAnimClass(state)}>
        <ellipse cx="32" cy="54" rx="15" ry="3" fill="#0f172a" opacity="0.14" />
        <polygon points="15,28 18,12 29,21" fill="#f97316" />
        <polygon points="18.5,25 20,16 26,21.5" fill="#fed7aa" />
        <polygon points="49,28 46,12 35,21" fill="#f97316" />
        <polygon points="45.5,25 44,16 38,21.5" fill="#fed7aa" />
        <ellipse cx="32" cy="35" rx="18.5" ry="16" fill="#fb923c" />
        <ellipse cx="32" cy="42.5" rx="10.5" ry="7.2" fill="#fff7ed" />
        <ellipse cx="18.5" cy="39" rx="3" ry="1.8" fill="#fda4af" opacity="0.75" />
        <ellipse cx="45.5" cy="39" rx="3" ry="1.8" fill="#fda4af" opacity="0.75" />
        <rect x="30.5" y="20.5" width="3" height="6" rx="1.5" fill="#c2410c" opacity="0.8" />
        <rect x="24.5" y="22" width="2.6" height="5" rx="1.3" fill="#c2410c" opacity="0.7" transform="rotate(-12 25.8 24.5)" />
        <rect x="36.9" y="22" width="2.6" height="5" rx="1.3" fill="#c2410c" opacity="0.7" transform="rotate(12 38.2 24.5)" />
        <line x1="12" y1="38" x2="18.5" y2="39" stroke="#9a3412" strokeWidth="1.3" strokeLinecap="round" />
        <line x1="12.5" y1="42" x2="18.5" y2="41.5" stroke="#9a3412" strokeWidth="1.3" strokeLinecap="round" />
        <line x1="52" y1="38" x2="45.5" y2="39" stroke="#9a3412" strokeWidth="1.3" strokeLinecap="round" />
        <line x1="51.5" y1="42" x2="45.5" y2="41.5" stroke="#9a3412" strokeWidth="1.3" strokeLinecap="round" />
        {state === 'idle' && (
          <>
            <path d="M21 35 Q24.5 32 28 35" fill="none" stroke="#451a03" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M36 35 Q39.5 32 43 35" fill="none" stroke="#451a03" strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
        {state === 'urgent' && (
          <>
            <circle cx="24.5" cy="34.5" r="3.4" fill="#451a03" />
            <circle cx="39.5" cy="34.5" r="3.4" fill="#451a03" />
            <circle cx="25.5" cy="33.5" r="1.2" fill="#fff" />
            <circle cx="40.5" cy="33.5" r="1.2" fill="#fff" />
          </>
        )}
        {state === 'overload' && (
          <>
            <path d="M21 32 L27 35 L21 38" fill="none" stroke="#451a03" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M43 32 L37 35 L43 38" fill="none" stroke="#451a03" strokeWidth="2.1" strokeLinecap="round" />
          </>
        )}
        {state === 'doing' && (
          <>
            <circle cx="24.5" cy="34.5" r="2.8" fill="#451a03" />
            <circle cx="39.5" cy="34.5" r="2.8" fill="#451a03" />
            <circle cx="25.4" cy="33.5" r="1.1" fill="#fff" />
            <circle cx="40.4" cy="33.5" r="1.1" fill="#fff" />
            <circle cx="23.6" cy="35.6" r="0.55" fill="#fff" opacity="0.75" />
            <circle cx="38.6" cy="35.6" r="0.55" fill="#fff" opacity="0.75" />
          </>
        )}
        <polygon points="30.2,39.5 33.8,39.5 32,41.8" fill="#fb7185" />
        <path d="M28.5 43 Q32 45.8 35.5 43" fill="none" stroke="#451a03" strokeWidth="1.6" strokeLinecap="round" />
      </g>
      {state === 'doing' && (
        <path d="M51 11 L52.2 14.2 L55.5 15.4 L52.2 16.6 L51 19.8 L49.8 16.6 L46.5 15.4 L49.8 14.2 Z" fill="#f59e0b" />
      )}
      <ExtraBadge state={state} />
    </g>
  )
}

function PandaGraphic({ state }: { state: PetVisualState }) {
  return (
    <g>
      <g className={getAnimClass(state)}>
        <ellipse cx="32" cy="54" rx="15" ry="3" fill="#0f172a" opacity="0.14" />
        <circle cx="17" cy="21" r="6.5" fill="#1e293b" />
        <circle cx="47" cy="21" r="6.5" fill="#1e293b" />
        <ellipse cx="32" cy="35" rx="18.5" ry="16" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2" />
        <ellipse cx="23.8" cy="34.5" rx="6.2" ry="5.2" fill="#1e293b" transform="rotate(-14 23.8 34.5)" />
        <ellipse cx="40.2" cy="34.5" rx="6.2" ry="5.2" fill="#1e293b" transform="rotate(14 40.2 34.5)" />
        <ellipse cx="18" cy="40.5" rx="3" ry="1.8" fill="#fda4af" opacity="0.7" />
        <ellipse cx="46" cy="40.5" rx="3" ry="1.8" fill="#fda4af" opacity="0.7" />
        {state === 'doing' && (
          <>
            <path d="M21 20 C17 15 21 11 26 15 C24 19 22 20 21 20 Z" fill="#22c55e" />
            <path d="M23 18 L19 14" stroke="#15803d" strokeWidth="1" strokeLinecap="round" />
          </>
        )}
        {state === 'idle' && (
          <>
            <path d="M21 34 Q24 36.5 27 34" fill="none" stroke="#f8fafc" strokeWidth="2" strokeLinecap="round" />
            <path d="M37 34 Q40 36.5 43 34" fill="none" stroke="#f8fafc" strokeWidth="2" strokeLinecap="round" />
          </>
        )}
        {state === 'urgent' && (
          <>
            <circle cx="24" cy="34" r="3" fill="#fff" />
            <circle cx="24" cy="34" r="1.4" fill="#0f172a" />
            <circle cx="40" cy="34" r="3" fill="#fff" />
            <circle cx="40" cy="34" r="1.4" fill="#0f172a" />
          </>
        )}
        {state === 'overload' && (
          <>
            <path d="M21 31.5 L26.5 34 L21 36.5" fill="none" stroke="#f8fafc" strokeWidth="2" strokeLinecap="round" />
            <path d="M43 31.5 L37.5 34 L43 36.5" fill="none" stroke="#f8fafc" strokeWidth="2" strokeLinecap="round" />
          </>
        )}
        {state === 'doing' && (
          <>
            <circle cx="24" cy="34" r="2.2" fill="#fff" />
            <circle cx="24.8" cy="33.2" r="0.8" fill="#38bdf8" />
            <circle cx="40" cy="34" r="2.2" fill="#fff" />
            <circle cx="40.8" cy="33.2" r="0.8" fill="#38bdf8" />
          </>
        )}
        <ellipse cx="32" cy="39.5" rx="3" ry="2.1" fill="#1e293b" />
        <path d="M28.5 43 Q32 46 35.5 43" fill="none" stroke="#1e293b" strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <ExtraBadge state={state} />
    </g>
  )
}

function PenguinGraphic({ state }: { state: PetVisualState }) {
  return (
    <g>
      <g className={getAnimClass(state)}>
        <ellipse cx="32" cy="54" rx="14" ry="3" fill="#0f172a" opacity="0.14" />
        <ellipse cx="32" cy="35.5" rx="18" ry="16" fill="#1e293b" />
        <ellipse cx="26" cy="35.5" rx="8.2" ry="8.8" fill="#f8fafc" />
        <ellipse cx="38" cy="35.5" rx="8.2" ry="8.8" fill="#f8fafc" />
        <ellipse cx="32" cy="40" rx="12" ry="9.8" fill="#f8fafc" />
        <ellipse cx="20.5" cy="39.5" rx="2.8" ry="1.7" fill="#fda4af" opacity="0.65" />
        <ellipse cx="43.5" cy="39.5" rx="2.8" ry="1.7" fill="#fda4af" opacity="0.65" />
        {state === 'doing' && (
          <>
            <path d="M14 33 C14 14 50 14 50 33" fill="none" stroke="#38bdf8" strokeWidth="3.2" strokeLinecap="round" />
            <rect x="10" y="29" width="6.5" height="11" rx="3" fill="#0284c7" />
            <rect x="47.5" y="29" width="6.5" height="11" rx="3" fill="#0284c7" />
          </>
        )}
        {state === 'idle' && (
          <>
            <path d="M22.5 34 Q25.5 36.5 28.5 34" fill="none" stroke="#0f172a" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M35.5 34 Q38.5 36.5 41.5 34" fill="none" stroke="#0f172a" strokeWidth="2.1" strokeLinecap="round" />
          </>
        )}
        {state === 'urgent' && (
          <>
            <circle cx="25.5" cy="34" r="3" fill="#0f172a" />
            <circle cx="38.5" cy="34" r="3" fill="#0f172a" />
            <circle cx="26.5" cy="33" r="1" fill="#fff" />
            <circle cx="39.5" cy="33" r="1" fill="#fff" />
          </>
        )}
        {state === 'overload' && (
          <>
            <path d="M22.5 31.5 L28 34 L22.5 36.5" fill="none" stroke="#0f172a" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M41.5 31.5 L36 34 L41.5 36.5" fill="none" stroke="#0f172a" strokeWidth="2.1" strokeLinecap="round" />
          </>
        )}
        {state === 'doing' && (
          <>
            <circle cx="25.5" cy="34" r="2.5" fill="#0f172a" />
            <circle cx="38.5" cy="34" r="2.5" fill="#0f172a" />
            <circle cx="26.4" cy="33" r="0.9" fill="#fff" />
            <circle cx="39.4" cy="33" r="0.9" fill="#fff" />
          </>
        )}
        <ellipse cx="32" cy="39" rx="4.6" ry="3" fill="#fb923c" />
        <path d="M28 39 Q32 40.8 36 39" fill="none" stroke="#c2410c" strokeWidth="1.2" strokeLinecap="round" />
      </g>
      <ExtraBadge state={state} />
    </g>
  )
}

function DuckGraphic({ state }: { state: PetVisualState }) {
  return (
    <g>
      <g className={getAnimClass(state)}>
        <ellipse cx="32" cy="54" rx="14" ry="3" fill="#0f172a" opacity="0.14" />
        <path d="M31 19 C28 13 24 12 24 15.5 C27 16 29 17.5 31 19 Z" fill="#facc15" stroke="#eab308" strokeWidth="0.8" />
        <path d="M33 19 C35 12 40 12 39 16 C36.5 16.5 34.5 18 33 19 Z" fill="#facc15" stroke="#eab308" strokeWidth="0.8" />
        <ellipse cx="32" cy="35.5" rx="18" ry="16" fill="#fde047" />
        <ellipse cx="24" cy="25" rx="5.5" ry="2.5" fill="#fef9c3" opacity="0.7" transform="rotate(-18 24 25)" />
        <ellipse cx="19" cy="38.5" rx="3.2" ry="2" fill="#fb7185" opacity="0.55" />
        <ellipse cx="45" cy="38.5" rx="3.2" ry="2" fill="#fb7185" opacity="0.55" />
        {state === 'idle' && (
          <>
            <path d="M22 33 Q25 30 28 33" fill="none" stroke="#451a03" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M36 33 Q39 30 42 33" fill="none" stroke="#451a03" strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
        {state === 'urgent' && (
          <>
            <circle cx="25" cy="33" r="3.2" fill="#451a03" />
            <circle cx="39" cy="33" r="3.2" fill="#451a03" />
            <circle cx="26" cy="32" r="1.1" fill="#fff" />
            <circle cx="40" cy="32" r="1.1" fill="#fff" />
          </>
        )}
        {state === 'overload' && (
          <>
            <path d="M22 30.5 L27.5 33 L22 35.5" fill="none" stroke="#451a03" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M42 30.5 L36.5 33 L42 35.5" fill="none" stroke="#451a03" strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
        {state === 'doing' && (
          <>
            <circle cx="25" cy="33" r="2.7" fill="#451a03" />
            <circle cx="39" cy="33" r="2.7" fill="#451a03" />
            <circle cx="25.9" cy="32.1" r="1.05" fill="#fff" />
            <circle cx="39.9" cy="32.1" r="1.05" fill="#fff" />
          </>
        )}
        <ellipse cx="32" cy="40.5" rx="7.2" ry="3.8" fill="#f97316" />
        <path d="M26 40.5 Q32 42.5 38 40.5" fill="none" stroke="#c2410c" strokeWidth="1.3" strokeLinecap="round" />
      </g>
      {state === 'doing' && (
        <path d="M50 13 L51.1 15.8 L54 16.9 L51.1 18 L50 20.8 L48.9 18 L46 16.9 L48.9 15.8 Z" fill="#f59e0b" />
      )}
      <ExtraBadge state={state} />
    </g>
  )
}

interface PetAvatarProps {
  mode: PetDisplayMode
  character: PetCharacterId
  state: PetVisualState
  doingCount?: number
  className?: string
  style?: React.CSSProperties
}

export function PetAvatar({
  mode,
  character,
  state,
  doingCount = 0,
  className = 'h-16 w-16',
  style
}: PetAvatarProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={`${className} overflow-visible select-none`}
      style={style}
      aria-hidden="true"
    >
      {mode === 'orb' && <OrbGraphic state={state} count={doingCount} />}
      {mode === 'pet' && character === 'bot' && <BotGraphic state={state} />}
      {mode === 'pet' && character === 'shiba' && <ShibaGraphic state={state} />}
      {mode === 'pet' && character === 'capy' && <CapyGraphic state={state} />}
      {mode === 'pet' && character === 'ginger' && <GingerGraphic state={state} />}
      {mode === 'pet' && character === 'panda' && <PandaGraphic state={state} />}
      {mode === 'pet' && character === 'penguin' && <PenguinGraphic state={state} />}
      {mode === 'pet' && character === 'duck' && <DuckGraphic state={state} />}
    </svg>
  )
}

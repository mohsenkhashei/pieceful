export type Drop = {
  kind: 'drop'
  piece: number
  separate: boolean
  x: number
  y: number
  turn: number
  tray: boolean
}
export type Action = Drop | { kind: 'edges' } | { kind: 'peek' }
export type LogEntry = {
  seq: number
  at: number
  action: Action
  placed: number
}

export function describe({ action, placed }: LogEntry) {
  if (action.kind === 'peek') return 'Previewed the picture'
  if (action.kind === 'edges') return 'Collected edge pieces'
  const rotation = action.turn ? ' · ' + action.turn * 90 + '°' : ''
  return (
    'Piece ' +
    (action.piece + 1) +
    rotation +
    (action.tray ? ' → tray' : ' · ' + placed + ' placed')
  )
}

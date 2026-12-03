import type { Peer, SessionRecord, Status, View } from '../types'

// 共通の保存場所で、セッションの記録に付けるキーの頭
export const KEY_PREFIX = 'session:'

// これより長く更新がない記録は、閉じたセッションとみなす
export const STALE_MS = 2 * 60 * 1000

// 背景に並べるキャラクターの最大数
export const MAX_SHOWN = 6

const ORDER: Record<Status, number> = { waiting: 0, working: 1, idle: 2 }

// アプリの状態の言葉を、この mod の言葉に直す
export function toStatus(status: 'busy' | 'waiting' | 'idle'): Status {
  if (status === 'busy') {
    return 'working'
  }

  return status
}

// フォルダのパスから、最後の名前だけを取り出す
export function folderName(cwd: string): string {
  const parts = cwd.split(/[\\/]/).filter(part => part !== '')

  return parts.at(-1) ?? cwd
}

// 返事待ちになってからの分数。返事待ちでないときや、時刻が分からないときは undefined
export function waitedMinutes(status: Status, since: number | undefined, now: number): number | undefined {
  if (status !== 'waiting' || since === undefined) {
    return undefined
  }

  return Math.max(0, Math.floor((now - since) / 60000))
}

// 記録から、1匹分の付け足し情報（コンテキストと待ち時間）を取り出す
function extras(record: SessionRecord, now: number): Pick<Peer, 'context' | 'waited'> {
  const waited = waitedMinutes(record.status, record.since, now)

  return {
    ...(record.context === undefined ? {} : { context: record.context }),
    ...(waited === undefined ? {} : { waited }),
  }
}

// 保存場所の記録から、背景に並べる一覧を作る
export function buildView(
  records: Readonly<Record<string, SessionRecord>>,
  selfId: string,
  now: number,
): View {
  const alive = Object.entries(records)
    .filter(([id, record]) => id !== selfId && now - record.seenAt <= STALE_MS)
    .sort(([a], [b]) => a.localeCompare(b))

  // 同じフォルダ名のセッションには「chat 2」のように番号を振る
  const seen = new Map<string, number>()
  const peers: Peer[] = alive.map(([id, record]) => {
    const count = (seen.get(record.name) ?? 0) + 1
    seen.set(record.name, count)

    return {
      id,
      name: count === 1 ? record.name : `${record.name} ${count}`,
      status: record.status,
      ...extras(record, now),
    }
  })

  peers.sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.name.localeCompare(b.name))

  const view: View = { shown: peers.slice(0, MAX_SHOWN), extra: Math.max(0, peers.length - MAX_SHOWN) }
  const mine = records[selfId]

  // このセッション自身は、ほかとは別に必ず出す
  if (mine !== undefined) {
    view.self = {
      id: selfId,
      name: mine.name,
      status: mine.status,
      ...extras(mine, now),
    }
  }

  return view
}

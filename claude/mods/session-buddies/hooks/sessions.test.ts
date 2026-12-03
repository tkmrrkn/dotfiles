import { expect, test } from 'claude-code/testing'

import type { SessionRecord } from '../types'
import { buildScene, formatWaited } from './scene'
import { buildView, folderName, STALE_MS, toStatus } from './sessions'

const NOW = 1_000_000_000

function rec(name: string, status: SessionRecord['status'], age = 0): SessionRecord {
  return { name, status, seenAt: NOW - age }
}

test('自分のセッションは、ほかの並びではなく self に入る', async () => {
  const view = buildView({ me: rec('chat', 'working'), a: rec('api', 'idle') }, 'me', NOW)

  expect(view.shown.map(peer => peer.id)).toEqual(['a'])
  expect(view.self?.status).toBe('working')
})

test('このセッションは右端に名前つきで描かれ、名前なしの1匹は出ない', async () => {
  const svg = buildScene({ shown: [], extra: 0, self: { id: 'me', name: 'chat', status: 'waiting' } })

  expect(svg.includes('class="name here"')).toBe(true)
  expect(svg.includes('このセッション')).toBe(true)
  expect(svg.includes('！')).toBe(true)
  expect(svg.includes('class="z drift"')).toBe(false)
})

test('2分を超えて更新のないセッションは並ばない', async () => {
  const view = buildView({ a: rec('api', 'idle', STALE_MS + 1), b: rec('web', 'idle', STALE_MS) }, 'me', NOW)

  expect(view.shown.map(peer => peer.id)).toEqual(['b'])
})

test('返事待ち、作業中、待機の順に並ぶ', async () => {
  const view = buildView({ a: rec('a', 'idle'), b: rec('b', 'working'), c: rec('c', 'waiting') }, 'me', NOW)

  expect(view.shown.map(peer => peer.status)).toEqual(['waiting', 'working', 'idle'])
})

test('7件以上なら6件だけ並び、返事待ちが残る', async () => {
  const records: Record<string, SessionRecord> = {}

  for (let i = 0; i < 7; i += 1) {
    records[`idle${i}`] = rec(`idle${i}`, 'idle')
  }
  records.w = rec('zz-last', 'waiting')
  const view = buildView(records, 'me', NOW)

  expect(view.shown.length).toBe(6)
  expect(view.extra).toBe(2)
  expect(view.shown[0]?.status).toBe('waiting')
})

test('同じフォルダ名には番号が付く', async () => {
  const view = buildView({ a: rec('chat', 'idle'), b: rec('chat', 'idle') }, 'me', NOW)

  expect(view.shown.map(peer => peer.name).sort()).toEqual(['chat', 'chat 2'])
})

test('状態とフォルダ名の変換', async () => {
  expect(toStatus('busy')).toBe('working')
  expect(toStatus('waiting')).toBe('waiting')
  expect(folderName('C:\\Users\\me\\chat')).toBe('chat')
  expect(folderName('/home/me/api/')).toBe('api')
})

test('名前の記号はエスケープされる', async () => {
  const svg = buildScene({ shown: [{ id: 'a', name: 'a<b>&c', status: 'idle' }], extra: 0 })

  expect(svg.includes('a&lt;b&gt;&amp;c')).toBe(true)
  expect(svg.includes('a<b>')).toBe(false)
})

test('返事待ちには「！」が付き、ほかにいなければ名前なしで1匹眠る', async () => {
  const waiting = buildScene({ shown: [{ id: 'a', name: 'chat', status: 'waiting' }], extra: 0 })
  const empty = buildScene({ shown: [], extra: 0 })

  expect(waiting.includes('！')).toBe(true)
  expect(empty.includes('class="name"')).toBe(false)
  expect(empty.includes('class="z drift"')).toBe(true)
  expect(buildScene({ shown: [], extra: 3 }).includes('+3')).toBe(true)
})

test('コンテキストの使用量がバーと数字で出て、80%以上はオレンジになる', async () => {
  const calm = buildScene({ shown: [{ id: 'a', name: 'api', status: 'idle', context: 42 }], extra: 0 })
  const hot = buildScene({ shown: [{ id: 'a', name: 'api', status: 'idle', context: 88 }], extra: 0 })
  const unknown = buildScene({ shown: [{ id: 'a', name: 'api', status: 'idle' }], extra: 0 })

  expect(calm.includes('42%')).toBe(true)
  expect(calm.includes('class="fill hot"')).toBe(false)
  expect(hot.includes('class="fill hot"')).toBe(true)
  expect(unknown.includes('class="track"')).toBe(false)
})

test('記録のコンテキストが一覧に引き継がれる', async () => {
  const view = buildView({ me: { ...rec('chat', 'idle'), context: 10 }, a: { ...rec('api', 'idle'), context: 55 } }, 'me', NOW)

  expect(view.shown[0]?.context).toBe(55)
  expect(view.self?.context).toBe(10)
})

test('返事待ちの時間は分で数え、返事待ちでなければ出ない', async () => {
  const view = buildView(
    {
      a: { ...rec('api', 'waiting'), since: NOW - 7 * 60000 - 30000 },
      b: { ...rec('web', 'working'), since: NOW - 7 * 60000 },
      c: rec('old', 'waiting'),
    },
    'me',
    NOW,
  )
  const byName = new Map(view.shown.map(peer => [peer.name, peer]))

  expect(byName.get('api')?.waited).toBe(7)
  expect(byName.get('web')?.waited).toBeUndefined()
  expect(byName.get('old')?.waited).toBeUndefined()
})

test('待たせている時間の言葉と、「！」の下への表示', async () => {
  expect(formatWaited(0)).toBe('今')
  expect(formatWaited(5)).toBe('5分')
  expect(formatWaited(59)).toBe('59分')
  expect(formatWaited(125)).toBe('2時間')

  const svg = buildScene({ shown: [{ id: 'a', name: 'api', status: 'waiting', waited: 12 }], extra: 0 })

  expect(svg.includes('<text class="wait" x="-16" y="42">12分</text>')).toBe(true)
})

import { expect, test } from 'claude-code/testing'

import type { Activity, SessionRecord, View } from '../types'
import { BAND_SCALE, bandLayouts, buildBand, buildScene, formatWaited } from './scene'
import { activityOf, buildView, DONE_HOLD_MS, doneLeft, folderName, GONE_AFTER, holdLeft, POSE_HOLD_MS, SLEEP_AFTER, SLEEPY_AFTER, STALE_MS, toStatus } from './sessions'

const NOW = 1_000_000_000

function rec(name: string, status: SessionRecord['status'], age = 0): SessionRecord {
  return { name, status, seenAt: NOW - age }
}

// 帯に並ぶものを、幅に余裕のある帯でつなげた SVG の文字列
function bandSvg(view: View): string {
  return buildBand(view, 2000).parts.map(part => part.svg).join('')
}

const three: View = {
  shown: [
    { id: 'a', name: 'api', status: 'waiting' },
    { id: 'b', name: 'blog', status: 'idle' },
  ],
  extra: 0,
  self: { id: 'me', name: 'chat', status: 'working' },
}

test('自分のセッションは、ほかの並びではなく self に入る', async () => {
  const view = buildView({ me: rec('chat', 'working'), a: rec('api', 'idle') }, 'me', NOW)

  expect(view.shown.map(peer => peer.id)).toEqual(['a'])
  expect(view.self?.status).toBe('working')
})

test('このセッションは帯の左端に名前つきで描かれ、名前なしの1匹は出ない', async () => {
  const svg = bandSvg({ shown: [], extra: 0, self: { id: 'me', name: 'chat', status: 'waiting' } })

  expect(svg.includes('class="name here"')).toBe(true)
  expect(svg.includes('このセッション')).toBe(true)
  expect(svg.includes('<circle cx="12" cy="19" r="2"/>')).toBe(true)
  expect(svg.includes('class="z drift"')).toBe(false)
})

test('2分を超えて更新のないセッションは並ばない', async () => {
  const view = buildView({ a: rec('api', 'idle', STALE_MS + 1), b: rec('web', 'idle', STALE_MS) }, 'me', NOW)

  expect(view.shown.map(peer => peer.id)).toEqual(['b'])
})

test('返事待ち、作業中、完了の順に並ぶ', async () => {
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
  const svg = bandSvg({ shown: [{ id: 'a', name: 'a<b>&c', status: 'idle' }], extra: 0 })

  expect(svg.includes('a&lt;b&gt;&amp;c')).toBe(true)
  expect(svg.includes('a<b>')).toBe(false)
})

test('返事待ちには「！」が付き、ほかにいなければ名前なしで1匹眠る', async () => {
  const waiting = bandSvg({ shown: [{ id: 'a', name: 'chat', status: 'waiting' }], extra: 0 })
  const empty = bandSvg({ shown: [], extra: 0 })

  expect(waiting.includes('<circle cx="12" cy="19" r="2"/>')).toBe(true)
  expect(empty.includes('class="name"')).toBe(false)
  expect(empty.includes('class="z drift"')).toBe(true)
  expect(bandSvg({ shown: [], extra: 3 }).includes('+3')).toBe(true)
})

test('コンテキストの使用量がバーと数字で出て、80%以上はオレンジになる', async () => {
  const calm = bandSvg({ shown: [{ id: 'a', name: 'api', status: 'idle', context: 42 }], extra: 0 })
  const hot = bandSvg({ shown: [{ id: 'a', name: 'api', status: 'idle', context: 88 }], extra: 0 })
  const unknown = bandSvg({ shown: [{ id: 'a', name: 'api', status: 'idle' }], extra: 0 })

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

  const svg = bandSvg({ shown: [{ id: 'a', name: 'api', status: 'waiting', waited: 12 }], extra: 0 })

  expect(svg.includes('<text class="wait" x="-16" y="44">12分</text>')).toBe(true)
})

test('帯は左からこのセッション、ほかのセッションの順に並ぶ', async () => {
  const band = buildBand(three, 2000)

  expect(band.parts.map(part => part.key)).toEqual(['me-me', 'a', 'b'])
})

test('帯に入りきらない分は、大きさを変えずに「+N」にまわす', async () => {
  const layouts = bandLayouts(7, 2)

  // 匹数が増えるほど広い幅が要る
  expect(layouts[1]!.min > layouts[0]!.min).toBe(true)
  expect(layouts[6]!.min > layouts[5]!.min).toBe(true)

  // 1匹分の幅しかなければ1匹と「+2」、十分あれば3匹とも出て「+N」は出ない
  const narrow = buildBand(three, layouts[0]!.min)
  const wide = buildBand(three, 2000)

  expect(narrow.parts.map(part => part.key)).toEqual(['me-me', 'more'])
  expect(narrow.parts[1]!.svg.includes('+2')).toBe(true)
  expect(wide.parts.some(part => part.key === 'more')).toBe(false)
  // 大きさはどの場合も同じ
  expect(narrow.parts[0]!.width).toBe(wide.parts[0]!.width)
  expect(narrow.parts[0]!.svg.includes(`scale(${BAND_SCALE})`)).toBe(true)
})

test('背景にはキャラクターを描かない', async () => {
  expect(buildScene().includes('class="body"')).toBe(false)
})

test('処理が終わった Clawd は眠らず、にっこりして「✓」を出す', async () => {
  const svg = bandSvg({ shown: [{ id: 'a', name: 'api', status: 'idle' }], extra: 0 })

  expect(svg.includes('class="hop"')).toBe(true)
  expect(svg.includes('M9 16.17')).toBe(true)
  expect(svg.includes('class="z drift"')).toBe(false)
})

test('処理が終わったあと開いて見た Clawd は、普段の表情に戻る', async () => {
  const fresh = bandSvg({ shown: [{ id: 'a', name: 'api', status: 'idle' }], extra: 0 })
  const seen = bandSvg({ shown: [{ id: 'a', name: 'api', status: 'idle', seen: true }], extra: 0 })

  expect(fresh.includes('M9 16.17')).toBe(true)
  expect(seen.includes('M9 16.17')).toBe(false)
  expect(seen.includes('class="breathe"')).toBe(true)
  expect(seen.includes('class="blink"')).toBe(true)
})

test('「見た」は完了の記録からだけ引き継がれる', async () => {
  const view = buildView(
    {
      a: { ...rec('api', 'idle'), seen: true },
      b: { ...rec('blog', 'working'), seen: true },
    },
    'me',
    NOW,
  )

  expect(view.shown.find(peer => peer.id === 'a')?.seen).toBe(true)
  expect(view.shown.find(peer => peer.id === 'b')?.seen).toBe(undefined)
})

test('使っている tool から、作業の種類が決まる', async () => {
  expect(activityOf('Grep')).toBe('search')
  expect(activityOf('WebSearch')).toBe('search')
  expect(activityOf('Edit')).toBe('implement')
  expect(activityOf('mcp__github__search')).toBe('search')
  expect(activityOf('Bash', 'git status')).toBe('run')
  expect(activityOf('Bash', 'npm run build')).toBe('build')
  expect(activityOf('Bash', 'npm test')).toBe('test')
  expect(activityOf('PowerShell', 'pytest -q')).toBe('test')
  expect(activityOf('Agent')).toBe('delegate')
  expect(activityOf('TodoWrite')).toBe('plan')
  expect(activityOf('mcp__ccd_turn__update_plan')).toBe('plan')
  expect(activityOf('AskUserQuestion')).toBe('think')
})

test('作業中は、作業の種類ごとの姿になる', async () => {
  const pose = (activity: Activity) =>
    bandSvg({ shown: [{ id: 'a', name: 'api', status: 'working', activity }], extra: 0 })

  expect(pose('think').includes('class="bubble"')).toBe(true)
  expect(pose('search').includes('class="lens"')).toBe(true)
  expect(pose('implement').includes('class="kbd"')).toBe(true)
  expect(pose('build').includes('class="block drop"')).toBe(true)
  expect(pose('test').includes('class="jump"')).toBe(true)
  expect(pose('run').includes('class="screen"')).toBe(true)
  expect(pose('delegate').includes('class="mini"')).toBe(true)
  expect(pose('plan').includes('class="paper"')).toBe(true)
  // 種類が分からないときは「考える」と「調べる」を交互にする
  expect(bandSvg({ shown: [{ id: 'a', name: 'api', status: 'working' }], extra: 0 }).includes('class="think"')).toBe(true)
})

test('処理が終わって動きがないと、眠くなり、眠り、見ていなければ「✓」は残る', async () => {
  const drowsy = bandSvg({ shown: [{ id: 'a', name: 'api', status: 'idle', idle: SLEEPY_AFTER }], extra: 0 })
  const asleep = bandSvg({ shown: [{ id: 'a', name: 'api', status: 'idle', idle: SLEEP_AFTER, seen: true }], extra: 0 })

  expect(drowsy.includes('class="nod"')).toBe(true)
  expect(drowsy.includes('M9 16.17')).toBe(true)
  expect(asleep.includes('class="z drift"')).toBe(true)
  expect(asleep.includes('M9 16.17')).toBe(false)
})

test('作業の種類は、作業中の記録からだけ引き継がれる', async () => {
  const view = buildView(
    { a: { ...rec('api', 'working'), activity: 'build' }, b: { ...rec('blog', 'idle'), activity: 'build' } },
    'me',
    NOW,
  )

  expect(view.shown.find(peer => peer.id === 'a')?.activity).toBe('build')
  expect(view.shown.find(peer => peer.id === 'b')?.activity).toBe(undefined)
})

test('処理が終わって長く動きのないセッションは、終わったとみなして並べない', async () => {
  const old = { ...rec('old', 'idle'), since: NOW - GONE_AFTER * 60000 }
  const recent = { ...rec('recent', 'idle'), since: NOW - (GONE_AFTER - 1) * 60000 }
  const view = buildView({ a: old, b: recent }, 'me', NOW)

  expect(view.shown.map(peer => peer.id)).toEqual(['b'])
  expect(view.shown[0]!.idle).toBe(GONE_AFTER - 1)
})

test('返事待ちの記号は、質問なら「？」、それ以外は「！」（どちらも Material Design のアイコン）', async () => {
  const approve = bandSvg({ shown: [{ id: 'a', name: 'api', status: 'waiting' }], extra: 0 })
  const question = bandSvg({ shown: [{ id: 'a', name: 'api', status: 'waiting', question: true }], extra: 0 })

  expect(approve.includes('<circle cx="12" cy="19" r="2"/>')).toBe(true)
  expect(question.includes('M11.07 12.85')).toBe(true)
  expect(question.includes('<circle cx="12" cy="19" r="2"/>')).toBe(false)
})

test('「質問中」は返事待ちの記録からだけ引き継がれる', async () => {
  const view = buildView(
    { a: { ...rec('api', 'waiting'), question: true }, b: { ...rec('blog', 'working'), question: true } },
    'me',
    NOW,
  )

  expect(view.shown.find(peer => peer.id === 'a')?.question).toBe(true)
  expect(view.shown.find(peer => peer.id === 'b')?.question).toBe(undefined)
})

test('作業中の姿は、切り替えてから最低限の時間は出したままにする', async () => {
  expect(holdLeft(NOW, NOW)).toBe(POSE_HOLD_MS)
  expect(holdLeft(NOW, NOW + 1000)).toBe(POSE_HOLD_MS - 1000)
  expect(holdLeft(NOW, NOW + POSE_HOLD_MS + 1)).toBe(0)
})

test('見ている最中に終わっても、「✓」の姿を最低限の時間は見せてから普段の表情に戻す', async () => {
  expect(doneLeft(NOW, NOW)).toBe(DONE_HOLD_MS)
  expect(doneLeft(NOW, NOW + 2000)).toBe(DONE_HOLD_MS - 2000)
  // 終わってから時間がたってから開いたなら、すぐ戻す
  expect(doneLeft(NOW, NOW + DONE_HOLD_MS + 60000)).toBe(0)
})

test('眠くなってから開かれた Clawd は、眠らずに起こされた姿になる', async () => {
  const woken = bandSvg({ shown: [{ id: 'a', name: 'api', status: 'idle', idle: SLEEP_AFTER, seen: true, woken: true }], extra: 0 })

  expect(woken.includes('class="startle"')).toBe(true)
  expect(woken.includes('class="z drift"')).toBe(false)
})

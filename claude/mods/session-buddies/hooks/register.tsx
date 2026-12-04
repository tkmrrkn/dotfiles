import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { Activity, SessionRecord, Status, View } from '../types'
import { problems, theme } from './colors'
import { buildBand, buildScene, describeView } from './scene'
import { activityOf, buildView, doneLeft, folderName, holdLeft, idleMinutes, GONE_AFTER, KEY_PREFIX, SLEEPY_AFTER, STALE_MS, toStatus, waitedMinutes } from './sessions'

// 帯に描く一覧。書き換えると帯が描き直される
const viewAtom = atom({ plugin: 'session-buddies', key: 'view' } as const, { shown: [], extra: 0 } as View)

// 自分の記録を書き直す間隔と、ほかのセッションを読み直す間隔
const HEARTBEAT_MS = 30 * 1000
const REFRESH_MS = 5 * 1000

// これより古い記録は保存場所から消す（閉じたまま残った記録の掃除）
// 古いセッションを開き直したときに、終わった時刻を引き継げるよう長めに残す
const FORGET_MS = 7 * 24 * 60 * 60 * 1000

// このセッション自身のこと（mod を読み直すと最初からになる）
const self: {
  id: string
  name: string
  actual: Status
  status: Status
  context: number | undefined
  since: number
  lastView: string
  demoUntil: number
  seen: boolean
  woken: boolean
  activity: Activity
  want: Activity
  lookAt: number
  timer: Timer | undefined
  seenTimer: Timer | undefined
  running: number
  asking: boolean
} = {
  id: '',
  name: '',
  actual: 'idle',
  status: 'idle',
  context: undefined,
  since: 0,
  lastView: '',
  demoUntil: 0,
  seen: false,
  woken: false,
  activity: 'think',
  want: 'think',
  lookAt: 0,
  timer: undefined,
  seenTimer: undefined,
  running: 0,
  asking: false,
}

// 帯の1文字分の幅（ピクセル）。アプリは帯の幅を文字数（bodyColumns）でしか教えないので、
// 何匹入るかはこれを掛けて見積もる（99文字分の帯が実際に約 790px だったことから合わせた）
const PX_PER_COLUMN = 8

// 見本を出しておく時間
const DEMO_MS = 60 * 1000

// 見本のセッション：名前（姿の説明）、状態、今の状態になってからの分数、作業の種類、開いて見たか、質問中か、起こされたか
type Sample = [string, Status, number, Activity?, boolean?, boolean?, boolean?]

// 見本は3ページ。1ページに6匹まで並ぶ
const DEMO_PAGES: { sessions: Sample[]; text: string }[] = [
  {
    sessions: [
      ['承認待ち', 'waiting', 7],
      ['質問中', 'waiting', 0, undefined, false, true],
      ['考える', 'working', 1, 'think'],
      ['調べる', 'working', 1, 'search'],
      ['実装する', 'working', 1, 'implement'],
      ['コマンド実行', 'working', 1, 'run'],
    ],
    text: '承認待ち（！）、質問中（？）、考える（吹き出し）、調べる（虫めがね）、実装する（キーボード）、コマンド実行（ターミナル）',
  },
  {
    sessions: [
      ['構築する', 'working', 1, 'build'],
      ['テスト', 'working', 1, 'test'],
      ['手分けする', 'working', 1, 'delegate'],
      ['計画する', 'working', 1, 'plan'],
      ['完了', 'idle', 1],
      ['開いて見た', 'idle', 2, undefined, true],
    ],
    text: '構築する（ブロック）、テスト（跳ぶ）、手分けする（小さな Clawd）、計画する（チェックリスト）、完了してまだ見ていない（✓）、完了して開いて見た（普段の表情）',
  },
  {
    sessions: [
      ['眠い', 'idle', 20],
      ['眠っている', 'idle', 45, undefined, true],
      ['起こされた', 'idle', 45, undefined, true, false, true],
      ['消える', 'idle', 200, undefined, true],
    ],
    text: '15分たって眠い（まだ見ていないので ✓ 付き）、30分たって眠っている、眠ってから開かれて起こされた。2時間たった「消える」は終わったとみなして出ません',
  },
]

function demoView(now: number, page: number): View {
  const records: Record<string, SessionRecord> = {}

  const woken = new Set<string>()

  for (const [name, status, minutes, activity, seen, question, isWoken] of DEMO_PAGES[page]!.sessions) {
    if (isWoken === true) {
      woken.add(name)
    }


    records[`demo-${name}`] = {
      name,
      status,
      seenAt: now,
      context: 40,
      since: now - minutes * 60000,
      ...(seen === true ? { seen } : {}),
      ...(activity === undefined ? {} : { activity }),
      ...(question === true ? { question } : {}),
    }
  }

  const view = buildView(records, self.id, now)
  const shown = view.shown.map(peer => (woken.has(peer.name) ? { ...peer, woken: true } : peer))

  return withSelf({ ...view, shown }, now)
}

// このセッション自身は、保存場所を通さず手元の最新の状態で描く
function withSelf(view: View, now: number): View {
  if (self.id === '') {
    return view
  }

  const context = self.context === undefined ? {} : { context: self.context }
  const minutes = waitedMinutes(self.status, self.since, now)
  const waited = minutes === undefined ? {} : { waited: minutes }

  const seen = self.status === 'idle' && self.seen ? { seen: true } : {}
  const idleFor = idleMinutes(self.status, self.since, now)
  const idle = idleFor === undefined ? {} : { idle: idleFor }
  const activity = self.status === 'working' ? { activity: self.activity } : {}
  const question = self.status === 'waiting' && self.asking ? { question: true } : {}
  const woken = self.status === 'idle' && self.woken ? { woken: true } : {}

  return { ...view, self: { id: self.id, name: self.name, status: self.status, ...context, ...waited, ...seen, ...idle, ...activity, ...question, ...woken } }
}

function isRecord(value: unknown): value is SessionRecord {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const record = value as Partial<SessionRecord>

  return (
    typeof record.name === 'string' &&
    typeof record.seenAt === 'number' &&
    (record.status === 'waiting' || record.status === 'working' || record.status === 'idle')
  )
}

// このセッションの最後のメッセージの時刻（ミリ秒）。時刻の入ったメッセージがなければ undefined
async function lastMessageAt($: EngineInterface): Promise<number | undefined> {
  const messages: unknown = await $.session.messages({ last: 20 })

  if (!Array.isArray(messages)) {
    return undefined
  }

  for (const message of [...messages].reverse()) {
    const stamp: unknown = typeof message === 'object' && message !== null ? (message as { timestamp?: unknown }).timestamp : undefined
    const at = typeof stamp === 'string' ? Date.parse(stamp) : typeof stamp === 'number' ? stamp : Number.NaN

    if (Number.isFinite(at)) {
      return at
    }
  }

  return undefined
}

// 自分の状態を共通の保存場所に書く。書けなくても次の機会に書き直すので、失敗は無視する
async function publish($: EngineInterface): Promise<void> {
  if (self.id === '') {
    return
  }

  const record: SessionRecord = {
    name: self.name,
    status: self.status,
    seenAt: await $.clock.now(),
    since: self.since,
    ...(self.status === 'idle' && self.seen ? { seen: true } : {}),
    ...(self.status === 'working' ? { activity: self.activity } : {}),
    ...(self.status === 'waiting' && self.asking ? { question: true } : {}),
    ...(self.context === undefined ? {} : { context: self.context }),
  }
  await $.store.set(`${KEY_PREFIX}${self.id}`, record).catch(() => undefined)
}

// 自分の状態を読み直す（状態変化のイベントがない版のアプリでも動くように）。
// 本当の状態（actual）が変わったら姿の切り替えを頼み、コンテキストが変わったらすぐ書く
async function checkSelf($: EngineInterface): Promise<void> {
  const state = (await $.session.info()).state
  const percent = (await $.session.usage()).context.percent
  const context = percent === undefined || percent === null ? undefined : Math.round(percent)
  const status = state === undefined ? self.actual : toStatus(state.status)

  if (status !== self.actual) {
    self.actual = status
    await requestLook($)
  }

  if (context !== self.context) {
    self.context = context
    await publish($)
  }
}

// 姿を切り替えて、保存場所に書き、帯を描き直す。status と since は「見せている」状態のもの
async function showLook($: EngineInterface, status: Status, activity: Activity): Promise<void> {
  const now = await $.clock.now()

  if (status !== self.status) {
    self.since = now
    self.seen = false
    self.woken = false
  }

  self.status = status
  self.activity = activity
  self.lookAt = now
  self.lastView = ''
  await publish($)
  await refresh($).catch(() => undefined)
}

// 本当の状態や作業の種類が変わったとき。今の姿を出してから POSE_HOLD_MS たっていなければ待たせ、
// 時間がきたら、そのときいちばん新しい状態と種類に切り替える（途中の一瞬の切り替えは出さない）
async function requestLook($: EngineInterface): Promise<void> {
  const status = self.actual
  const activity = self.want
  const isSame = status === self.status && (status !== 'working' || activity === self.activity)

  if (isSame || self.timer !== undefined) {
    return
  }

  const wait = holdLeft(self.lookAt, await $.clock.now())

  if (wait > 0) {
    self.timer = $.clock.after(wait, () => {
      self.timer = undefined
      void requestLook($).catch(() => undefined)
    })

    return
  }

  await showLook($, status, activity)
}

// 作業の種類が変わったとき
async function setActivity($: EngineInterface, activity: Activity): Promise<void> {
  self.want = activity
  await requestLook($)
}

// ほかのセッションの記録を読んで、帯の一覧を更新する
async function refresh($: EngineInterface): Promise<void> {
  await checkSelf($).catch(() => undefined)

  const now = await $.clock.now()

  // 見本を出している間は、本物の一覧で上書きしない
  if (now < self.demoUntil) {
    return
  }

  const keys =(await $.store.keys()).filter(key => key.startsWith(KEY_PREFIX))
  const records: Record<string, SessionRecord> = {}

  for (const key of keys) {
    const value: unknown = await $.store.get(key)

    if (!isRecord(value) || now - value.seenAt > FORGET_MS) {
      await $.store.delete(key).catch(() => undefined)
      continue
    }

    records[key.slice(KEY_PREFIX.length)] = value
  }

  const view = withSelf(buildView(records, self.id, now), now)
  const text = JSON.stringify(view)

  if (text !== self.lastView) {
    self.lastView = text
    await update($, viewAtom, () => view)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    self.id = await $.session.id()
    self.name = folderName(e.cwd)
    const now = await $.clock.now()
    self.since = now
    const state = (await $.session.info()).state

    if (state !== undefined) {
      self.actual = toStatus(state.status)
      self.status = self.actual
    }

    // 前に開いていたセッションを開き直したときは、終わった時刻を引き継ぐ。開いただけでは
    // 「今終わった」ことにせず、何もせずに閉じればほかの帯からはすぐ消える。
    // 眠くなってから開いたなら、何かするまで起こされた姿でいる
    const before: unknown = await $.store.get(`${KEY_PREFIX}${self.id}`).catch(() => undefined)

    if (self.status === 'idle' && isRecord(before) && before.status === 'idle' && typeof before.since === 'number') {
      self.since = before.since
      self.seen = before.seen === true
      // 記録が新しければ、開いたままの mod を読み直しただけなので起こさない
      const wasOpen = now - before.seenAt <= STALE_MS
      self.woken = !wasOpen && (idleMinutes('idle', before.since, now) ?? 0) >= SLEEPY_AFTER
      self.seen ||= self.woken
    } else if (self.status === 'idle' && !isRecord(before) && (await $.session.turns().catch(() => 0)) > 0) {
      // 記録が残っていないのに会話があるのは、記録を作る前からある古いセッション。
      // 最後のメッセージの時刻を終わった時刻とし、わからなければ帯から消えるほど前に終わったことにする
      const last = await lastMessageAt($).catch(() => undefined)
      self.since = last ?? now - GONE_AFTER * 60000
      self.woken = (idleMinutes('idle', self.since, now) ?? 0) >= SLEEPY_AFTER
      self.seen = true
    }

    // 作っている間だけ：アプリが塗ってくれない配色なら知らせる
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }

    await $.theme.set({
      colors: theme,
      backdrop: { scene: 'session-buddies', glass: { blur: 2, opacity: 0.4 } },
    })

    await $.command.register({
      name: 'buddies-preview',
      description: '帯の Clawd のいろいろな姿の見本を60秒間表示する（1〜3でページ、引数なしでもう一度打つと戻す）',
    })

    await publish($)
    await refresh($).catch(() => undefined)
    $.clock.every(HEARTBEAT_MS, () => publish($))
    $.clock.every(REFRESH_MS, () => refresh($).catch(() => undefined))

    return next(e)
  })

  on('command.run', { command: 'buddies-preview' }, async ($, e) => {
    const now = await $.clock.now()
    const asked = Number.parseInt(e.args.trim(), 10)

    // ページを指定せずに打ったとき、見本を出している最中なら本物の表示に戻す
    if (Number.isNaN(asked) && now < self.demoUntil) {
      self.demoUntil = 0
      self.lastView = ''
      await refresh($).catch(() => undefined)

      return { text: '見本を終えて、本物の表示に戻しました。' }
    }

    const page = Number.isNaN(asked) ? 0 : Math.min(DEMO_PAGES.length, Math.max(1, asked)) - 1
    self.demoUntil = now + DEMO_MS
    self.lastView = ''
    await update($, viewAtom, () => demoView(now, page))

    const next = page + 1 < DEMO_PAGES.length ? `次のページは /buddies-preview ${page + 2}、` : ''

    return {
      text: `見本 ${page + 1}/${DEMO_PAGES.length} を60秒間表示します。左端はこのセッション、続けて${DEMO_PAGES[page]!.text}。${next}引数なしの /buddies-preview でもとに戻ります。`,
    }
  })

  on('session.end', async ($, e, next) => {
    if (self.id !== '') {
      await $.store.delete(`${KEY_PREFIX}${self.id}`).catch(() => undefined)
    }

    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.plugin !== 'session-buddies') {
      return next(e)
    }

    const { Svg } = $.ui.resolve(e)

    return <Svg source={buildScene()} alt="テーマの背景" />
  })

  // 入力欄のすぐ上の帯に Clawd を横一列に並べる。左右のサイドバーを開いても隠れないように、
  // 背景ではなく会話欄の中に描く。SVG を描けないターミナルと、アンケートが出ている間は譲る
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.hasSurvey) {
      return next(e)
    }

    const view = await read($, viewAtom)
    const band = buildBand(view, e.props.bodyColumns * PX_PER_COLUMN)
    const elements = $.ui.resolve(e)
    const { Box, Svg } = elements
    // 開いて見ているかを知らせる見えない部品。Client を描けるデスクトップだけに置く
    const seen =
      'Client' in elements ? (
        <Box position="absolute">
          <elements.Client key="seen" module="./seen.tsx" props={{ status: self.status }} />
        </Box>
      ) : null

    return (
      <Box width="100%" flexDirection="row" justifyContent="space-evenly">
        {seen}
        {band.parts.map(part => (
          <Svg key={part.key} source={part.svg} alt={part.alt} width={part.width} height={band.height} isInteractive />
        ))}
      </Box>
    )
  })

  // このセッションを開いて見ているとの知らせ（seen.tsx から）。処理が終わったあとなら
  // 「見た」と記録し、どのセッションの帯でもこの Clawd を普段の表情に戻す
  on('ui.message', async ($, e, next) => {
    if (e.element !== 'seen') {
      return next(e)
    }

    await checkSelf($).catch(() => undefined)

    if (self.status === 'idle' && !self.seen && self.seenTimer === undefined) {
      // 終わってすぐなら、「✓」の姿を DONE_HOLD_MS は見せてから普段の表情に戻す。
      // そのあいだに次の作業が始まったら（終わった時刻が変わったら）戻さない
      const since = self.since
      const wait = doneLeft(since, await $.clock.now())

      self.seenTimer = $.clock.after(wait, () => {
        self.seenTimer = undefined

        if (self.status === 'idle' && !self.seen && self.since === since) {
          self.seen = true
          self.lastView = ''
          void publish($)
            .then(() => refresh($))
            .catch(() => undefined)
        }
      })
    }

    return next(e)
  })

  // 使っている tool から、今していること（調べる／実装する／構築する／テスト）を決める。
  // tool が全部終わったら「考える」に戻す。失敗しても tool の動きは邪魔しない
  on('tool.call', async ($, e, next) => {
    const command = (e as { command?: unknown }).command
    self.running += 1

    // 質問している間は、返事待ちの記号を「？」にする
    if (e.tool === 'AskUserQuestion') {
      self.asking = true
      await publish($).catch(() => undefined)
    }
    await setActivity($, activityOf(e.tool, typeof command === 'string' ? command : '')).catch(() => undefined)

    try {
      return await next(e)
    } finally {
      self.running = Math.max(0, self.running - 1)

      if (e.tool === 'AskUserQuestion') {
        self.asking = false
        await publish($).catch(() => undefined)
      }

      if (self.running === 0) {
        await setActivity($, 'think').catch(() => undefined)
      }
    }
  })

  // 新しく頼まれたら、まず「考える」から
  on('prompt.submit', async ($, e, next) => {
    self.running = 0
    await setActivity($, 'think').catch(() => undefined)

    return next(e)
  })
}

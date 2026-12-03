import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { SessionRecord, Status, View } from '../types'
import { problems, theme } from './colors'
import { buildScene, describeView } from './scene'
import { buildView, folderName, KEY_PREFIX, STALE_MS, toStatus, waitedMinutes } from './sessions'

// 背景に描く一覧。書き換えると背景が描き直される
const viewAtom = atom({ plugin: 'session-buddies', key: 'view' } as const, { shown: [], extra: 0 } as View)

// 自分の記録を書き直す間隔と、ほかのセッションを読み直す間隔
const HEARTBEAT_MS = 30 * 1000
const REFRESH_MS = 5 * 1000

// これより古い記録は保存場所から消す（閉じたまま残った記録の掃除）
const FORGET_MS = 10 * STALE_MS

// このセッション自身のこと（mod を読み直すと最初からになる）
const self: {
  id: string
  name: string
  status: Status
  context: number | undefined
  since: number
  lastView: string
  demoUntil: number
} = {
  id: '',
  name: '',
  status: 'idle',
  context: undefined,
  since: 0,
  lastView: '',
  demoUntil: 0,
}

// 見本を出しておく時間
const DEMO_MS = 60 * 1000

// 見本：8つのセッション（6匹並んで、残り2つは「+2」になる）
function demoView(now: number): View {
  // 名前、状態、コンテキスト（%）、今の状態になってからの分数
  const sample: [string, Status, number, number][] = [
    ['chat', 'waiting', 34, 7],
    ['api-refactor', 'waiting', 88, 0],
    ['lawyer-notes', 'working', 61, 3],
    ['android-app', 'working', 12, 1],
    ['blog', 'working', 45, 12],
    ['dotfiles', 'idle', 5, 30],
    ['scripts', 'idle', 20, 60],
    ['photos', 'idle', 70, 90],
  ]
  const records: Record<string, SessionRecord> = {}

  for (const [name, status, context, minutes] of sample) {
    records[`demo-${name}`] = { name, status, seenAt: now, context, since: now - minutes * 60000 }
  }

  return withSelf(buildView(records, self.id, now), now)
}

// このセッション自身は、保存場所を通さず手元の最新の状態で描く
function withSelf(view: View, now: number): View {
  if (self.id === '') {
    return view
  }

  const context = self.context === undefined ? {} : { context: self.context }
  const minutes = waitedMinutes(self.status, self.since, now)
  const waited = minutes === undefined ? {} : { waited: minutes }

  return { ...view, self: { id: self.id, name: self.name, status: self.status, ...context, ...waited } }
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
    ...(self.context === undefined ? {} : { context: self.context }),
  }
  await $.store.set(`${KEY_PREFIX}${self.id}`, record).catch(() => undefined)
}

// 自分の状態を読み直し、変わっていたらすぐ書く（状態変化のイベントがない版のアプリでも動くように）
async function checkSelf($: EngineInterface): Promise<void> {
  const state = (await $.session.info()).state
  const percent = (await $.session.usage()).context.percent
  const context = percent === undefined || percent === null ? undefined : Math.round(percent)
  const status = state === undefined ? self.status : toStatus(state.status)

  if (status !== self.status || context !== self.context) {
    if (status !== self.status) {
      self.since = await $.clock.now()
    }

    self.status = status
    self.context = context
    await publish($)
  }
}

// ほかのセッションの記録を読んで、背景の一覧を更新する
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
    self.since = await $.clock.now()
    const state = (await $.session.info()).state

    if (state !== undefined) {
      self.status = toStatus(state.status)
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
      description: '背景のキャラクターが最大数並んだ見本を60秒間表示する（もう一度で戻す）',
    })

    await publish($)
    await refresh($).catch(() => undefined)
    $.clock.every(HEARTBEAT_MS, () => publish($))
    $.clock.every(REFRESH_MS, () => refresh($).catch(() => undefined))

    return next(e)
  })

  on('command.run', { command: 'buddies-preview' }, async $ => {
    const now = await $.clock.now()

    // 見本を出している最中なら、本物の表示に戻す
    if (now < self.demoUntil) {
      self.demoUntil = 0
      self.lastView = ''
      await refresh($).catch(() => undefined)

      return { text: '見本を終えて、本物の表示に戻しました。' }
    }

    self.demoUntil = now + DEMO_MS
    self.lastView = ''
    await update($, viewAtom, () => demoView(now))

    return {
      text: '見本を60秒間表示します。画面右にほかのセッション6匹（返事待ち2、作業中3、待機1）と「+2」、画面左にこのセッションの1匹が並び、それぞれの名前の下にコンテキストの使用量、返事待ちの「！」の下に待たせている時間が出ます。もう一度 /buddies-preview で戻ります。',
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

    const view = await read($, viewAtom)
    const { Svg } = $.ui.resolve(e)

    return <Svg source={buildScene(view)} alt={describeView(view)} isInteractive />
  })
}

import type { Activity, Peer, SessionRecord, Status, View } from '../types'

// 共通の保存場所で、セッションの記録に付けるキーの頭
export const KEY_PREFIX = 'session:'

// これより長く更新がない記録は、閉じたセッションとみなす
export const STALE_MS = 2 * 60 * 1000

// 帯に並べるほかのセッションの最大数
export const MAX_SHOWN = 6

// 処理が終わってから動きがないとき、Clawd が眠くなるまで、眠るまで、
// セッションが終わったとみなして帯から消えるまでの分数
export const SLEEPY_AFTER = 15
export const SLEEP_AFTER = 30
export const GONE_AFTER = 120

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


// Clawd の姿（作業中・返事待ち・完了と、作業の種類）を、切り替えてから最低限出しておく時間（ミリ秒）。
// 一瞬で姿が変わらないように、それまでに来た切り替えは待たせて、時間がきたら最後のものだけを出す
export const POSE_HOLD_MS = 3000

// 処理が終わったときの「✓」の姿を、開いて見ていても最低限出しておく時間（ミリ秒）。開くまではずっと出しておく。
// 見ている最中に終わっても、一瞬で普段の表情に戻らないようにする
export const DONE_HOLD_MS = 3000

// 処理が終わった時刻 since から、見たことにして普段の表情へ戻せるまであと何ミリ秒か
export function doneLeft(since: number, now: number): number {
  return Math.max(0, since + DONE_HOLD_MS - now)
}

// 今の姿を shownAt に出し始めたとき、次の姿に切り替えられるまであと何ミリ秒か
export function holdLeft(shownAt: number, now: number): number {
  return Math.max(0, shownAt + POSE_HOLD_MS - now)
}

// テストを走らせるコマンドと、ビルドするコマンドとみなす言葉
const TEST_COMMAND = /\b(test|tests|pytest|jest|vitest|mocha|rspec|phpunit|ctest)\b/i
const BUILD_COMMAND = /\b(build|make|cmake|compile|tsc|webpack|rollup|esbuild|msbuild|gradle|mvn)\b/i

// 計画する tool と、手分けする（サブエージェントに任せる）tool
const PLAN_TOOLS = ['TodoWrite', 'TaskCreate', 'TaskUpdate', 'EnterPlanMode', 'ExitPlanMode', 'mcp__ccd_turn__update_plan']
const DELEGATE_TOOLS = ['Agent', 'Task', 'Workflow', 'SendMessage']

// 使っている tool から、作業中に何をしているかを決める
export function activityOf(tool: string, command = ''): Activity {
  if (PLAN_TOOLS.includes(tool)) {
    return 'plan'
  }

  if (DELEGATE_TOOLS.includes(tool)) {
    return 'delegate'
  }

  if (['Edit', 'Write', 'NotebookEdit', 'MultiEdit'].includes(tool)) {
    return 'implement'
  }

  if (tool === 'Bash' || tool === 'PowerShell') {
    return TEST_COMMAND.test(command) ? 'test' : BUILD_COMMAND.test(command) ? 'build' : 'run'
  }

  if (['Read', 'Grep', 'Glob', 'WebSearch', 'WebFetch', 'ToolSearch', 'LSP'].includes(tool) || tool.startsWith('mcp__')) {
    return 'search'
  }

  return 'think'
}

// 返事待ちになってからの分数。返事待ちでないときや、時刻が分からないときは undefined
export function waitedMinutes(status: Status, since: number | undefined, now: number): number | undefined {
  if (status !== 'waiting' || since === undefined) {
    return undefined
  }

  return Math.max(0, Math.floor((now - since) / 60000))
}

// 記録から、1匹分の付け足し情報（コンテキスト、待ち時間、開いて見たか、完了からの時間、作業の種類）を取り出す
// 処理が終わってからの分数。完了でないときや、時刻が分からないときは undefined
export function idleMinutes(status: Status, since: number | undefined, now: number): number | undefined {
  if (status !== 'idle' || since === undefined) {
    return undefined
  }

  return Math.max(0, Math.floor((now - since) / 60000))
}

function extras(record: SessionRecord, now: number): Pick<Peer, 'context' | 'waited' | 'seen' | 'idle' | 'activity' | 'question'> {
  const waited = waitedMinutes(record.status, record.since, now)
  const idle = idleMinutes(record.status, record.since, now)

  return {
    ...(record.context === undefined ? {} : { context: record.context }),
    ...(waited === undefined ? {} : { waited }),
    ...(record.status === 'idle' && record.seen === true ? { seen: true } : {}),
    ...(idle === undefined ? {} : { idle }),
    ...(record.status === 'working' && record.activity !== undefined ? { activity: record.activity } : {}),
    ...(record.status === 'waiting' && record.question === true ? { question: true } : {}),
  }
}

// 保存場所の記録から、帯に並べる一覧を作る
export function buildView(
  records: Readonly<Record<string, SessionRecord>>,
  selfId: string,
  now: number,
): View {
  const alive = Object.entries(records)
    .filter(([id, record]) => id !== selfId && now - record.seenAt <= STALE_MS)
    // 処理が終わってから GONE_AFTER 分動きのないセッションは、終わったとみなして並べない
    .filter(([, record]) => (idleMinutes(record.status, record.since, now) ?? 0) < GONE_AFTER)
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

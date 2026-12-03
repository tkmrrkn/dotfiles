import type { Peer, Status, View } from '../types'

// 名前を何文字で切るか
const NAME_MAX = 12

// キャラクター1匹分の縦の幅（背景の座標で）
const ROW = 125

// 縦の列の左端（右端から少し内側）と、いちばん上のキャラクターの頭の高さ（ヘッダーに隠れない高さ）
const COLUMN_X = 1380
const TOP = 110

// 色はテーマに合わせる：地はモノクロ、キャラクターは落ち着いたオレンジ、「！」はテーマの警告色
const STYLE = `
.bg{fill:#eceef0}
.name{font:500 14px sans-serif;fill:#686c72;text-anchor:middle}
.more{font:500 16px sans-serif;fill:#686c72;text-anchor:middle}
.here{font-weight:700;fill:#3a6ea5}
.body{fill:#c9774f}
.eye{fill:#1d1f22}
.kbd{fill:#a9acb1}
.key{fill:#d4d6d9}
.mark{font:700 28px sans-serif;fill:#d9822b;text-anchor:middle}
.z{font:600 15px sans-serif;fill:#9a9da2}
.track{fill:#d4d6d9}
.fill{fill:#3a6ea5}
.hot{fill:#d9822b}
.pct{font:500 11px sans-serif;fill:#686c72}
.wait{font:600 12px sans-serif;fill:#d9822b;text-anchor:middle}
@media (prefers-color-scheme: dark){
.bg{fill:#141516}
.name{fill:#9a9da2}
.more{fill:#9a9da2}
.here{fill:#7aa5d6}
.body{fill:#b8704d}
.eye{fill:#141516}
.kbd{fill:#45474b}
.key{fill:#5c5f63}
.z{fill:#6f7277}
.track{fill:#2e3033}
.fill{fill:#7aa5d6}
.hot{fill:#d9822b}
.pct{fill:#9a9da2}
}
.breathe{animation:breathe 4.5s ease-in-out infinite}
.bob{animation:bob 2.6s ease-in-out infinite}
.wave{transform-box:fill-box;transform-origin:50% 100%;animation:wave 1.8s ease-in-out infinite}
.tap{animation:tap 1.2s ease-in-out infinite}
.blink{transform-box:fill-box;transform-origin:50% 50%;animation:blink 6s linear infinite}
.drift{animation:drift 4s ease-out infinite}
@keyframes breathe{0%,100%{transform:translateY(0)}50%{transform:translateY(2px)}}
@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes wave{0%,100%{transform:rotate(-10deg)}50%{transform:rotate(14deg)}}
@keyframes tap{0%,100%{transform:translateY(0)}50%{transform:translateY(4px)}}
@keyframes blink{0%,95%,100%{transform:scaleY(1)}97%{transform:scaleY(0.1)}}
@keyframes drift{0%{transform:translate(0,0);opacity:0}30%{opacity:1}100%{transform:translate(6px,-14px);opacity:0}}
`

const LABEL: Record<Status, string> = { waiting: '返事待ち', working: '作業中', idle: '待機' }

// SVG に入れても壊れないように、名前の記号を置き換える
export function escapeText(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
    .replaceAll('\\', '/')
}

function shorten(name: string): string {
  const chars = Array.from(name)

  return chars.length <= NAME_MAX ? name : `${chars.slice(0, NAME_MAX - 1).join('')}…`
}

// アニメーションの開始をずらして、みんなが同時に動かないようにする
function delay(seconds: number): string {
  return `style="animation-delay:-${seconds.toFixed(1)}s"`
}

// 体と足（どの状態でも同じ）
function body(): string {
  return [
    '<rect class="body" x="10" y="0" width="60" height="40"/>',
    '<rect class="body" x="15" y="40" width="5" height="15"/>',
    '<rect class="body" x="25" y="40" width="5" height="15"/>',
    '<rect class="body" x="50" y="40" width="5" height="15"/>',
    '<rect class="body" x="60" y="40" width="5" height="15"/>',
  ].join('')
}

function openEyes(offset: number): string {
  return `<g class="blink" ${delay(offset)}><rect class="eye" x="20" y="10" width="10" height="10"/><rect class="eye" x="50" y="10" width="10" height="10"/></g>`
}

function closedEyes(): string {
  return '<rect class="eye" x="20" y="17" width="10" height="4"/><rect class="eye" x="50" y="17" width="10" height="4"/>'
}

// 待たせている時間を短い言葉にする：1分未満は「今」、1時間未満は「N分」、それ以上は「N時間」
export function formatWaited(minutes: number): string {
  if (minutes < 1) {
    return '今'
  }

  if (minutes < 60) {
    return `${minutes}分`
  }

  return `${Math.floor(minutes / 60)}時間`
}

// 返事待ち：起きて手を振り、体の左に「！」とその下に待たせている時間
function waiting(offset: number, waited: number | undefined): string {
  const time = waited === undefined ? '' : `<text class="wait" x="-16" y="42">${formatWaited(waited)}</text>`

  return [
    `<g class="bob" ${delay(offset)}>`,
    '<text class="mark" x="-16" y="24">！</text>',
    time,
    body(),
    openEyes(offset),
    '<rect class="body" x="0" y="20" width="10" height="10"/>',
    `<rect class="body wave" x="70" y="0" width="10" height="20" ${delay(offset)}/>`,
    '</g>',
  ].join('')
}

// 作業中：キーボードを静かに打つ
function working(offset: number): string {
  return [
    body(),
    openEyes(offset),
    `<rect class="body tap" x="2" y="30" width="10" height="10" ${delay(offset)}/>`,
    `<rect class="body tap" x="68" y="30" width="10" height="10" ${delay(offset + 0.6)}/>`,
    '<rect class="kbd" x="-2" y="47" width="84" height="10" rx="2"/>',
    '<rect class="key" x="6" y="50" width="12" height="3"/>',
    '<rect class="key" x="24" y="50" width="12" height="3"/>',
    '<rect class="key" x="42" y="50" width="12" height="3"/>',
    '<rect class="key" x="60" y="50" width="12" height="3"/>',
  ].join('')
}

// 待機：目を閉じて眠り、ゆっくり呼吸する
function idle(offset: number): string {
  return [
    `<g class="breathe" ${delay(offset)}>`,
    body(),
    closedEyes(),
    '<rect class="body" x="0" y="20" width="10" height="10"/>',
    '<rect class="body" x="70" y="20" width="10" height="10"/>',
    '</g>',
    `<text class="z drift" x="80" y="10" ${delay(offset)}>z</text>`,
    `<text class="z drift" x="90" y="0" ${delay(offset + 2)}>z</text>`,
  ].join('')
}

function character(status: Status, offset: number, waited?: number): string {
  if (status === 'waiting') {
    return waiting(offset, waited)
  }

  if (status === 'working') {
    return working(offset)
  }

  return idle(offset)
}

// コンテキストがこれ以上たまったら、バーをオレンジにする
const CONTEXT_HOT = 80

// 名前の下に、コンテキストの使用量を細いバーと数字で出す（分からないときは出さない）
function contextBar(context: number | undefined): string {
  if (context === undefined) {
    return ''
  }

  const percent = Math.min(100, Math.max(0, Math.round(context)))
  const fill = percent >= CONTEXT_HOT ? 'fill hot' : 'fill'

  return [
    '<rect class="track" x="4" y="92" width="50" height="4" rx="2"/>',
    `<rect class="${fill}" x="4" y="92" width="${(50 * percent) / 100}" height="4" rx="2"/>`,
    `<text class="pct" x="58" y="97">${percent}%</text>`,
  ].join('')
}

function slot(peer: Peer | null, x: number, y: number, offset: number, status: Status, isSelf = false): string {
  const label = peer === null ? '' : escapeText(shorten(peer.name))
  const name =
    peer === null
      ? ''
      : isSelf
        ? `<text class="name here" x="40" y="85">${label}</text>${contextBar(peer.context)}<text class="name" x="40" y="115">このセッション</text>`
        : `<text class="name" x="40" y="85">${label}</text>${contextBar(peer.context)}`

  return `<g transform="translate(${x},${y})">${character(status, offset, peer?.waited)}${name}</g>`
}

// このセッションを置く、画面左側の位置（左端から少し内側）
const SELF_X = 140

// 背景の SVG を作る。ほかのセッションは画面右の余白に縦一列で上から並べ、
// このセッションは画面左に置く。どちらもないときは、名前なしの1匹を右で眠らせる
export function buildScene(view: View): string {
  const peers = view.shown
  const mine = view.self
  const right = peers.map((peer, i) => slot(peer, COLUMN_X, TOP + i * ROW, i * 0.7, peer.status))
  const moreY = TOP + peers.length * ROW + 5
  const more = view.extra > 0 ? `<text class="more" x="${COLUMN_X + 40}" y="${moreY}">+${view.extra}</text>` : ''

  if (mine === undefined && peers.length === 0) {
    right.push(slot(null, COLUMN_X, TOP, 0, 'idle'))
  }

  const left = mine === undefined ? '' : slot(mine, SELF_X, TOP, 0.3, mine.status, true)

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">',
    `<style>${STYLE}</style>`,
    '<rect class="bg" x="0" y="0" width="100%" height="100%"/>',
    '<svg x="0" y="0" width="100%" height="100%" viewBox="0 0 1600 1000" preserveAspectRatio="xMaxYMin meet">',
    more,
    ...right,
    '</svg>',
    '<svg x="0" y="0" width="100%" height="100%" viewBox="0 0 1600 1000" preserveAspectRatio="xMinYMin meet">',
    left,
    '</svg>',
    '</svg>',
  ].join('')
}

function describe(peer: Peer): string {
  const waited = peer.waited === undefined ? '' : ` ${formatWaited(peer.waited)}`
  const context = peer.context === undefined ? '' : `（コンテキスト${Math.round(peer.context)}%）`

  return `${peer.name}：${LABEL[peer.status]}${waited}${context}`
}

// 画面を読めない人のための説明
export function describeView(view: View): string {
  const mine = view.self === undefined ? '' : `このセッション：${describe(view.self)}。`

  if (view.shown.length === 0) {
    return `${mine}ほかのセッションはありません。`
  }

  const parts = view.shown.map(describe)
  const more = view.extra > 0 ? `、ほか${view.extra}件` : ''

  return `${mine}ほかのセッション：${parts.join('、')}${more}`
}

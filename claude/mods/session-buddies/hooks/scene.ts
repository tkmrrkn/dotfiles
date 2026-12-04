import type { Activity, Peer, Status, View } from '../types'
import { SLEEP_AFTER, SLEEPY_AFTER } from './sessions'

// 名前を何文字で切るか
const NAME_MAX = 12

// 色はテーマに合わせる：地はモノクロ、キャラクターは落ち着いたオレンジ、「！」はテーマの警告色
const STYLE = `
.bg{fill:#eceef0}
.name{font:500 14px sans-serif;fill:#686c72;text-anchor:middle}
.more{font:500 16px sans-serif;fill:#686c72;text-anchor:middle}
.here{font-weight:700;fill:#3a6ea5}
.body{fill:#c9774f}
.eye{fill:#1d1f22}
.mark{fill:#d9822b}
.z{font:600 15px sans-serif;fill:#9a9da2}
.track{fill:#d4d6d9}
.fill{fill:#3a6ea5}
.hot{fill:#d9822b}
.pct{font:500 11px sans-serif;fill:#686c72}
.wait{font:600 12px sans-serif;fill:#d9822b;text-anchor:middle}
.check{fill:#3a6ea5}
.screen{fill:#3a3c40}
.prompt{fill:#d4d6d9}
.paper{fill:#f7f8f9}
.ink{fill:#a9acb1}
.bubble{fill:#d4d6d9}
.kbd{fill:#a9acb1}
.key{fill:#d4d6d9}
.block{fill:#8a9bb0}
.tool{fill:#686c72}
.lens{fill:none;stroke:#686c72;stroke-width:3}
.handle{fill:#686c72}
.startled{fill:#9a9da2}
@media (prefers-color-scheme: dark){
.bg{fill:#141516}
.name{fill:#9a9da2}
.more{fill:#9a9da2}
.here{fill:#7aa5d6}
.body{fill:#b8704d}
.eye{fill:#141516}
.z{fill:#6f7277}
.track{fill:#2e3033}
.fill{fill:#7aa5d6}
.hot{fill:#d9822b}
.pct{fill:#9a9da2}
.check{fill:#7aa5d6}
.screen{fill:#0f1011}
.prompt{fill:#9a9da2}
.paper{fill:#d4d6d9}
.ink{fill:#686c72}
.bubble{fill:#3a3c40}
.kbd{fill:#45474b}
.key{fill:#5c5f63}
.block{fill:#5a6b80}
.tool{fill:#9a9da2}
.lens{stroke:#9a9da2}
.handle{fill:#9a9da2}
.startled{fill:#6f7277}
}
.breathe{animation:breathe 4.5s ease-in-out infinite}
.bob{animation:bob 2.6s ease-in-out infinite}
.wave{transform-box:fill-box;transform-origin:50% 100%;animation:wave 1.8s ease-in-out infinite}
.blink{transform-box:fill-box;transform-origin:50% 50%;animation:blink 6s linear infinite}
.drift{animation:drift 4s ease-out infinite}
.hop{animation:hop 3.2s ease-in-out infinite}
.think{animation:think 12s linear infinite}
.search{animation:search 12s linear infinite}
.dot{animation:dot 1.5s ease-in-out infinite}
.scan{animation:scan 3s ease-in-out infinite}
.jump{animation:jump 0.9s ease-in-out infinite}
.tap{animation:tap 1.2s ease-in-out infinite}
.hammer{transform-box:fill-box;transform-origin:0% 100%;animation:hammer 0.8s ease-in-out infinite}
.drop{animation:drop 2.4s ease-in infinite}
.nod{transform-box:fill-box;transform-origin:50% 100%;animation:nod 5s ease-in-out infinite}
.cursor{animation:cursor 1s steps(1) infinite}
.line{animation:line 3s steps(1) infinite}
.mini{animation:bob 1.6s ease-in-out infinite}
.tick{animation:tick 4s steps(1) infinite}
.armsDown{animation:armsDown 0.9s steps(1) infinite}
.armsUp{animation:armsUp 0.9s steps(1) infinite}
.startle{animation:startle 4s ease-out infinite}
@keyframes breathe{0%,100%{transform:translateY(0)}50%{transform:translateY(2px)}}
@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes wave{0%,100%{transform:rotate(-10deg)}50%{transform:rotate(14deg)}}
@keyframes blink{0%,95%,100%{transform:scaleY(1)}97%{transform:scaleY(0.1)}}
@keyframes hop{0%,70%,100%{transform:translateY(0)}80%{transform:translateY(-6px)}90%{transform:translateY(0)}}
@keyframes think{0%,49.9%{opacity:1}50%,100%{opacity:0}}
@keyframes search{0%,49.9%{opacity:0}50%,100%{opacity:1}}
@keyframes dot{0%,100%{opacity:0.2}40%{opacity:1}}
@keyframes scan{0%,100%{transform:translateX(-4px)}50%{transform:translateX(4px)}}
@keyframes jump{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
@keyframes armsDown{0%{opacity:1}50%{opacity:0}}
@keyframes armsUp{0%{opacity:0}50%{opacity:1}}
@keyframes tap{0%,100%{transform:translateY(0)}50%{transform:translateY(4px)}}
@keyframes hammer{0%,100%{transform:rotate(-30deg)}50%{transform:rotate(10deg)}}
@keyframes drop{0%{transform:translateY(-18px);opacity:0}20%{opacity:1}45%,100%{transform:translateY(0);opacity:1}}
@keyframes nod{0%,60%,100%{transform:rotate(0)}75%{transform:rotate(-4deg)}}
@keyframes cursor{0%{opacity:1}50%{opacity:0}}
@keyframes line{0%{opacity:0}30%,100%{opacity:1}}
@keyframes tick{0%{opacity:0}25%,100%{opacity:1}}
@keyframes startle{0%,12%,100%{transform:translate(0,0)}2%{transform:translate(-2px,-4px)}4%{transform:translate(2px,-4px)}6%{transform:translate(-2px,-2px)}8%{transform:translate(1px,0)}}
@keyframes drift{0%{transform:translate(0,0);opacity:0}30%{opacity:1}100%{transform:translate(6px,-14px);opacity:0}}
`

const LABEL: Record<Status, string> = { waiting: '返事待ち', working: '作業中', idle: '完了' }

const DOING: Record<Activity, string> = {
  think: '考え中',
  search: '調べ中',
  implement: '実装中',
  run: 'コマンド実行中',
  build: '構築中',
  test: 'テスト中',
  delegate: '手分け中',
  plan: '計画中',
}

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

// 状態を知らせる記号は Material Design のアイコン（Material Icons、Apache License 2.0）を使い、
// どの姿でも体の左の同じ位置に出す。パスは 24×24 の座標
const ICONS = {
  check: '<path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>',
  priority: '<circle cx="12" cy="19" r="2"/><path d="M10 3h4v12h-4z"/>',
  question:
    '<path d="M11.07 12.85c.77-1.39 2.25-2.21 3.11-3.44.91-1.29.4-3.7-2.18-3.7-1.69 0-2.52 1.28-2.87 2.34L6.54 6.96C7.25 4.83 9.18 3 11.99 3c2.35 0 3.96 1.07 4.78 2.41.7 1.15 1.11 3.3.03 4.9-1.2 1.77-2.35 2.31-2.97 3.45-.25.46-.35.76-.35 2.24h-2.89c-.01-.78-.13-2.05.48-3.15zM14 20c0 1.1-.9 2-2 2s-2-.9-2-2 .9-2 2-2 2 .9 2 2z"/>',
} as const

// 記号の中心の位置と大きさ（24 の座標を何倍にするか）
const ICON_X = -16
const ICON_Y = 14
const ICON_SCALE = 1.25

function icon(className: string, name: keyof typeof ICONS): string {
  const half = 12 * ICON_SCALE

  return `<g class="${className}" transform="translate(${ICON_X - half},${ICON_Y - half}) scale(${ICON_SCALE})">${ICONS[name]}</g>`
}

// 返事待ち：起きて手を振り、体の左に記号（質問への答えを待っているなら「？」、承認などなら「！」）とその下に待たせている時間
function waiting(offset: number, waited: number | undefined, question: boolean): string {
  const time = waited === undefined ? '' : `<text class="wait" x="${ICON_X}" y="44">${formatWaited(waited)}</text>`

  return [
    `<g class="bob" ${delay(offset)}>`,
    icon('mark', question ? 'question' : 'priority'),
    time,
    body(),
    openEyes(offset),
    '<rect class="body" x="0" y="20" width="10" height="10"/>',
    `<rect class="body wave" x="70" y="0" width="10" height="20" ${delay(offset)}/>`,
    '</g>',
  ].join('')
}

// 考える：片手をあごに当てて上を見る。右上の吹き出しの「…」が順に点滅する
function thinking(offset: number): string {
  return [
    body(),
    '<rect class="eye" x="23" y="8" width="9" height="9"/>',
    '<rect class="eye" x="53" y="8" width="9" height="9"/>',
    '<rect class="body" x="0" y="20" width="10" height="10"/>',
    '<rect class="body" x="70" y="16" width="8" height="16"/>',
    '<rect class="bubble" x="76" y="-4" width="4" height="4"/>',
    '<rect class="bubble" x="80" y="-16" width="24" height="12" rx="4"/>',
    ...[0, 1, 2].map(i => `<rect class="eye dot" x="${84 + i * 6}" y="-12" width="3" height="3" ${delay(offset + 1.5 - i * 0.3)}/>`),
  ].join('')
}

// 調べる：虫めがねを持って左右を見回す
function searching(offset: number): string {
  return [
    body(),
    `<g class="scan" ${delay(offset)}>`,
    '<rect class="eye" x="20" y="10" width="10" height="10"/>',
    '<rect class="eye" x="50" y="10" width="10" height="10"/>',
    '</g>',
    '<rect class="body" x="0" y="20" width="10" height="10"/>',
    `<g class="scan" ${delay(offset)}>`,
    '<rect class="body" x="70" y="20" width="10" height="10"/>',
    '<rect class="handle" x="78" y="12" width="4" height="10"/>',
    '<circle class="lens" cx="82" cy="4" r="8"/>',
    '</g>',
  ].join('')
}

// 実装する：キーボードを打つ
function implementing(offset: number): string {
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

// 構築する（ビルドのコマンド）：横にブロックを積み、金づちでとんとん打つ。いちばん上のブロックが落ちてくる
function building(offset: number): string {
  return [
    body(),
    '<rect class="eye" x="24" y="10" width="10" height="10"/>',
    '<rect class="eye" x="54" y="10" width="10" height="10"/>',
    '<rect class="body" x="0" y="20" width="10" height="10"/>',
    '<rect class="block" x="82" y="44" width="16" height="11"/>',
    '<rect class="block" x="82" y="32" width="16" height="11"/>',
    `<rect class="block drop" x="82" y="20" width="16" height="11" ${delay(offset)}/>`,
    `<g class="hammer" ${delay(offset)}>`,
    '<rect class="body" x="70" y="18" width="10" height="10"/>',
    '<rect class="tool" x="78" y="6" width="3" height="16"/>',
    '<rect class="tool" x="74" y="2" width="12" height="6"/>',
    '</g>',
  ].join('')
}

// テストを走らせる：両手を上げ下げしながら跳ぶ（運動）
function testing(offset: number): string {
  return [
    `<g class="jump" ${delay(offset)}>`,
    body(),
    openEyes(offset),
    `<g class="armsDown" ${delay(offset)}><rect class="body" x="0" y="20" width="10" height="10"/><rect class="body" x="70" y="20" width="10" height="10"/></g>`,
    `<g class="armsUp" ${delay(offset)}><rect class="body" x="0" y="-8" width="10" height="20"/><rect class="body" x="70" y="-8" width="10" height="20"/></g>`,
    '</g>',
  ].join('')
}

// コマンド実行：右の小さなターミナルを見る。出力の行が順に出て、カーソルが点滅する
function running(offset: number): string {
  return [
    body(),
    '<rect class="eye" x="24" y="10" width="10" height="10"/>',
    '<rect class="eye" x="54" y="10" width="10" height="10"/>',
    '<rect class="body" x="0" y="20" width="10" height="10"/>',
    '<rect class="body" x="70" y="24" width="10" height="8"/>',
    '<rect class="screen" x="80" y="4" width="26" height="28" rx="2"/>',
    '<rect class="prompt" x="83" y="8" width="3" height="3"/><rect class="prompt" x="86" y="11" width="3" height="3"/><rect class="prompt" x="83" y="14" width="3" height="3"/>',
    `<rect class="prompt line" x="91" y="11" width="12" height="2" ${delay(offset)}/>`,
    `<rect class="prompt line" x="83" y="19" width="18" height="2" ${delay(offset + 1)}/>`,
    `<rect class="prompt cursor" x="83" y="25" width="6" height="3" ${delay(offset)}/>`,
  ].join('')
}

// 小さな Clawd（手分けして働く仲間）
function mini(x: number, offset: number): string {
  return [
    `<g transform="translate(${x},37) scale(0.3)"><g class="mini" ${delay(offset)}>`,
    body(),
    '<rect class="eye" x="20" y="10" width="10" height="10"/><rect class="eye" x="50" y="10" width="10" height="10"/>',
    '</g></g>',
  ].join('')
}

// 手分けする：小さな Clawd たちに手を振って指示を出す
function delegating(offset: number): string {
  return [
    body(),
    openEyes(offset),
    '<rect class="body" x="0" y="20" width="10" height="10"/>',
    `<rect class="body wave" x="70" y="0" width="10" height="20" ${delay(offset)}/>`,
    mini(-30, offset),
    mini(84, offset + 0.8),
  ].join('')
}

// 計画する：クリップボードを持ち、チェックが順に付いていく
function planning(offset: number): string {
  const rows = [10, 18, 26].map((y, i) =>
    [
      `<rect class="ink" x="87" y="${y + 2}" width="7" height="2"/>`,
      `<g class="check tick" transform="translate(77,${y - 1}) scale(0.32)" ${delay(offset + 4 - i * 1.2)}>${ICONS.check}</g>`,
    ].join(''),
  )

  return [
    body(),
    '<rect class="eye" x="24" y="12" width="10" height="10"/>',
    '<rect class="eye" x="54" y="12" width="10" height="10"/>',
    '<rect class="body" x="0" y="20" width="10" height="10"/>',
    '<rect class="ink" x="73" y="4" width="26" height="32" rx="2"/>',
    '<rect class="paper" x="75" y="7" width="22" height="27"/>',
    '<rect class="screen" x="82" y="2" width="8" height="4"/>',
    ...rows,
    '<rect class="body" x="68" y="26" width="10" height="8"/>',
  ].join('')
}

// 作業中：今していることの姿。分からない（古い版の記録）ときは「考える」と「調べる」を6秒ずつ交互にする
function working(offset: number, activity: Activity | undefined): string {
  switch (activity) {
    case 'think':
      return thinking(offset)
    case 'search':
      return searching(offset)
    case 'implement':
      return implementing(offset)
    case 'run':
      return running(offset)
    case 'build':
      return building(offset)
    case 'delegate':
      return delegating(offset)
    case 'plan':
      return planning(offset)
    case 'test':
      return testing(offset)
    default:
      return [
        `<g class="think" ${delay(offset)}>${thinking(offset)}</g>`,
        `<g class="search" ${delay(offset)}>${searching(offset)}</g>`,
      ].join('')
  }
}

// 眠い：まぶたが半分下がり、ときどきこっくりする
function sleepy(offset: number): string {
  return [
    `<g class="nod" ${delay(offset)}>`,
    body(),
    '<rect class="eye" x="20" y="15" width="10" height="5"/>',
    '<rect class="eye" x="50" y="15" width="10" height="5"/>',
    '<rect class="body" x="0" y="20" width="10" height="10"/>',
    '<rect class="body" x="70" y="20" width="10" height="10"/>',
    '</g>',
  ].join('')
}

// 起こされた：眠くなってから開かれたので、目を丸くして手を広げ、ときどきびくっとする。頭の上に驚きの線
function woken(offset: number): string {
  return [
    `<g class="startle" ${delay(offset)}>`,
    body(),
    '<rect class="eye" x="20" y="6" width="10" height="14"/>',
    '<rect class="eye" x="50" y="6" width="10" height="14"/>',
    '<rect class="body" x="0" y="10" width="10" height="10"/>',
    '<rect class="body" x="70" y="10" width="10" height="10"/>',
    '</g>',
    '<rect class="startled" x="38" y="-16" width="4" height="10"/>',
    '<rect class="startled" x="20" y="-12" width="4" height="8" transform="rotate(-30 22 -8)"/>',
    '<rect class="startled" x="56" y="-12" width="4" height="8" transform="rotate(30 58 -8)"/>',
  ].join('')
}

// 開いて見ていない完了のセッションは、眠いときや眠っているあいだも左に「✓」を出しておく
function unseenMark(): string {
  return icon('check', 'check')
}

// 眠る：目を閉じてゆっくり呼吸する（処理が終わって長く動きがないときと、ほかにだれもいないときの1匹）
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

// にっこり閉じた目（「^」の形）
function smileEyes(): string {
  return [20, 50]
    .map(x => `<rect class="eye" x="${x}" y="15" width="3" height="4"/><rect class="eye" x="${x + 3}" y="11" width="4" height="4"/><rect class="eye" x="${x + 7}" y="15" width="3" height="4"/>`)
    .join('')
}

// 完了：にっこりして両手を上げ、ときどき小さく跳ねる。左に青い「✓」
function done(offset: number): string {
  return [
    `<g class="hop" ${delay(offset)}>`,
    body(),
    smileEyes(),
    '<rect class="body" x="0" y="0" width="10" height="20"/>',
    '<rect class="body" x="70" y="0" width="10" height="20"/>',
    '</g>',
    icon('check', 'check'),
  ].join('')
}

// 普段の表情：目を開けて手を下ろし、ゆっくり呼吸する（完了したあと、開いて見たセッション）
function rest(offset: number): string {
  return [
    `<g class="breathe" ${delay(offset)}>`,
    body(),
    openEyes(offset),
    '<rect class="body" x="0" y="20" width="10" height="10"/>',
    '<rect class="body" x="70" y="20" width="10" height="10"/>',
    '</g>',
  ].join('')
}

function character(status: Status, offset: number, waited?: number, isPlaceholder = false, seen = false, idleFor = 0, activity?: Activity, question = false, isWoken = false): string {
  if (status === 'waiting') {
    return waiting(offset, waited, question)
  }

  if (status === 'working') {
    return working(offset, activity)
  }

  // ほかにだれもいないときの名前なしの1匹だけは眠らせる
  if (isPlaceholder) {
    return idle(offset)
  }

  // 眠くなってから開かれたら、何かするまで起こされた姿でいる
  if (isWoken) {
    return woken(offset)
  }

  // 処理が終わってから動きがないと、眠くなり、さらにたつと眠る
  if (idleFor >= SLEEP_AFTER) {
    return idle(offset) + (seen ? '' : unseenMark())
  }

  if (idleFor >= SLEEPY_AFTER) {
    return sleepy(offset) + (seen ? '' : unseenMark())
  }

  return seen ? rest(offset) : done(offset)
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

  return `<g transform="translate(${x},${y})">${character(status, offset, peer?.waited, peer === null, peer?.seen === true, peer?.idle ?? 0, peer?.activity, peer?.question === true, peer?.woken === true)}${name}</g>`
}

// 帯に描く Clawd の倍率（背景に描いていたときの大きさが 1）。数が増えても大きさは変えない
export const BAND_SCALE = 0.75

// 1匹の中心（体の真ん中）と、「！」や「z」まで含めた左右のはみ出し（倍率をかける前）
const CENTER = 40
const REACH = 70

// 1匹が帯の中で取る幅と、隣とのすきまの最小（画面のピクセルで）
const WIDTH = Math.round(2 * REACH * BAND_SCALE)
const MIN_GAP = 10

// 「+N」が取る幅
const MORE = 40

// 帯の高さ。上はアニメーションの「z」や揺れがはみ出す分、下は名前の2行目の分
const TOP_PAD = 20
const BAND_HEIGHT = Math.round((TOP_PAD + 125) * BAND_SCALE)

// count 匹（入りきらない分があれば「+N」も1つとして）並べるのに要る帯の最小の幅。
// total は並べたい数、extra は最初から「+N」にまわっている数
export function bandLayouts(total: number, extra: number): { count: number; min: number }[] {
  const layouts: { count: number; min: number }[] = []

  for (let count = 1; count <= total; count++) {
    const more = count < total || extra > 0 ? 1 : 0
    layouts.push({ count, min: count * WIDTH + more * MORE + (count + more + 1) * MIN_GAP })
  }

  return layouts
}

function clawd(inner: string): string {
  const dx = WIDTH / 2 - CENTER * BAND_SCALE

  return `<g transform="translate(${dx},${TOP_PAD * BAND_SCALE}) scale(${BAND_SCALE})">${inner}</g>`
}

function moreText(hidden: number): string {
  return `<text class="more" x="${MORE / 2}" y="${Math.round((TOP_PAD + 35) * BAND_SCALE)}">+${hidden}</text>`
}

function piece(width: number, inner: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${BAND_HEIGHT}" overflow="visible"><style>${STYLE}</style>${inner}</svg>`
}

// 帯に並べる1つ分：Clawd 1匹か「+N」。key はアプリが描き直しのときに見分けるための名前
export type BandPart = { key: string; svg: string; width: number; alt: string }

// 入力欄の上の帯に並べるものを作る。左からこのセッション、ほかのセッションを
// 返事待ち → 作業中 → 完了の順に並べる。空いた幅をすきまに均等に分けるのはアプリの
// レイアウト（space-evenly）に任せ、ここでは帯の幅 width（ピクセル）に何匹入るかだけ決める。
// すきまが MIN_GAP を切るほど多ければ、入りきらない分を大きさを変えずに右端の「+N」にまわす。
// どちらもないときは、名前なしの1匹を眠らせる
export function buildBand(view: View, width: number): { parts: BandPart[]; height: number } {
  const items: BandPart[] = []
  const mine = view.self

  if (mine !== undefined) {
    items.push({ key: `me-${mine.id}`, svg: piece(WIDTH, clawd(slot(mine, 0, 0, 0.3, mine.status, true))), width: WIDTH, alt: `このセッション：${describe(mine)}` })
  }

  view.shown.forEach((peer, i) => {
    items.push({ key: peer.id, svg: piece(WIDTH, clawd(slot(peer, 0, 0, i * 0.7, peer.status))), width: WIDTH, alt: describe(peer) })
  })

  if (items.length === 0) {
    items.push({ key: 'nobody', svg: piece(WIDTH, clawd(slot(null, 0, 0, 0, 'idle'))), width: WIDTH, alt: 'ほかのセッションはありません' })
  }

  const fits = bandLayouts(items.length, view.extra).filter(layout => layout.min <= width)
  const count = fits.at(-1)?.count ?? 1
  const hidden = items.length - count + view.extra
  const parts = items.slice(0, count)

  if (hidden > 0) {
    parts.push({ key: 'more', svg: piece(MORE, moreText(hidden)), width: MORE, alt: `ほか${hidden}件` })
  }

  return { parts, height: BAND_HEIGHT }
}

// 背景の SVG を作る。キャラクターは帯に移したので、テーマの地の色だけを塗る
export function buildScene(): string {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">',
    `<style>${STYLE}</style>`,
    '<rect class="bg" x="0" y="0" width="100%" height="100%"/>',
    '</svg>',
  ].join('')
}

function describe(peer: Peer): string {
  const waited = peer.waited === undefined ? '' : ` ${formatWaited(peer.waited)}`
  const context = peer.context === undefined ? '' : `（コンテキスト${Math.round(peer.context)}%）`

  const doing = peer.activity !== undefined ? `（${DOING[peer.activity]}）` : peer.question === true ? '（質問中）' : ''

  return `${peer.name}：${LABEL[peer.status]}${doing}${waited}${context}`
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

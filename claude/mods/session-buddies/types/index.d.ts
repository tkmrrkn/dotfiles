// セッションの状態：返事待ち／作業中／待機
export type Status = 'waiting' | 'working' | 'idle'

// 作業中に何をしているか：考える／調べる／実装する／コマンド実行／構築する／テストを走らせる／手分けする／計画する
export type Activity = 'think' | 'search' | 'implement' | 'run' | 'build' | 'test' | 'delegate' | 'plan'

// 共通の保存場所に、各セッションが書き込む記録
// context はコンテキストの使用量（%）、since は今の状態になった時刻、seen は処理が終わったあと
// そのセッションを開いて見たか。古い版が書いた記録には無い
// activity は作業中に何をしているか、question は返事待ちのうち質問に答えてもらうのを待っているか
export type SessionRecord = { name: string; status: Status; seenAt: number; context?: number; since?: number; seen?: boolean; activity?: Activity; question?: boolean }

// 帯に並べる1匹分。waited は返事を待たせている分数（返事待ちのときだけ）、
// seen は、処理が終わったあとに開いて見たか（完了のときだけ）
// idle は、処理が終わってからの分数（完了のときだけ）
// activity は作業中に何をしているか（作業中のときだけ）、question は質問への答えを待っているか（返事待ちのときだけ）
// woken は、眠くなってから開いたので起こされたところか（このセッション自身と見本のときだけ）
export type Peer = { id: string; name: string; status: Status; context?: number; waited?: number; seen?: boolean; idle?: number; activity?: Activity; question?: boolean; woken?: boolean }

// 帯に描くもの：並べるほかのセッション、あふれた数、このセッション自身（古い版が保存した値には無い）
export type View = { shown: Peer[]; extra: number; self?: Peer }

declare module 'claude-code' {
  interface PluginState {
    'session-buddies': { view: View }
  }
}

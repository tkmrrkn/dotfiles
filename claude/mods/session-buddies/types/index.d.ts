// セッションの状態：返事待ち／作業中／待機
export type Status = 'waiting' | 'working' | 'idle'

// 共通の保存場所に、各セッションが書き込む記録
// context はコンテキストの使用量（%）、since は今の状態になった時刻。古い版が書いた記録には無い
export type SessionRecord = { name: string; status: Status; seenAt: number; context?: number; since?: number }

// 背景に並べる1匹分。waited は返事を待たせている分数（返事待ちのときだけ）
export type Peer = { id: string; name: string; status: Status; context?: number; waited?: number }

// 背景に描くもの：並べるほかのセッション、あふれた数、このセッション自身（古い版が保存した値には無い）
export type View = { shown: Peer[]; extra: number; self?: Peer }

declare module 'claude-code' {
  interface PluginState {
    'session-buddies': { view: View }
  }
}

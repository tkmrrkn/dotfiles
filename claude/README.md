# Claude Code の設定

`link.ps1` / `link.sh` で `~/.claude` 配下に symlink を張る。

- `CLAUDE.md` … 全プロジェクト共通のルール。`[rule-id]` で名指しできる。
- `skills/` … skill 単位でリンクする。`~/.claude/skills` は claude.ai 同期分（`synced/`）の置き場でもあるため、フォルダごと差し替えない。
- `statusline-command.sh` … ステータスライン。
- `mods/` … デスクトップアプリ用の mod（見た目や動きを変えるプラグイン）。フォルダ自体をプラグインの入手先（marketplace `dotfiles-mods`）として登録するので、symlink は張らない。インストール後もこのフォルダから直接読み込まれ、直したら `/reload-plugins` で反映される。
  - `mods/session-buddies/` … モノクロに青とオレンジを差した落ち着いたテーマ。入力欄の上の帯に並ぶ Clawd（Claude のキャラクター）が、各セッションの状態（作業中／返事待ち／完了）と、コンテキストの使用量、返事を待たせている時間を教えてくれる。`/buddies-preview` で最大数並んだ見本を60秒間出せる。

## settings.json は管理対象外

`~/.claude/settings.json` はマシンごとの実ファイルとして持ち、このリポジトリには置かない。
業務PCの設定には社内 Git ホストの marketplace URL と業務用パスが入り、公開リポジトリに
出せないため。user レベルには `settings.local.json` のような分離先が無い。

## 新しいマシンでの手順

`link.ps1` / `link.sh` を実行したあと、mod をインストールする（`settings.json` に登録が書き込まれる）。

```powershell
claude plugin marketplace add "$HOME\dotfiles\claude\mods"
claude plugin install session-buddies@dotfiles-mods --scope user
```

続けて、`~/.claude/settings.json` に以下を手で足す。

```json
{
  "statusLine": {
    "type": "command",
    "command": "bash ~/.claude/statusline-command.sh"
  }
}
```

import type { ClientModule } from 'claude-code'

// このセッションの帯に置く、見えない部品。ウィンドウにフォーカスがある（＝このセッションを
// 開いて見ている）ときに、そのことを hooks に知らせる。status が変わるたびと、フォーカスが
// 変わるたびに呼び直されるので、処理が終わった時点で見ていれば、その場で知らせる
const Seen: ClientModule<{ status: string }> = (props, surface) => {
  if (surface.isWindowFocused) {
    surface.post({ focused: true, status: props.status })
  }

  return surface.elements.Box({})
}

export default Seen

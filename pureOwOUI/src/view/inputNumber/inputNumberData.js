// 计数器页的演示状态
export default {
  count: 3,

  setCount(next) {
    this.count = next
    m.redraw()
  }
}

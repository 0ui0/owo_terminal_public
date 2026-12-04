// 滑块页的演示状态
export default {
  first: 40,
  second: 70,

  setFirst(next) {
    this.first = Math.round(next)
    m.redraw()
  },

  setSecond(next) {
    this.second = Math.round(next)
    m.redraw()
  }
}

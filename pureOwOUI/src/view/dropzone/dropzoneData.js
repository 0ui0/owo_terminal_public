// 投递区页的演示状态
export default {
  files: [],

  setFiles(list) {
    this.files = list.map(file => file.name)
    m.redraw()
  }
}

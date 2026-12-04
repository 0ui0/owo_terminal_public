// 勾选框演示页的交互状态
export default {
  sizes: {
    small: true,
    medium: true,
    large: false
  },

  colors: {
    main: true,
    red: false,
    orange: true,
    yellow: false,
    green: true,
    cyan: false,
    blue: true,
    purple: false,
    gray: true,
    white: false,
    black: false
  },

  toggle(groupName, key) {
    this[groupName][key] = !this[groupName][key]
    m.redraw()
  }
}

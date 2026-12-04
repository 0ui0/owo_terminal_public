// 颜色对象模块
// 入参：合法 CSS 颜色值（#rgb / #rrggbb / rgb(r,g,b) / hsl(h,s%,l%)）
// 出参：颜色对象；程序里一路传对象，只有输出时才调 toHsl / toRgb / toHex

const newColor = function (cssValue) {
  const color = {
    // ---- 字段 ----
    hue: 0,
    s: 0,
    l: 0,
    opacity: 1,

    // ---- 构造方法自己 ----
    newColor,

    // ---- 内部方法 ----
    round(value) {
      return Math.round(value * 100) / 100
    },

    fromRgb(red, green, blue) {
      const r = red / 255
      const g = green / 255
      const b = blue / 255
      const max = Math.max(r, g, b)
      const min = Math.min(r, g, b)
      const delta = max - min
      const lightness = (max + min) / 2

      this.opacity = 1
      this.l = lightness * 100

      if (delta === 0) {
        this.hue = 0
        this.s = 0
        return this
      }

      this.s = (delta / (1 - Math.abs(2 * lightness - 1))) * 100
      this.hue = max === r
        ? 60 * (((g - b) / delta) % 6)
        : max === g
          ? 60 * ((b - r) / delta + 2)
          : 60 * ((r - g) / delta + 4)
      this.hue = (this.hue + 360) % 360

      return this
    },

    parse(cssValue) {
      const cssText = String(cssValue).trim()

      if (cssText.startsWith("#")) {
        const hex = cssText.replace("#", "")
        const full = hex.length === 3
          ? hex.split("").map(character => character + character).join("")
          : hex

        if (!/^[0-9a-fA-F]{6}$/.test(full)) {
          throw new Error("newColor: 十六进制颜色格式不正确 " + cssValue)
        }

        return this.fromRgb(
          parseInt(full.slice(0, 2), 16),
          parseInt(full.slice(2, 4), 16),
          parseInt(full.slice(4, 6), 16)
        )
      }

      const rgbMatch = /^rgb\(\s*(-?[\d.]+)\s*[, ]\s*(-?[\d.]+)\s*[, ]\s*(-?[\d.]+)\s*\)$/i.exec(cssText)
      if (rgbMatch) {
        return this.fromRgb(Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3]))
      }

      const hslMatch = /^hsl\(\s*(-?[\d.]+)(?:deg)?\s*[, ]\s*([\d.]+)%\s*[, ]\s*([\d.]+)%\s*(?:\/\s*([\d.]+))?\s*\)$/i.exec(cssText)
      if (hslMatch) {
        this.hue = Number(hslMatch[1])
        this.s = Number(hslMatch[2])
        this.l = Number(hslMatch[3])
        this.opacity = hslMatch[4] === undefined ? 1 : Number(hslMatch[4])
        return this
      }

      throw new Error("newColor: 无法识别的颜色 " + cssValue)
    },

    channels() {
      const saturation = this.s / 100
      const lightness = this.l / 100
      const amount = saturation * Math.min(lightness, 1 - lightness)

      return [0, 8, 4].map(offset => {
        const k = (offset + this.hue / 30) % 12
        return lightness - amount * Math.max(-1, Math.min(k - 3, 9 - k, 1))
      })
    },

    // WCAG 相对亮度
    luminance() {
      return this.channels()
        .map(channel => channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
        .reduce((total, channel, index) => total + channel * [0.2126, 0.7152, 0.0722][index], 0)
    },

    contrastTo(other) {
      const first = this.luminance()
      const second = other.luminance()
      return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
    },

    // ---- 对外方法 ----
    // 背景色：就是自己
    back() {
      return this
    },

    // 前景色：同族里能读的那个（不继承透明度）
    front(manualFront = null) {
      // 深色候选：底色鲜艳时往纯黑收，底色灰时保留更多同色味；亮底给中等深灰
      const dark = this.with({
        s: manualFront?.s ?? (this.s > 50 ? this.s * 0.25 : this.s * 0.75),
        l: manualFront?.l ?? (this.l > 80 ? 20 : 12)
      })
      // 亮色候选：暖色相给暖白，冷色相给中性亮灰；中暗底改用中灰
      const light = this.with({
        s: manualFront?.s ?? (this.hue >= 10 && this.hue <= 50 ? 40 : this.s * 0.2),
        l: manualFront?.l ?? (this.l < 25 ? 93 : 62)
      })

      const preferred = this.l > 55 ? dark : light
      const opposite = this.l > 55 ? light : dark
      let chosen = preferred.contrastTo(this) >= opposite.contrastTo(this) ? preferred : opposite

      // 不够清楚就往极端方向推，最多 8 步（阀值 3.0，贴近手调幅度）
      for (let index = 0; index < 8 && chosen.contrastTo(this) < 3; index += 1) {
        chosen = chosen.with({
          l: Math.max(0, Math.min(100, chosen.l + (chosen.l > 50 ? 4 : -4)))
        })
      }

      return chosen.solid()
    },

    // 边框色：同色相、比背景明度差一档，返回纯色；highlight 为真时给聚焦/错误用
    border(highlight = false) {
      if (highlight) {
        return this.with({
          s: Math.min(100, this.s + 8),
          l: this.l > 50 ? Math.max(0, this.l - 28) : Math.min(100, this.l + 28)
        }).solid()
      }

      return this.with({
        l: this.l > 50 ? Math.max(0, this.l - 14) : Math.min(100, this.l + 14)
      }).solid()
    },

    // 阴影色：同色相压暗，返回纯色
    shadow() {
      return this.with({ l: this.l * 0.4 }).solid()
    },

    // 设置透明度：返回带透明度的新颜色
    alpha(value) {
      return this.with({ alpha: value })
    },

    // 剥掉透明度：返回纯色新颜色
    solid() {
      return this.alpha(1)
    },

    // 派生新颜色，未传的字段沿用自身
    with(options = {}) {
      return this.newColor(
        "hsl(" + (options.hue ?? this.hue) + " " + (options.s ?? this.s) + "% " + (options.l ?? this.l) + "% / " + (options.alpha ?? this.opacity) + ")"
      )
    },

    // ---- 格式互转 ----
    toHsl() {
      const body = this.round(this.hue) + " " + this.round(this.s) + "% " + this.round(this.l) + "%"

      return this.opacity >= 1
        ? "hsl(" + body + ")"
        : "hsl(" + body + " / " + this.round(this.opacity) + ")"
    },

    toRgb() {
      const channels = this.channels().map(channel => Math.round(channel * 255))

      return this.opacity >= 1
        ? "rgb(" + channels.join(", ") + ")"
        : "rgba(" + channels.join(", ") + ", " + this.round(this.opacity) + ")"
    },

    toHex() {
      return "#" + this.channels()
        .map(channel => Math.round(channel * 255).toString(16).padStart(2, "0"))
        .join("")
    }
  }

  return color.parse(cssValue)
}

export default newColor

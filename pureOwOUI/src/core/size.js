const BASE = 0.4

const size = {
  base: BASE,

  // getSize(2) → 0.8
  // getSize(2, { unit: "rem" }) → "0.8rem"
  // getSize(2, { base: 0.5 }) → 1
  getSize(value = 1, options = {}) {
    const { base = this.base, unit = null } = options
    const result = base * value
    return unit === null ? result : "" + result + unit
  }
}

export default size
export const getSize = size.getSize.bind(size)

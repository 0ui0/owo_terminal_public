// Rows 分页数据源适配器（与 ScrollBox 解耦，负责单飞拉页、倒序无损重分桶、多实例共享视口保护踢页与拖拽预取）

import scrollBoxData from "./scrollBoxData.js"

const DEFAULT_MAX_CACHED_PAGES = 40

export default ({
  groupIdStr = "",
  getRowsFn = null,
  getRawListFn = null,
  transformFn = null,
  isPlaceholderFn = (item) => Boolean(item && item.isPlaceholder),
  getPageIndexFn = (item) => (item && item.pageIndex !== undefined ? item.pageIndex : -1),
  getItemFlatRangeFn = null,
  maxCachedPagesNum = DEFAULT_MAX_CACHED_PAGES,
  onAfterPullFn = null
}) => {
  const fetchingSet = new Set()
  const failedPagesSet = new Set()
  let loadTimerNum = 0
  let destroyedBool = false
  let lastRawSignatureStr = ""
  let cachedItemsArr = []

  const getItems = () => {
    const rows = getRowsFn ? getRowsFn() : null
    const rawListArr = getRawListFn ? getRawListFn() : []
    const pageKeysStr = rows && rows.pages ? Object.keys(rows.pages).join(",") : ""
    const firstKeyStr = rawListArr.length > 0 ? String(rawListArr[0].uuid || rawListArr[0].id || "") : ""
    const lastKeyStr = rawListArr.length > 0 ? String(rawListArr[rawListArr.length - 1].uuid || rawListArr[rawListArr.length - 1].id || "") : ""
    const signatureStr = `${rawListArr.length}_${firstKeyStr}_${lastKeyStr}_${pageKeysStr}_${rows ? rows.allCount : ""}`

    if (signatureStr === lastRawSignatureStr) {
      return cachedItemsArr
    }
    lastRawSignatureStr = signatureStr
    cachedItemsArr = transformFn ? transformFn(rawListArr) : rawListArr
    return cachedItemsArr
  }

  const clearFailedPages = () => {
    failedPagesSet.clear()
  }

  const resetCache = () => {
    lastRawSignatureStr = ""
    cachedItemsArr = []
    fetchingSet.clear()
    failedPagesSet.clear()
    clearTimeout(loadTimerNum)
    loadTimerNum = 0
  }

  const collectRangePages = (rows, itemsArr, startNum, endNum, protectedSet) => {
    for (const pageNum of fetchingSet) {
      protectedSet.add(pageNum)
    }
    if (!rows || !rows.allCount || endNum < startNum || itemsArr.length === 0) {
      return
    }
    const safeEndNum = Math.min(endNum, itemsArr.length - 1)
    for (let iNum = Math.max(0, startNum); iNum <= safeEndNum; iNum++) {
      const item = itemsArr[iNum]
      if (isPlaceholderFn(item)) {
        continue
      }
      if (getItemFlatRangeFn) {
        const rangeObj = getItemFlatRangeFn(item, iNum)
        const highPageNum = Math.floor((rows.allCount - 1 - rangeObj.firstFlatNum) / rows.limit)
        const lowPageNum = Math.max(0, Math.floor((rows.allCount - 1 - rangeObj.lastFlatNum) / rows.limit))
        for (let pNum = lowPageNum; pNum <= highPageNum; pNum++) {
          protectedSet.add(pNum)
        }
      } else {
        const pageNum = Math.max(0, Math.floor((rows.allCount - 1 - iNum) / rows.limit))
        protectedSet.add(pageNum)
      }
    }
  }

  const evictFarPages = (itemsArr, startNum, endNum) => {
    const rows = getRowsFn ? getRowsFn() : null
    if (!rows || !rows.allCount || fetchingSet.size > 0) {
      return false
    }
    const loadedPagesArr = Object.keys(rows.pages).map(Number)
    if (loadedPagesArr.length <= maxCachedPagesNum) {
      return false
    }

    const protectedSet = new Set([0])
    if (groupIdStr) {
      scrollBoxData.collectProtectedPages(groupIdStr, rows, protectedSet)
    }
    collectRangePages(rows, itemsArr, startNum, endNum, protectedSet)

    const centerIdxNum = Math.max(0, Math.min(itemsArr.length - 1, (startNum + endNum) >> 1))
    const centerItem = itemsArr[centerIdxNum]
    const centerFlatNum = centerItem && getItemFlatRangeFn
      ? getItemFlatRangeFn(centerItem, centerIdxNum).firstFlatNum
      : centerIdxNum
    const centerPageNum = Math.max(0, Math.floor((rows.allCount - 1 - centerFlatNum) / rows.limit))

    const candidatesArr = loadedPagesArr
      .filter((pNum) => !protectedSet.has(pNum))
      .sort((aNum, bNum) => Math.abs(bNum - centerPageNum) - Math.abs(aNum - centerPageNum))

    let remainNum = loadedPagesArr.length
    let evictedBool = false
    for (let iNum = 0; iNum < candidatesArr.length && remainNum > maxCachedPagesNum; iNum++) {
      delete rows.pages[candidatesArr[iNum]]
      remainNum--
      evictedBool = true
    }
    if (evictedBool) {
      lastRawSignatureStr = ""
      if (onAfterPullFn) {
        onAfterPullFn()
      }
    }
    return evictedBool
  }

  const pickNextPageNum = (itemsArr, startNum, endNum) => {
    const rows = getRowsFn ? getRowsFn() : null
    if (destroyedBool || !rows || fetchingSet.size > 0 || itemsArr.length === 0 || endNum < startNum) {
      return -1
    }
    const safeStartNum = Math.max(0, startNum)
    const safeEndNum = Math.min(endNum, itemsArr.length - 1)
    const centerNum = (safeStartNum + safeEndNum) >> 1
    let bestIdxNum = -1
    let bestPageNum = -1

    for (let iNum = safeStartNum; iNum <= safeEndNum; iNum++) {
      const item = itemsArr[iNum]
      if (!isPlaceholderFn(item)) {
        continue
      }
      const pageNum = getPageIndexFn(item)
      if (
        pageNum < 0
        || failedPagesSet.has(pageNum)
        || (Array.isArray(rows.pages[pageNum]) && rows.pages[pageNum].length > 0)
      ) {
        continue
      }
      if (bestIdxNum < 0 || Math.abs(iNum - centerNum) < Math.abs(bestIdxNum - centerNum)) {
        bestIdxNum = iNum
        bestPageNum = pageNum
      }
    }
    return bestPageNum
  }

  const pullPage = async (pageIndexNum) => {
    const rows = getRowsFn ? getRowsFn() : null
    if (destroyedBool || !rows || pageIndexNum < 0 || fetchingSet.has(pageIndexNum)) {
      return false
    }
    const prevAllCountNum = rows.allCount
    fetchingSet.add(pageIndexNum)
    try {
      await rows.pull(pageIndexNum)
      rows.realignPages(prevAllCountNum, pageIndexNum)
      const fetchedArr = rows.pages[pageIndexNum]
      if (!Array.isArray(fetchedArr) || fetchedArr.length === 0) {
        failedPagesSet.add(pageIndexNum)
      }
      lastRawSignatureStr = ""
      if (!destroyedBool && onAfterPullFn) {
        onAfterPullFn()
      }
      return true
    } catch (err) {
      failedPagesSet.add(pageIndexNum)
      console.error("[rowsSource] 分页拉取失败", err)
      return false
    } finally {
      fetchingSet.delete(pageIndexNum)
    }
  }

  const pullLatest = async () => {
    failedPagesSet.clear()
    return pullPage(0)
  }

  const scheduleRangeLoad = (itemsArr, startNum, endNum, canEvictBool = true) => {
    if (destroyedBool) {
      return
    }
    const nextPageNum = pickNextPageNum(itemsArr, startNum, endNum)
    if (nextPageNum < 0) {
      if (canEvictBool && fetchingSet.size === 0) {
        if (evictFarPages(itemsArr, startNum, endNum)) {
          m.redraw()
        }
      }
      return
    }
    clearTimeout(loadTimerNum)
    loadTimerNum = setTimeout(async () => {
      if (destroyedBool) {
        return
      }
      const curItemsArr = getItems()
      const targetPageNum = pickNextPageNum(curItemsArr, startNum, endNum)
      if (targetPageNum < 0) {
        return
      }
      await pullPage(targetPageNum)
      if (!destroyedBool) {
        m.redraw()
      }
    }, 0)
  }

  const prefetchItem = async (item) => {
    if (!item || !isPlaceholderFn(item)) {
      return
    }
    const pageNum = getPageIndexFn(item)
    if (pageNum < 0 || fetchingSet.has(pageNum) || failedPagesSet.has(pageNum)) {
      return
    }
    await pullPage(pageNum)
    if (!destroyedBool) {
      m.redraw()
    }
  }

  const destroy = () => {
    destroyedBool = true
    clearTimeout(loadTimerNum)
    loadTimerNum = 0
    fetchingSet.clear()
    failedPagesSet.clear()
  }

  return {
    getItems,
    clearFailedPages,
    resetCache,
    collectRangePages,
    evictFarPages,
    pullPage,
    pullLatest,
    scheduleRangeLoad,
    prefetchItem,
    destroy,
    isFetching: () => fetchingSet.size > 0
  }
}

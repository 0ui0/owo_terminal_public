// 对讲机统一下载管理器（有限状态机 + 单协程顺序队列 + 版本号快照同步）
// 任务状态机：queued -> running -> completed | failed | canceled

const PROGRESS_THROTTLE_MS = 150

export const createDownloadManager = ({ onStateChange } = {}) => {
  const tasksArr = []
  const batchIdsSet = new Set()
  let revisionNum = 0
  let isRunnerActiveBool = false
  let activeTaskIdStr = ""
  let activeAbortCtrl = null
  let throttleTimerNum = 0
  let lastEmitAtNum = 0

  const buildTaskSnapshot = (taskObj) => ({
    id: taskObj.id,
    key: taskObj.key,
    kind: taskObj.kind,
    targetId: taskObj.targetId,
    name: taskObj.name,
    sizeDesc: taskObj.sizeDesc || "",
    status: taskObj.status,
    stage: taskObj.stage,
    percent: taskObj.percent,
    receivedBytes: taskObj.receivedBytes || 0,
    totalBytes: taskObj.totalBytes || 0,
    message: taskObj.message || "",
    error: taskObj.error || "",
    createdAt: taskObj.createdAt,
    updatedAt: taskObj.updatedAt
  })

  const getSnapshot = () => {
    let activeCountNum = 0
    let runningCountNum = 0
    let completedCountNum = 0
    let failedCountNum = 0
    let canceledCountNum = 0
    let finishedCountNum = 0

    for (const taskObj of tasksArr) {
      if (taskObj.status === "queued") {
        activeCountNum++
      } else if (taskObj.status === "running") {
        activeCountNum++
        runningCountNum++
      } else if (taskObj.status === "completed") {
        completedCountNum++
        finishedCountNum++
      } else if (taskObj.status === "failed") {
        failedCountNum++
        finishedCountNum++
      } else if (taskObj.status === "canceled") {
        canceledCountNum++
        finishedCountNum++
      }
    }

    // 计算当前批次的总进度（使多任务一键配置时进度环从 0% 平滑走到 100%）
    let overallPercentNum = 0
    const batchTasksArr = tasksArr.filter((t) => batchIdsSet.has(t.id) && t.status !== "canceled")
    if (batchTasksArr.length > 0) {
      let sumPctNum = 0
      for (const taskObj of batchTasksArr) {
        if (taskObj.status === "completed") {
          sumPctNum += 100
        } else if (taskObj.status === "running") {
          sumPctNum += Math.max(0, Math.min(99, Number(taskObj.percent) || 0))
        }
      }
      overallPercentNum = Math.round(sumPctNum / batchTasksArr.length)
    } else if (tasksArr.length > 0 && activeCountNum === 0 && completedCountNum > 0 && failedCountNum === 0) {
      overallPercentNum = 100
    }

    return {
      revision: revisionNum,
      activeCount: activeCountNum,
      runningCount: runningCountNum,
      completedCount: completedCountNum,
      failedCount: failedCountNum,
      canceledCount: canceledCountNum,
      finishedCount: finishedCountNum,
      totalCount: tasksArr.length,
      runningTaskId: activeTaskIdStr,
      overallPercent: overallPercentNum,
      hasRunning: activeCountNum > 0,
      hasError: failedCountNum > 0,
      tasks: tasksArr.map(buildTaskSnapshot)
    }
  }

  const emitNow = () => {
    clearTimeout(throttleTimerNum)
    throttleTimerNum = 0
    revisionNum++
    lastEmitAtNum = Date.now()
    if (typeof onStateChange === "function") {
      onStateChange(getSnapshot())
    }
  }

  const emitProgressThrottled = () => {
    const elapsedNum = Date.now() - lastEmitAtNum
    if (elapsedNum >= PROGRESS_THROTTLE_MS) {
      emitNow()
      return
    }
    if (!throttleTimerNum) {
      throttleTimerNum = setTimeout(() => {
        emitNow()
      }, PROGRESS_THROTTLE_MS - elapsedNum)
    }
  }

  const runQueue = async () => {
    if (isRunnerActiveBool) {
      return
    }
    isRunnerActiveBool = true
    try {
      while (true) {
        const nextTaskObj = tasksArr.find((t) => t.status === "queued")
        if (!nextTaskObj) {
          break
        }
        const abortCtrl = new AbortController()
        activeTaskIdStr = nextTaskObj.id
        activeAbortCtrl = abortCtrl

        nextTaskObj.status = "running"
        nextTaskObj.stage = "resolving"
        nextTaskObj.percent = Math.max(2, nextTaskObj.percent || 0)
        nextTaskObj.error = ""
        nextTaskObj.message = `正在准备下载 ${nextTaskObj.name}...`
        nextTaskObj.updatedAt = Date.now()
        emitNow()

        try {
          const resultObj = await nextTaskObj.executor({
            signal: abortCtrl.signal,
            meta: nextTaskObj.meta,
            onProgress: (progObj) => {
              if (abortCtrl.signal.aborted || nextTaskObj.status !== "running") {
                return
              }
              nextTaskObj.stage = progObj?.stage || "downloading"
              nextTaskObj.percent = Math.max(0, Math.min(99, Number(progObj?.percent) || 0))
              nextTaskObj.receivedBytes = Number(progObj?.receivedBytes) || nextTaskObj.receivedBytes || 0
              nextTaskObj.totalBytes = Number(progObj?.totalBytes) || nextTaskObj.totalBytes || 0
              if (progObj?.message) {
                nextTaskObj.message = progObj.message
              }
              nextTaskObj.updatedAt = Date.now()
              emitProgressThrottled()
            }
          })

          if (abortCtrl.signal.aborted || nextTaskObj.status === "canceled") {
            nextTaskObj.status = "canceled"
            nextTaskObj.stage = "canceled"
            nextTaskObj.percent = 0
            nextTaskObj.message = "已取消下载"
            nextTaskObj.updatedAt = Date.now()
          } else {
            if (typeof nextTaskObj.onComplete === "function") {
              await nextTaskObj.onComplete(resultObj)
            }
            nextTaskObj.status = "completed"
            nextTaskObj.stage = "done"
            nextTaskObj.percent = 100
            nextTaskObj.error = ""
            nextTaskObj.message = nextTaskObj.doneMessage || `${nextTaskObj.name} 安装完成`
            nextTaskObj.updatedAt = Date.now()
          }
        } catch (err) {
          const isCanceledBool = abortCtrl.signal.aborted
            || err?.name === "AbortError"
            || nextTaskObj.status === "canceled"
          if (!isCanceledBool) {
            console.error(`[IntercomDownload] 任务 ${nextTaskObj.key} 失败:`, err)
          }
          nextTaskObj.status = isCanceledBool ? "canceled" : "failed"
          nextTaskObj.stage = isCanceledBool ? "canceled" : "failed"
          nextTaskObj.percent = 0
          nextTaskObj.error = isCanceledBool ? "" : (err?.message || String(err))
          nextTaskObj.message = isCanceledBool ? "已取消下载" : `下载失败: ${err?.message || String(err)}`
          nextTaskObj.updatedAt = Date.now()
        } finally {
          if (activeAbortCtrl === abortCtrl) {
            activeAbortCtrl = null
            activeTaskIdStr = ""
          }
          emitNow()
        }
      }
    } finally {
      isRunnerActiveBool = false
      activeTaskIdStr = ""
      activeAbortCtrl = null
    }
  }

  // 入队单个任务（按 key 幂等去重：运行中/排队中直接复用，已结束的替换为新任务）
  const enqueue = ({
    kind,
    targetId,
    name,
    sizeDesc = "",
    doneMessage = "",
    meta = {},
    executor,
    onComplete = null
  }) => {
    const keyStr = `${kind}:${targetId}`
    const existingActiveObj = tasksArr.find(
      (t) => t.key === keyStr && (t.status === "queued" || t.status === "running")
    )
    if (existingActiveObj) {
      return {
        enqueued: false,
        reused: true,
        task: buildTaskSnapshot(existingActiveObj)
      }
    }

    // 若当前没有任何活跃任务，则开启新批次
    const hasActiveBool = tasksArr.some((t) => t.status === "queued" || t.status === "running")
    if (!hasActiveBool) {
      batchIdsSet.clear()
    }

    // 移除同 key 的历史已结束条目，保持列表中每个资源唯一一行
    const oldIdxNum = tasksArr.findIndex((t) => t.key === keyStr)
    if (oldIdxNum !== -1) {
      const removedObj = tasksArr.splice(oldIdxNum, 1)[0]
      batchIdsSet.delete(removedObj.id)
    }

    const nowNum = Date.now()
    const taskObj = {
      id: `dl_${nowNum}_${Math.random().toString(36).slice(2, 7)}`,
      key: keyStr,
      kind,
      targetId,
      name,
      sizeDesc,
      doneMessage,
      meta: { ...meta },
      executor,
      onComplete,
      status: "queued",
      stage: "queued",
      percent: 0,
      receivedBytes: 0,
      totalBytes: 0,
      message: "排队等待下载...",
      error: "",
      createdAt: nowNum,
      updatedAt: nowNum
    }

    tasksArr.push(taskObj)
    batchIdsSet.add(taskObj.id)
    emitNow()
    runQueue()

    return {
      enqueued: true,
      reused: false,
      task: buildTaskSnapshot(taskObj)
    }
  }

  const cancelTask = (taskIdStr) => {
    const taskObj = tasksArr.find((t) => t.id === taskIdStr)
    if (!taskObj) {
      return { ok: false, msg: "未找到对应的下载任务" }
    }
    if (taskObj.status === "queued") {
      taskObj.status = "canceled"
      taskObj.stage = "canceled"
      taskObj.percent = 0
      taskObj.message = "已取消下载"
      taskObj.updatedAt = Date.now()
      emitNow()
      return { ok: true, msg: "已取消排队任务" }
    }
    if (taskObj.status === "running") {
      taskObj.status = "canceled"
      taskObj.stage = "canceled"
      taskObj.message = "正在取消下载..."
      taskObj.updatedAt = Date.now()
      if (activeTaskIdStr === taskObj.id && activeAbortCtrl) {
        activeAbortCtrl.abort()
      }
      emitNow()
      return { ok: true, msg: "正在取消当前下载任务" }
    }
    return { ok: false, msg: "该任务已结束，无需取消" }
  }

  const cancelAll = () => {
    let affectedNum = 0
    for (const taskObj of tasksArr) {
      if (taskObj.status === "queued") {
        taskObj.status = "canceled"
        taskObj.stage = "canceled"
        taskObj.percent = 0
        taskObj.message = "已取消下载"
        taskObj.updatedAt = Date.now()
        affectedNum++
      } else if (taskObj.status === "running") {
        taskObj.status = "canceled"
        taskObj.stage = "canceled"
        taskObj.message = "正在取消下载..."
        taskObj.updatedAt = Date.now()
        affectedNum++
      }
    }
    if (activeAbortCtrl) {
      activeAbortCtrl.abort()
    }
    if (affectedNum > 0) {
      emitNow()
    }
    return {
      ok: true,
      affected: affectedNum,
      msg: affectedNum > 0 ? `已取消 ${affectedNum} 个下载任务` : "当前没有进行中的下载任务"
    }
  }

  const retryTask = (taskIdStr, metaPatchObj = {}) => {
    const taskObj = tasksArr.find((t) => t.id === taskIdStr)
    if (!taskObj) {
      return { ok: false, msg: "未找到对应的下载任务" }
    }
    if (taskObj.status === "running" || taskObj.status === "queued") {
      return { ok: false, msg: "该任务正在队列中" }
    }
    const hasActiveBool = tasksArr.some((t) => t.status === "queued" || t.status === "running")
    if (!hasActiveBool) {
      batchIdsSet.clear()
    }
    taskObj.meta = {
      ...taskObj.meta,
      ...metaPatchObj
    }
    taskObj.status = "queued"
    taskObj.stage = "queued"
    taskObj.percent = 0
    taskObj.receivedBytes = 0
    taskObj.totalBytes = 0
    taskObj.error = ""
    taskObj.message = "已重新加入下载队列..."
    taskObj.updatedAt = Date.now()
    batchIdsSet.add(taskObj.id)
    emitNow()
    runQueue()
    return {
      ok: true,
      msg: `已重新排队下载 ${taskObj.name}`
    }
  }

  const clearFinished = () => {
    let removedNum = 0
    for (let iNum = tasksArr.length - 1; iNum >= 0; iNum--) {
      const stStr = tasksArr[iNum].status
      if (stStr === "completed" || stStr === "failed" || stStr === "canceled") {
        batchIdsSet.delete(tasksArr[iNum].id)
        tasksArr.splice(iNum, 1)
        removedNum++
      }
    }
    if (removedNum > 0) {
      emitNow()
    }
    return {
      ok: true,
      removed: removedNum,
      msg: removedNum > 0 ? `已清理 ${removedNum} 条记录` : "没有可清理的记录"
    }
  }

  return {
    enqueue,
    cancelTask,
    cancelAll,
    retryTask,
    clearFinished,
    getSnapshot
  }
}

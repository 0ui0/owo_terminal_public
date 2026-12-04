import pathLib from "path"
import sqlite3 from "sqlite3"
import tempPath from "../../tools/tempPath.js"

const createHistoryDb = () => {
  const dataDirStr = tempPath.getAppDataDir("acpWorkbench")
  const dbPathStr = pathLib.join(dataDirStr, "history.sqlite")
  let dbHandle = null
  let initPromise = null

  const openDbAfn = () => new Promise((resolve, reject) => {
    const instance = new sqlite3.Database(dbPathStr, (err) => {
      if (err) {
        reject(err)
        return
      }
      resolve(instance)
    })
  })

  const runSqlAfn = (sqlStr, paramsArr = []) => new Promise((resolve, reject) => {
    dbHandle.run(sqlStr, paramsArr, function onRunDone(err) {
      if (err) {
        reject(err)
        return
      }
      resolve({
        lastID: this.lastID,
        changes: this.changes
      })
    })
  })

  const getSqlAfn = (sqlStr, paramsArr = []) => new Promise((resolve, reject) => {
    dbHandle.get(sqlStr, paramsArr, (err, rowObj) => {
      if (err) {
        reject(err)
        return
      }
      resolve(rowObj || null)
    })
  })

  const allSqlAfn = (sqlStr, paramsArr = []) => new Promise((resolve, reject) => {
    dbHandle.all(sqlStr, paramsArr, (err, rowsArr) => {
      if (err) {
        reject(err)
        return
      }
      resolve(Array.isArray(rowsArr) ? rowsArr : [])
    })
  })

  const initAfn = async () => {
    if (initPromise) {
      return initPromise
    }
    initPromise = (async () => {
      try {
        dbHandle = await openDbAfn()
        await runSqlAfn("PRAGMA journal_mode = WAL;")
        await runSqlAfn(`
          CREATE TABLE IF NOT EXISTS sessions (
            session_id TEXT PRIMARY KEY,
            agent_id TEXT NOT NULL DEFAULT '',
            title TEXT NOT NULL DEFAULT '',
            cwd TEXT NOT NULL DEFAULT '',
            model TEXT NOT NULL DEFAULT '',
            created_at INTEGER NOT NULL DEFAULT 0,
            updated_at INTEGER NOT NULL DEFAULT 0
          );
        `)
        await runSqlAfn(`
          CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT NOT NULL,
            role TEXT NOT NULL,
            content TEXT NOT NULL DEFAULT '',
            thought TEXT NOT NULL DEFAULT '',
            usage_json TEXT NOT NULL DEFAULT '{}',
            created_at INTEGER NOT NULL DEFAULT 0
          );
        `)
        await runSqlAfn(`
          CREATE INDEX IF NOT EXISTS idx_messages_session_id ON messages(session_id, id);
        `)
        await runSqlAfn(`
          CREATE TABLE IF NOT EXISTS tool_calls (
            tool_call_id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL,
            name TEXT NOT NULL DEFAULT '',
            kind TEXT NOT NULL DEFAULT 'other',
            title TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'pending',
            input_json TEXT NOT NULL DEFAULT '',
            output_json TEXT NOT NULL DEFAULT '',
            content_json TEXT NOT NULL DEFAULT '[]',
            locations_json TEXT NOT NULL DEFAULT '[]',
            approval_comment TEXT NOT NULL DEFAULT '',
            created_at INTEGER NOT NULL DEFAULT 0,
            updated_at INTEGER NOT NULL DEFAULT 0
          );
        `)
        await runSqlAfn(`
          CREATE INDEX IF NOT EXISTS idx_tool_calls_session_id ON tool_calls(session_id, created_at);
        `)
        return dbPathStr
      } catch (err) {
        initPromise = null
        console.error("[acpWorkbench/historyDb] 初始化 SQLite 失败:", err)
        throw err
      }
    })()
    return initPromise
  }

  const upsertSessionAfn = async ({ sessionIdStr, agentIdStr, titleStr, cwdStr, modelStr }) => {
    await initAfn()
    const nowNum = Date.now()
    try {
      const existingObj = await getSqlAfn("SELECT session_id, title, model, cwd, agent_id FROM sessions WHERE session_id = ?", [sessionIdStr])
      if (existingObj) {
        await runSqlAfn(
          "UPDATE sessions SET agent_id = ?, title = ?, cwd = ?, model = ?, updated_at = ? WHERE session_id = ?",
          [
            agentIdStr || existingObj.agent_id,
            titleStr || existingObj.title,
            cwdStr !== undefined ? cwdStr : existingObj.cwd,
            modelStr || existingObj.model,
            nowNum,
            sessionIdStr
          ]
        )
      } else {
        await runSqlAfn(
          "INSERT INTO sessions (session_id, agent_id, title, cwd, model, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [
            sessionIdStr,
            String(agentIdStr || ""),
            String(titleStr || "新会话"),
            String(cwdStr || ""),
            String(modelStr || ""),
            nowNum,
            nowNum
          ]
        )
      }
    } catch (err) {
      console.error("[acpWorkbench/historyDb] upsertSession 失败:", err)
      throw err
    }
  }

  const appendMessageAfn = async ({ sessionIdStr, roleStr, contentStr, thoughtStr, usageObj }) => {
    await initAfn()
    const nowNum = Date.now()
    try {
      const resObj = await runSqlAfn(
        "INSERT INTO messages (session_id, role, content, thought, usage_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        [
          sessionIdStr,
          String(roleStr || "assistant"),
          String(contentStr || ""),
          String(thoughtStr || ""),
          JSON.stringify(usageObj && typeof usageObj === "object" ? usageObj : {}),
          nowNum
        ]
      )
      await runSqlAfn("UPDATE sessions SET updated_at = ? WHERE session_id = ?", [nowNum, sessionIdStr])
      return resObj.lastID
    } catch (err) {
      console.error("[acpWorkbench/historyDb] appendMessage 失败:", err)
      throw err
    }
  }

  const upsertToolCallAfn = async (toolObj) => {
    await initAfn()
    const nowNum = Date.now()
    try {
      const existingObj = await getSqlAfn("SELECT tool_call_id FROM tool_calls WHERE tool_call_id = ?", [toolObj.toolCallId])
      const inputJsonStr = toolObj.rawInput !== undefined ? JSON.stringify(toolObj.rawInput) : ""
      const outputJsonStr = toolObj.rawOutput !== undefined ? JSON.stringify(toolObj.rawOutput) : ""
      const contentJsonStr = JSON.stringify(Array.isArray(toolObj.content) ? toolObj.content : [])
      const locationsJsonStr = JSON.stringify(Array.isArray(toolObj.locations) ? toolObj.locations : [])

      if (existingObj) {
        await runSqlAfn(
          `UPDATE tool_calls
           SET name = ?, kind = ?, title = ?, status = ?, input_json = ?, output_json = ?, content_json = ?, locations_json = ?, approval_comment = ?, updated_at = ?
           WHERE tool_call_id = ?`,
          [
            String(toolObj.name || ""),
            String(toolObj.kind || "other"),
            String(toolObj.title || ""),
            String(toolObj.status || "pending"),
            inputJsonStr,
            outputJsonStr,
            contentJsonStr,
            locationsJsonStr,
            String(toolObj.approvalComment || ""),
            nowNum,
            toolObj.toolCallId
          ]
        )
      } else {
        await runSqlAfn(
          `INSERT INTO tool_calls
           (tool_call_id, session_id, name, kind, title, status, input_json, output_json, content_json, locations_json, approval_comment, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            toolObj.toolCallId,
            String(toolObj.sessionId || ""),
            String(toolObj.name || ""),
            String(toolObj.kind || "other"),
            String(toolObj.title || ""),
            String(toolObj.status || "pending"),
            inputJsonStr,
            outputJsonStr,
            contentJsonStr,
            locationsJsonStr,
            String(toolObj.approvalComment || ""),
            nowNum,
            nowNum
          ]
        )
      }
      await runSqlAfn("UPDATE sessions SET updated_at = ? WHERE session_id = ?", [nowNum, String(toolObj.sessionId || "")])
    } catch (err) {
      console.error("[acpWorkbench/historyDb] upsertToolCall 失败:", err)
      throw err
    }
  }

  const listSessionsAfn = async ({ cwdStr = "", queryStr = "", limitNum = 50 } = {}) => {
    await initAfn()
    try {
      const conditionsArr = []
      const paramsArr = []
      const trimmedCwdStr = String(cwdStr || "").trim()
      const trimmedQueryStr = String(queryStr || "").trim()

      if (trimmedCwdStr) {
        conditionsArr.push("s.cwd = ?")
        paramsArr.push(trimmedCwdStr)
      }
      if (trimmedQueryStr) {
        const likeStr = `%${trimmedQueryStr}%`
        conditionsArr.push(`(
          s.title LIKE ?
          OR EXISTS (SELECT 1 FROM messages m WHERE m.session_id = s.session_id AND (m.content LIKE ? OR m.thought LIKE ?))
          OR EXISTS (SELECT 1 FROM tool_calls t WHERE t.session_id = s.session_id AND (t.title LIKE ? OR t.name LIKE ? OR t.approval_comment LIKE ?))
        )`)
        paramsArr.push(likeStr, likeStr, likeStr, likeStr, likeStr, likeStr)
      }

      const whereClauseStr = conditionsArr.length > 0 ? `WHERE ${conditionsArr.join(" AND ")}` : ""
      const safeLimitNum = Math.max(1, Math.min(200, Number(limitNum) || 50))
      paramsArr.push(safeLimitNum)

      const rowsArr = await allSqlAfn(
        `SELECT s.session_id, s.agent_id, s.title, s.cwd, s.model, s.created_at, s.updated_at,
                (SELECT COUNT(1) FROM messages m WHERE m.session_id = s.session_id) AS message_count
         FROM sessions s
         ${whereClauseStr}
         ORDER BY s.updated_at DESC
         LIMIT ?`,
        paramsArr
      )

      return rowsArr.map((rowObj) => ({
        sessionId: rowObj.session_id,
        agentId: rowObj.agent_id,
        title: rowObj.title,
        cwd: rowObj.cwd,
        model: rowObj.model,
        createdAt: rowObj.created_at,
        updatedAt: rowObj.updated_at,
        messageCount: Number(rowObj.message_count) || 0
      }))
    } catch (err) {
      console.error("[acpWorkbench/historyDb] listSessions 失败:", err)
      throw err
    }
  }

  const getSessionDetailAfn = async (sessionIdStr) => {
    await initAfn()
    try {
      const sessionRowObj = await getSqlAfn("SELECT * FROM sessions WHERE session_id = ?", [sessionIdStr])
      if (!sessionRowObj) {
        return null
      }
      const msgRowsArr = await allSqlAfn(
        "SELECT id, session_id, role, content, thought, usage_json, created_at FROM messages WHERE session_id = ? ORDER BY id ASC",
        [sessionIdStr]
      )
      const toolRowsArr = await allSqlAfn(
        "SELECT * FROM tool_calls WHERE session_id = ? ORDER BY created_at ASC",
        [sessionIdStr]
      )

      const parseJsonSafe = (textStr, fallbackVal) => {
        if (!textStr) {
          return fallbackVal
        }
        try {
          return JSON.parse(textStr)
        } catch (err) {
          return fallbackVal
        }
      }

      return {
        session: {
          sessionId: sessionRowObj.session_id,
          agentId: sessionRowObj.agent_id,
          title: sessionRowObj.title,
          cwd: sessionRowObj.cwd,
          model: sessionRowObj.model,
          createdAt: sessionRowObj.created_at,
          updatedAt: sessionRowObj.updated_at
        },
        messages: msgRowsArr.map((rowObj) => ({
          id: rowObj.id,
          sessionId: rowObj.session_id,
          role: rowObj.role,
          content: rowObj.content,
          thought: rowObj.thought,
          usage: parseJsonSafe(rowObj.usage_json, {}),
          createdAt: rowObj.created_at
        })),
        toolCalls: toolRowsArr.map((rowObj) => ({
          toolCallId: rowObj.tool_call_id,
          sessionId: rowObj.session_id,
          name: rowObj.name,
          kind: rowObj.kind,
          title: rowObj.title,
          status: rowObj.status,
          rawInput: parseJsonSafe(rowObj.input_json, undefined),
          rawOutput: parseJsonSafe(rowObj.output_json, undefined),
          content: parseJsonSafe(rowObj.content_json, []),
          locations: parseJsonSafe(rowObj.locations_json, []),
          approvalComment: rowObj.approval_comment,
          createdAt: rowObj.created_at,
          updatedAt: rowObj.updated_at
        }))
      }
    } catch (err) {
      console.error("[acpWorkbench/historyDb] getSessionDetail 失败:", err)
      throw err
    }
  }

  const searchHistoryAfn = async ({ queryStr = "", cwdStr = "", limitNum = 20 } = {}) => {
    await initAfn()
    const trimmedQueryStr = String(queryStr || "").trim()
    const trimmedCwdStr = String(cwdStr || "").trim()
    const safeLimitNum = Math.max(1, Math.min(100, Number(limitNum) || 20))

    try {
      const likeStr = `%${trimmedQueryStr}%`
      const conditionsArr = []
      const paramsArr = []

      if (trimmedQueryStr) {
        conditionsArr.push("(m.content LIKE ? OR m.thought LIKE ? OR s.title LIKE ?)")
        paramsArr.push(likeStr, likeStr, likeStr)
      }
      if (trimmedCwdStr) {
        conditionsArr.push("s.cwd = ?")
        paramsArr.push(trimmedCwdStr)
      }

      const whereStr = conditionsArr.length > 0 ? `WHERE ${conditionsArr.join(" AND ")}` : ""
      paramsArr.push(safeLimitNum)

      const rowsArr = await allSqlAfn(
        `SELECT m.id, m.session_id, m.role, m.content, m.created_at, s.title AS session_title, s.cwd, s.agent_id
         FROM messages m
         JOIN sessions s ON s.session_id = m.session_id
         ${whereStr}
         ORDER BY m.created_at DESC
         LIMIT ?`,
        paramsArr
      )

      return rowsArr.map((rowObj) => ({
        messageId: rowObj.id,
        sessionId: rowObj.session_id,
        sessionTitle: rowObj.session_title,
        agentId: rowObj.agent_id,
        cwd: rowObj.cwd,
        role: rowObj.role,
        snippet: String(rowObj.content || "").slice(0, 400),
        createdAt: rowObj.created_at
      }))
    } catch (err) {
      console.error("[acpWorkbench/historyDb] searchHistory 失败:", err)
      throw err
    }
  }

  const deleteSessionAfn = async (sessionIdStr) => {
    await initAfn()
    try {
      await runSqlAfn("DELETE FROM messages WHERE session_id = ?", [sessionIdStr])
      await runSqlAfn("DELETE FROM tool_calls WHERE session_id = ?", [sessionIdStr])
      await runSqlAfn("DELETE FROM sessions WHERE session_id = ?", [sessionIdStr])
    } catch (err) {
      console.error("[acpWorkbench/historyDb] deleteSession 失败:", err)
      throw err
    }
  }

  return {
    getDbPathFn: () => dbPathStr,
    initAfn,
    upsertSessionAfn,
    appendMessageAfn,
    upsertToolCallAfn,
    listSessionsAfn,
    getSessionDetailAfn,
    searchHistoryAfn,
    deleteSessionAfn
  }
}

export default createHistoryDb()

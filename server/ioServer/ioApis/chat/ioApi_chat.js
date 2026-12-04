import { parse as parseBestEffort, disableErrorLogging } from "best-effort-json-parser"

import { v4 as uuidV4 } from "uuid"
import idTool from "../../../tools/idTool.js"
import { trs } from "../../../tools/i18n.js"
import yaml from "js-yaml"
import chats from "./chats.js"
import comData from "../../../comData/comData.js"
import AiAsk from "../../../tools/aiAsk/AiAsk.js"
import options from "../../../config/options.js"
import subAgents from "../../../tools/aiAsk/subAgents.js"
import appManager from "../../../apps/appManager.js"
import ioServer from "../../ioServer.js"
import timeMachineEngine from "../../../apps/owoTimeMachine/timeMachineEngine.js"
import pathLib from "path"
import getMsgProtocalConfig from "./getMsgProtocalConfig.js"
import workDirTool from "../../../tools/workDirTool.js"
import projectManager from "../../../managers/projectManager.js"

disableErrorLogging()

const socketOnChat = async (que, callback) => {
  let io = ioServer.io
  // 在函数级声明 listId / 快照信息，确保 catch 错误处理也能访问到真实值
  let listId = que?.targetChatListId ?? que?.listId ?? 0;
  let chatUuid = null;
  let snapshotId = null;
  let hasStartedTurn = false;
  const emitTmDiff = async (targetListId) => {
    if (!hasStartedTurn || !snapshotId || !chatUuid) return;
    let tmDiffChat = {
      uuid: idTool.get("sys"),
      content: "",
      name: trs("角色/系统"),
      group: "tmDiff",
      timestamp: Date.now(),
      chatListId: targetListId,
      snapshotId: snapshotId,
      ext: { snapshotUuid: chatUuid }
    };
    await chats.add(tmDiffChat, targetListId);
    ioServer.io.emit("chat", tmDiffChat);
    ioServer.io.emit("chat:push", { listId: targetListId });
  };
  try {
    // 前台选定终端窗口的时候（在 xterm 内直接敲击键盘）
    // 前端遗留的 ChatTerm.js 目前依然复用了 chat 事件通道来发送按键 chunk
    if (que?.tid && que?.chunk !== undefined) {
      await appManager.dispatch(que.tid, "write", { data: que.chunk });
      return;
    }

    // 1. 参数与环境解析
    let inputText = que.inputText;
    let call = que.call ?? null;
    let quotes = que.quotes ?? [];

    console.log("----------------------------------------")
    console.log("|| 从聊天框或工具处输入文本", inputText)
    console.log("----------------------------------------")

    // 2. 提取队列级配置
    const listConfig = comData.getChatList(listId);
    let currentModelId = que.currentModelId ?? listConfig.currentModelId ?? null;
    const mainWorkDir = workDirTool.getMainWorkDir(listId);

    // 预先生成消息 UUID 供时光机使用
    chatUuid = idTool.get("chat");

    // 3. 时光机自动快照拦截
    try {
      if (mainWorkDir) {
        const repoPath = pathLib.resolve(mainWorkDir, ".owoTimeMachine")
        console.log("[TimeMachine] 尝试自动快照:", { mainWorkDir, repoPath });
        const checkGitRes = await timeMachineEngine.checkGit()
        const isBackupRepoRes = await timeMachineEngine.isBackupRepo({ repoPath })

        if (checkGitRes.ok && isBackupRepoRes.ok) {
          const res = await timeMachineEngine.snapshot({ repoPath, message: `Auto-snapshot for message: ${inputText.substring(0, 30)}...`, msgId: chatUuid });
          if (res.ok) {
            console.log("[TimeMachine] 自动快照成功:", mainWorkDir, "MsgId:", chatUuid);
            snapshotId = res.data.hash;
          } else {
            console.error("[TimeMachine] 自动快照失败:", res.msg);
          }
        }
      }
    } catch (e) {
      console.error("时光机自动快照失败:", e);
    }

    // 预先构造用户发送的基础 Chat 实体，数据库字段
    let chat = {
      uuid: chatUuid,
      content: inputText,
      name: trs("角色/用户"),
      group: "user",
      timestamp: Date.now(),
      chatListId: listId,
      attachments: que.attachments || [],
      snapshotId: snapshotId,
      ext: {}
    };



    // 5. 获取目标智能体并注入上下文
    const agent = subAgents.get(listId);

    if (!agent) {
      // 找不到模型，走异常报错流，直接入库并退出
      await chats.add(chat, listId); // 保存用户的问题

      let errorChat = {
        uuid: idTool.get("sys"),
        content: listId > 0
          ? trs("错误/找不到子智能体", { cn: `找不到子智能体 ID: ${listId}`, en: `Agent ID not found: ${listId}` })
          : trs("错误/找不到模型", { cn: `找不到模型id: ${currentModelId}，请检查是否选择了模型，以及后台模型列表的配置是否正确`, en: `Model id not found: ${currentModelId}, please check model selection and backend model list config` }),
        name: trs("角色/系统"),
        group: "error", // 改为 error 以在 UI 上有区分
        timestamp: Date.now(),
        chatListId: listId
      }
      await chats.add(errorChat, listId);
      // 双通道："chat" 推消息实体（前端事实收到消息），"chat:push" 触发列表刷新
      ioServer.io.emit("chat", errorChat)
      ioServer.io.emit("chat:push", { listId })
      return;
    }

    const ask = agent.addAsk(chat.name, "user", chat.content, {
      id: chat.uuid,
      listId: listId,
      attachments: chat.attachments,
      call: call?.uuid,
      quotes: quotes?.map(quote => quote.uuid) || [],
    });

    chat.ask = ask;


    // 6. 落库及同步事件
    await chats.add(chat, listId);
    // 双通道："chat" 推消息实体（前端事实收到消息），"chat:push" 触发列表刷新
    ioServer.io.emit("chat", chat)
    ioServer.io.emit("chat:push", { listId })

    // 同步给物理 QQ 群
    const qqBotApp = [...appManager.apps.values()].find(a => a.type === "qqBot");
    if (qqBotApp) {
      await appManager.dispatch(qqBotApp.id, "send", {
        source: "local",
        tag: chat.name,
        msg: chat.content,
        ext: { listId: listId }
      });
    }

    
    
    await comData.editChatList(listId, (list) => {
      list.streamChunks = "";
    });

    const aiList = await options.get("ai_aiList");
    const currentTokenConfig = aiList.find(m => m.id === currentModelId);

    // 防重入：如果在思考中，则退出（上面的 addAsk 已经被录入上下文循环，下一帧会自动处理）
    if (agent.replying) return;



    // QQ Bot 白名单拦截逻辑
    const cfg = qqBotApp?.data?.config;
    const qqListIds = [
      ...(cfg?.["3rd_qqRobot_groups"] || []),
      ...(cfg?.["3rd_qqRobotLocal_groups"] || []),
      ...(cfg?.["3rd_qqRobot_channels"] || [])
    ].map(g => g.listId);

    if (qqListIds.includes(listId) && !que.isSystemCall) {
      return;
    }


    // 启动开关
    agent.noStopRun()

    // 会话事务编号：本轮从触发到收尾期间落库的消息都带上它，供前端按任务聚合
    const procId = idTool.get("proc");
    await comData.editChatList(listId, (list) => {
      list.procId = procId;
    });
    hasStartedTurn = true;

    // 正式触发大模型
    await agent.sendAskByMsgProtocol(getMsgProtocalConfig({
      targetModel: agent,
      listId,
      currentTokenConfig
    }));

    await comData.editChatList(listId, (list) => {
      list.procId = null;
    });
    await emitTmDiff(listId);

    if (ioServer?.io) {
      ioServer.io.emit("sound:play", { type: "done", listId });
    }

    projectManager.autoSave().catch(err => console.error("AutoSave Error:", err));

  } catch (error) {
    console.error(error);
    let errorListId = listId

    await comData.editChatList(errorListId, list => {
      list.replying = false;
      list.procId = null;
    });

    let chat = {
      uuid: idTool.get("sys"),
      content: trs("crossFuncs/错误/系统错误") + error?.message,
      name: trs("角色/系统"),
      group: "error",
      timestamp: Date.now(),
      chatListId: errorListId || 0
    };
    await chats.add(chat, chat.chatListId);
    // 双通道："chat" 推消息实体（前端事实收到消息），"chat:push" 触发列表刷新
    ioServer.io.emit("chat", chat)
    ioServer.io.emit("chat:push", { listId: errorListId })
    await emitTmDiff(errorListId);
    projectManager.autoSave().catch(err => console.error("AutoSave Error:", err));
  }
}

export default ({ socket, server, io, db, verifyCookie }) => {
  socket.on("chat", socketOnChat)
}

export { idTool, socketOnChat }
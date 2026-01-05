const {ipcMain} = require("electron");
const {pluginLog} = require("./utils/backendLogUtils.js");
const path = require("path");
const {Config} = require("./Config.js");
const fs = require("fs");

const pluginPath = path.join(LiteLoader.plugins.change_summary.path.plugin);
const configPath = path.join(pluginPath, "config.json");

const config = Config.config

// 获取随机文本
async function getRandomText() {
    try {
        const response = await fetch(config.randomTextApi);
        const json = await response.json();
        if (!response.ok || !json.hasOwnProperty(config.randomTextApiKey)) {
            return false;
        }
        return json[config.randomTextApiKey];
    } catch (e) {
        pluginLog('获取随机文本失败: ' + e);
        return false;
    }
}

// 同步获取随机文本
let randomTextCache = null;
async function prefetchRandomText() {
    randomTextCache = await getRandomText();
}

// 修改消息中的图片外显
function modifyPicSummary(msgElements) {
    for (let item of msgElements) {
        if (item.elementType === 2 && item.picElement) {
            pluginLog('检测到图片，尝试修改外显');
            const subtype = item.picElement.picSubType;
            const useRandom = subtype === 1 ? config.isMemeOTuseRandom : config.isPicOTuseRandom;
            const outsideText = subtype === 1 ? config.memeOutsideText : config.picOutsideText;

            let summary;
            if (useRandom) {
                // 优先使用随机文本，如果没有则使用回退文本
                summary = randomTextCache || config.randomTextApiFailedFallbackText || outsideText;
                // 预取下一个随机文本
                prefetchRandomText();
            } else {
                summary = outsideText;
            }
            item.picElement.summary = summary;
            pluginLog('图片外显已修改为: ' + summary);
        }
        else if (item.elementType === 11 && item.marketFaceElement) {
            pluginLog('检测到商城表情，尝试修改外显');
            const useRandom = config.isMemeOTuseRandom;
            const outsideText = config.memeOutsideText;

            let summary;
            if (useRandom) {
                summary = randomTextCache || config.randomTextApiFailedFallbackText || outsideText;
                prefetchRandomText();
            } else {
                summary = outsideText;
            }
            item.marketFaceElement.faceName = summary;
            pluginLog('商城表情外显已修改为: ' + summary);
        }
    }
}

module.exports.onBrowserWindowCreated = window => {
    pluginLog('窗口创建，设置 IPC 监听器...');
    
    // 监听 IPC 消息并修改
    window.webContents.on('ipc-message', (event, channel, ...args) => {
        // 消息结构: args[1].cmdName 和 args[1].payload[0].msgElements
        const cmdName = args?.[1]?.cmdName;
        if (cmdName === 'nodeIKernelMsgService/sendMsg') {
            pluginLog('拦截到 sendMsg！尝试修改外显...');
            try {
                const payload = args?.[1]?.payload;
                if (payload && Array.isArray(payload) && payload[0]?.msgElements) {
                    pluginLog('修改前: ' + JSON.stringify(payload[0].msgElements).substring(0, 200));
                    modifyPicSummary(payload[0].msgElements);
                    pluginLog('修改后: ' + JSON.stringify(payload[0].msgElements).substring(0, 200));
                }
            } catch (e) {
                pluginLog('处理消息失败: ' + e);
            }
        }
    });

    window.webContents.on("did-stop-loading", async () => {
        if (window.webContents.getURL().indexOf("#/main/message") === -1 &&
            window.webContents.getURL().indexOf("#/chat") === -1
        ) {
            return;
        }

        pluginLog('聊天窗口校验通过！当前是聊天窗口')
        await Config.initConfig(pluginPath, configPath)
        pluginLog('配置加载完成')
        
        // 预取随机文本
        if (config.isPicOTuseRandom || config.isMemeOTuseRandom) {
            prefetchRandomText();
        }
        
        pluginLog('IPC 消息拦截已在主进程中设置')
    })
}

ipcMain.handle("LiteLoader.change_summary.getMenuHTML", () => fs.readFileSync(path.join(
    LiteLoader.plugins.change_summary.path.plugin, 'src/pluginMenu.html'), 'utf-8'))

ipcMain.handle("LiteLoader.change_summary.getConfig", () => Config.getConfig())
ipcMain.handle("LiteLoader.change_summary.setConfig", (event, newConfig) => {
    pluginLog('主进程收到setConfig消息，更新设置。')
    return Config.setConfig(newConfig)
})
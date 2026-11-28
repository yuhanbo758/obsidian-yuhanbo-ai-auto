var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// src/cli-runner.js
var require_cli_runner = __commonJS({
  "src/cli-runner.js"(exports2, module2) {
    var fs = require("fs");
    var os = require("os");
    var path = require("path");
    var { spawn: spawn2 } = require("child_process");
    function resolveCli(backend, configuredPath = "") {
      const npmRoot = path.join(process.env.APPDATA || os.homedir(), "npm");
      const candidates = configuredPath ? [configuredPath.trim()] : [
        ...String(process.env.PATH || "").split(path.delimiter).filter(Boolean).map((dir) => path.join(dir, backend + (process.platform === "win32" ? ".exe" : ""))),
        ...backend === "codex" && process.platform === "win32" ? [path.join(
          npmRoot,
          "node_modules/@openai/codex/node_modules/@openai/codex-win32-" + process.arch,
          "vendor",
          process.arch === "arm64" ? "aarch64-pc-windows-msvc" : "x86_64-pc-windows-msvc",
          "bin/codex.exe"
        )] : [],
        backend === "opencode" ? path.join(npmRoot, "node_modules/opencode-ai/bin/opencode.exe") : path.join(npmRoot, "node_modules/@openai/codex/bin/codex.js")
      ];
      for (const candidate of candidates) {
        if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) continue;
        if (/\.(cmd|bat|ps1)$/i.test(candidate)) {
          throw new Error("CLI 路径请填写原生 .exe 或 .js 入口，不使用 shell 启动脚本");
        }
        return /\.[cm]?js$/i.test(candidate) ? { command: process.execPath, prefix: [candidate] } : { command: candidate, prefix: [] };
      }
      throw new Error(`未找到 ${backend} CLI，请在设置中填写可执行文件路径并在终端完成登录`);
    }
    async function generateWithCli2(backend, prompt, settings, activeProcesses = /* @__PURE__ */ new Set()) {
      const entry = resolveCli(backend, settings[backend + "CliPath"]);
      const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "obsidian-ai-text-"));
      const output = path.join(cwd, "answer.txt");
      const args = backend === "codex" ? [
        "exec",
        "--skip-git-repo-check",
        "--ephemeral",
        "--sandbox",
        "read-only",
        "-c",
        'approval_policy="never"',
        "-c",
        'model_reasoning_effort="low"',
        "-m",
        settings.codexCliModel || "gpt-6-luna",
        "--output-last-message",
        output,
        "-"
      ] : ["run", "--pure", "--format", "json", "--model", settings.opencodeCliModel || "openai/gpt-6-luna"];
      const env = { ...process.env, ELECTRON_RUN_AS_NODE: "1" };
      if (backend === "opencode") {
        env.OPENCODE_CONFIG_CONTENT = JSON.stringify({ permission: { "*": "deny" } });
      }
      try {
        return await new Promise((resolve, reject) => {
          const child = spawn2(entry.command, [...entry.prefix, ...args], {
            cwd,
            env,
            windowsHide: true,
            shell: false,
            stdio: ["pipe", "pipe", "pipe"]
          });
          activeProcesses.add(child);
          let stdout = "";
          let size = 0;
          let failure;
          const stop = (message) => {
            failure = new Error(message);
            child.kill();
          };
          const timer = setTimeout(
            () => stop(`${backend} CLI 超时，请检查登录、网络或模型权限`),
            Math.max(1e3, Number(settings.cliTimeoutMs) || 18e4)
          );
          child.stdout.setEncoding("utf8");
          child.stdout.on("data", (chunk) => {
            size += Buffer.byteLength(chunk);
            if (size > 8 * 1024 * 1024) stop("CLI 输出超过限制");
            else stdout += chunk;
          });
          child.stderr.resume();
          child.stdin.on("error", () => {
          });
          child.on("error", () => {
            failure = new Error(`${backend} CLI 启动失败，请检查可执行文件路径`);
          });
          child.on("close", (code) => {
            clearTimeout(timer);
            activeProcesses.delete(child);
            if (failure) return reject(failure);
            if (code !== 0) return reject(new Error(`${backend} CLI 退出码 ${code}，请在终端检查登录及模型权限`));
            try {
              let result;
              if (backend === "codex") result = fs.readFileSync(output, "utf8").trim();
              else {
                const events = stdout.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
                if (events.some((event) => event.type === "error")) throw new Error("OpenCode 返回错误事件");
                result = events.filter((event) => event.type === "text").map((event) => event.part?.text || "").join("").trim();
              }
              if (!result) throw new Error("CLI 未返回生成文本");
              resolve(result);
            } catch (error) {
              reject(new Error(error.message.startsWith("CLI") ? error.message : "CLI 返回失败或格式无效"));
            }
          });
          child.stdin.end(`只根据下列输入生成所需文本，不调用工具，不访问文件，不执行命令。

${prompt}`, "utf8");
        });
      } finally {
        fs.rmSync(cwd, { recursive: true, force: true });
      }
    }
    module2.exports = { generateWithCli: generateWithCli2, resolveCli };
  }
});

// src/issuer-public-key.json
var require_issuer_public_key = __commonJS({
  "src/issuer-public-key.json"(exports2, module2) {
    module2.exports = "MCowBQYDK2VwAyEAt7MHw4d434ZdMNHHQvVPbT6+vG2Kei624hW/O81Jyck=";
  }
});

// src/license.js
var require_license = __commonJS({
  "src/license.js"(exports2, module2) {
    var { createPublicKey, verify } = require("node:crypto");
    var issuerPublicKey = require_issuer_public_key();
    var PRODUCT_ID = "yuhanbo-ai-auto";
    var FEATURE = "automation";
    var TOKEN_PREFIX = "YBAA1";
    function verifyAutomationLicense2(code, publicKey = issuerPublicKey) {
      if (typeof code !== "string" || code.length > 1024) return false;
      const match = /^YBAA1\.([A-Za-z0-9_-]{1,768})\.([A-Za-z0-9_-]{86})$/.exec(code);
      if (!match) return false;
      try {
        const [, payloadText, signatureText] = match;
        const signature = Buffer.from(signatureText, "base64url");
        if (signature.toString("base64url") !== signatureText) return false;
        const key = createPublicKey({ key: Buffer.from(publicKey, "base64"), format: "der", type: "spki" });
        if (!verify(null, Buffer.from(TOKEN_PREFIX + "." + payloadText), key, signature)) return false;
        const payload = JSON.parse(Buffer.from(payloadText, "base64url").toString("utf8"));
        return payload?.v === 1 && payload.plugin === PRODUCT_ID && payload.feature === FEATURE && typeof payload.id === "string" && /^[0-9a-f-]{36}$/.test(payload.id);
      } catch {
        return false;
      }
    }
    module2.exports = { verifyAutomationLicense: verifyAutomationLicense2, PRODUCT_ID, FEATURE, TOKEN_PREFIX };
  }
});

// src/local-bridge.js
var require_local_bridge = __commonJS({
  "src/local-bridge.js"(exports2, module2) {
    var { createServer } = require("node:http");
    var { timingSafeEqual } = require("node:crypto");
    var MAX_BODY_BYTES = 1024 * 1024;
    function validPath(path) {
      return typeof path === "string" && path.length <= 1024 && !/[\\:\x00-\x1f]/.test(path) && !path.startsWith("/") && path.split("/").every((part) => part !== "." && part !== ".." && !part.startsWith("."));
    }
    function authorized(req, token) {
      if (!token || token.length < 32 || req.headers.origin) return false;
      const expected = Buffer.from("Bearer " + token);
      const provided = Buffer.from(req.headers.authorization || "");
      return expected.length === provided.length && timingSafeEqual(expected, provided);
    }
    function createLocalBridge2(plugin) {
      return createServer({ requestTimeout: 15e3, headersTimeout: 1e4 }, async (req, res) => {
        const reply = (status, body) => {
          res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
          res.end(JSON.stringify(body));
        };
        if (req.method !== "POST" || req.url !== "/") {
          return reply(405, { success: false, error: "仅支持 POST /" });
        }
        if (!authorized(req, plugin.settings.localBridgeToken)) {
          return reply(401, { success: false, error: "本地接口需要有效令牌" });
        }
        if (req.headers["content-type"]?.split(";")[0].trim() !== "application/json") {
          return reply(415, { success: false, error: "请求须为 JSON" });
        }
        const chunks = [];
        let size = 0;
        try {
          for await (const chunk of req.iterator({ destroyOnReturn: false })) {
            size += chunk.length;
            if (size > MAX_BODY_BYTES) {
              res.setHeader("Connection", "close");
              return reply(413, { success: false, error: "请求超过 1 MiB" });
            }
            chunks.push(chunk);
          }
        } catch {
          return;
        }
        let data;
        try {
          data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        } catch {
          return reply(400, { success: false, error: "无效的 JSON" });
        }
        if (!authorized(req, plugin.settings.localBridgeToken)) {
          return reply(401, { success: false, error: "本地接口需要有效令牌" });
        }
        if (!data || !validPath(data.path ?? "") || data.searchText != null && typeof data.searchText !== "string") {
          return reply(400, { success: false, error: "无效的库内路径或筛选文本" });
        }
        try {
          switch (data.action) {
            case "getTemplates":
              return reply(200, { success: true, templates: await plugin.getTemplates(data.path, data.searchText || "") });
            case "getTemplateContent":
              if (typeof data.path === "string" && /\.md$/i.test(data.path)) {
                return reply(200, { success: true, content: await plugin.getTemplateContent(data.path) });
              }
              break;
            case "saveContent":
              if (typeof data.content === "string") {
                const result = await plugin.saveGeneratedContent(data.content, data.path);
                return reply(200, { success: result.success, path: result.path });
              }
              break;
          }
          return reply(400, { success: false, error: "未知操作或缺少参数" });
        } catch {
          return reply(500, { success: false, error: "无法完成库内读写" });
        }
      });
    }
    module2.exports = { createLocalBridge: createLocalBridge2 };
  }
});

// src/main.js
var obsidian = require("obsidian");
var { spawn } = require("node:child_process");
var { generateWithCli } = require_cli_runner();
var { verifyAutomationLicense } = require_license();
var { createLocalBridge } = require_local_bridge();
var DEFAULT_SETTINGS = {
  openrouterApiKey: "",
  geminiApiKey: "",
  deepseekApiKey: "",
  siliconFlowApiKey: "",
  defaultModel: "codex-cli",
  productTemplateModel: "codex-cli",
  codexCliPath: "",
  codexCliModel: "gpt-6-luna",
  opencodeCliPath: "",
  opencodeCliModel: "openai/gpt-6-luna",
  cliTimeoutMs: 18e4,
  templatePath: "",
  customModels: [],
  // 存储用户自定义的模型
  openaiCompatibleProviders: [],
  automationLicense: "",
  localBridgeToken: "",
  scheduledTasks: [],
  // 格式: [{id, name, sourcePath, targetPath, model, scheduleType, schedule, dateTime}]
  quickGenerateSettings: [],
  // 格式: [{id, name, shortcut, model, templatePath, contextLength}]
  // 图片生成设置
  imageGenerationPath: "images",
  // 图片保存路径
  defaultImageModel: "Kwai-Kolors/Kolors",
  // 默认图片生成模型
  imageSize: "1K",
  // 图片尺寸 (1K, 2K)
  aspectRatio: "1:1",
  // 宽高比
  numberOfImages: 1,
  // 生成图片数量
  // 语音和视频设置
  defaultAudioModel: "FunAudioLLM/SenseVoiceSmall",
  // 默认语音模型
  defaultVideoModel: "Wan-AI/Wan2.2-T2V-A14B",
  // 默认视频模型
  // 知识库设置
  knowledgeBases: [],
  // 格式: [{id, name, path, embeddingProvider, embeddingModel, vectorPath, autoUpdate, updateFrequency}]
  defaultEmbeddingProvider: "gemini",
  // 默认嵌入模型提供商 (gemini, openrouter, ollama, siliconflow)
  defaultEmbeddingModel: "gemini-embedding-2",
  // 新建知识库使用；已有向量库需手动重建
  ollamaUrl: "http://localhost:11434",
  // Ollama服务地址
  enableKnowledgeBaseAutoUpdate: false,
  // 启用知识库自动更新
  defaultUpdateFrequency: 10,
  // 默认更新频率（分钟）
  // 邮件通知设置
  emailEnabled: false,
  emailHost: "smtp.qq.com",
  // 默认 SMTP 服务器
  emailPort: 465,
  // 默认端口
  emailUser: "",
  emailPass: "",
  emailFrom: "",
  emailTo: ""
};
var BUILT_IN_MODELS = [
  { value: "codex-cli", label: "Codex CLI（默认 GPT-6-luna）", provider: "codex-cli" },
  { value: "opencode-cli", label: "OpenCode CLI（模型见设置）", provider: "opencode-cli" },
  { value: "deepseek-flash", label: "DeepSeek Flash（当前版本）", provider: "deepseek" },
  { value: "deepseek-v4-flash", label: "deepseek-v4-flash", provider: "deepseek" },
  { value: "deepseek-v4-pro", label: "deepseek-v4-pro", provider: "deepseek" },
  { value: "gemini-3.8-flash", label: "Gemini 3.8 Flash", provider: "gemini" },
  { value: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", provider: "gemini" },
  { value: "gemini-4-argon", label: "Gemini 4 Argon", provider: "gemini" },
  { value: "gemini-3-flash-preview", label: "Gemini 3.0 Flash Preview", provider: "gemini" },
  { value: "deepseek-ai/DeepSeek-V4-Flash", label: "SiliconFlow DeepSeek V4 Flash", provider: "siliconflow" },
  { value: "zai-org/GLM-4.6V", label: "SiliconFlow GLM-4.6V", provider: "siliconflow" },
  { value: "openai/gpt-6-luna", label: "GPT-6 Luna（OpenRouter）", provider: "openrouter" },
  { value: "openai/gpt-6.1-sol", label: "GPT-6.1 Sol（OpenRouter）", provider: "openrouter" },
  // 图片生成模型
  { value: "gemini-3.1-flash-image", label: "🎨 Gemini 3.1 Flash Image", provider: "image" },
  { value: "gemini-3-pro-image", label: "🎨 Nano Banana Pro", provider: "image" },
  { value: "gemini-nano-banana-2.1", label: "🎨 Nano Banana 2.1", provider: "image" },
  { value: "imagen-4.0-generate-001", label: "🎨 Imagen 4.0", provider: "image" },
  { value: "imagen-4.0-ultra-generate-001", label: "🎨 Imagen 4.0 Ultra", provider: "image" },
  { value: "imagen-4.0-fast-generate-001", label: "🎨 Imagen 4.0 Fast", provider: "image" },
  { value: "Kwai-Kolors/Kolors", label: "🎨 SiliconFlow Kolors", provider: "image-siliconflow" },
  { value: "Qwen/Qwen-Image", label: "🎨 SiliconFlow Qwen Image", provider: "image-siliconflow" },
  // 语音模型
  { value: "FunAudioLLM/SenseVoiceSmall", label: "🎤 SiliconFlow SenseVoiceSmall", provider: "speech-siliconflow" },
  { value: "gemini-3.8-flash", label: "🎤 Gemini 3.8 Flash (Audio)", provider: "speech-gemini" },
  // 视频模型
  { value: "Wan-AI/Wan2.2-T2V-A14B", label: "🎥 SiliconFlow Wan2.2", provider: "video-siliconflow" }
];
var OpenRouterPlugin = class extends obsidian.Plugin {
  cliProcesses = /* @__PURE__ */ new Set();
  settings;
  tasks = /* @__PURE__ */ new Map();
  // 存储定时任务的计时器
  server;
  kbEventReady = false;
  automationAuthorized = false;
  async onload() {
    await this.loadSettings();
    this.kbEventReady = false;
    this.app.workspace.onLayoutReady(() => {
      this.kbEventReady = true;
    });
    this.automationAuthorized = verifyAutomationLicense(this.settings.automationLicense);
    this.startKnowledgeBaseAutoUpdate();
    this.addCommand({
      id: "open-openrouter-prompt",
      name: "调用AI生成并替换内容",
      editorCallback: (editor) => {
        const selectedText = editor.getSelection();
        if (selectedText) {
          new PromptModal(this.app, editor, this, "replace").open();
        } else {
          new obsidian.Notice("请先选择文本");
        }
      }
    });
    this.addCommand({
      id: "open-openrouter-prompt-insert",
      name: "调用AI生成并插入内容",
      editorCallback: (editor) => {
        const selectedText = editor.getSelection();
        if (selectedText) {
          new PromptModal(this.app, editor, this, "insert").open();
        } else {
          new obsidian.Notice("请先选择文本");
        }
      }
    });
    this.addCommand({
      id: "open-openrouter-prompt-direct",
      name: "直接调用AI生成内容",
      editorCallback: (editor) => {
        new PromptModal(this.app, editor, this, "direct").open();
      }
    });
    this.addCommand({
      id: "generate-image-direct",
      name: "直接生成图片",
      editorCallback: (editor) => {
        new ImageGenerationModal(this.app, editor, this, "").open();
      }
    });
    this.addCommand({
      id: "embedding-e2e-test",
      name: "嵌入端到端测试（Gemini vs OpenRouter）",
      editorCallback: async (editor) => {
        const selectedText = editor.getSelection();
        const text = selectedText || "test";
        const report = await this.runEmbeddingE2ETest(text);
        const format = (provider) => {
          const result = report.results.find((item) => item.provider === provider);
          return result?.ok ? String(result.dimensions) + " 维" : "未通过";
        };
        new obsidian.Notice("嵌入测试 · Gemini " + format("gemini") + " · OpenRouter " + format("openrouter"), 5e3);
      }
    });
    this.addSettingTab(new OpenRouterSettingTab(this.app, this));
    this.startAllScheduledTasks();
    this.settings.quickGenerateSettings?.forEach((setting) => {
      this.addCommand({
        id: `quick-generate-${setting.id}`,
        name: `快速生成: ${setting.name}`,
        editorCallback: async (editor) => {
          await this.handleQuickGenerate(editor, setting);
        }
      });
    });
    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file) => {
        menu.addItem((item) => {
          item.setTitle("复制路径").setIcon("copy").onClick(async () => {
            const vaultPath = this.app.vault.adapter.basePath || "";
            const fullPath = vaultPath ? `${vaultPath}\\${file.path.replace(/\//g, "\\")}` : file.path;
            await navigator.clipboard.writeText(fullPath);
            new obsidian.Notice("已复制绝对路径: " + fullPath);
          });
        });
        menu.addItem((item) => {
          item.setTitle("复制相对路径").setIcon("copy").onClick(async () => {
            const relativePath = file.path;
            await navigator.clipboard.writeText(relativePath);
            new obsidian.Notice("已复制相对路径: " + relativePath);
          });
        });
        if (file instanceof obsidian.TFolder && obsidian.Platform.isWin) {
          for (const [title, icon, withIflow] of [
            ["在终端中打开", "terminal", false],
            ["在 iflow 中打开", "external-link", true]
          ]) {
            menu.addItem((item) => item.setTitle(title).setIcon(icon).onClick(() => {
              const cwd = this.app.vault.adapter.getFullPath(file.path);
              const args = ["-NoProfile", "-NoExit"];
              if (withIflow) args.push("-Command", "& iflow");
              const child = spawn("powershell.exe", args, { cwd, detached: true, stdio: "ignore" });
              child.on("error", () => new obsidian.Notice("无法打开终端，请确认 PowerShell 已安装"));
              child.unref();
            }));
          }
        }
      })
    );
    this.registerEvent(
      this.app.vault.on("modify", async (file) => {
        if (file instanceof obsidian.TFile && file.extension === "md") {
          await this.handleFileChange(file);
        }
      })
    );
    this.registerEvent(
      this.app.vault.on("create", async (file) => {
        if (file instanceof obsidian.TFile && file.extension === "md") {
          await this.handleFileChange(file);
        }
      })
    );
    this.registerEvent(
      this.app.vault.on("delete", async (file) => {
        if (file instanceof obsidian.TFile && file.extension === "md") {
          await this.handleFileDelete(file);
        }
      })
    );
    this.restartLocalBridge();
  }
  restartLocalBridge() {
    this.server?.close();
    this.server = void 0;
    if (!this.settings.localBridgeToken) return;
    this.server = createLocalBridge(this);
    this.server.on("error", () => new obsidian.Notice("无法启动本地接口，请检查端口 27123"));
    this.server.listen(27123, "127.0.0.1");
  }
  async setAutomationLicense(code) {
    const token = code.trim();
    if (token && !verifyAutomationLicense(token)) return false;
    const previous = this.settings.automationLicense;
    this.settings.automationLicense = token;
    try {
      await this.saveSettings();
    } catch (error) {
      this.settings.automationLicense = previous;
      throw error;
    }
    this.stopAllScheduledTasks();
    this.stopKnowledgeBaseAutoUpdate();
    this.automationAuthorized = Boolean(token);
    this.startAllScheduledTasks();
    this.startKnowledgeBaseAutoUpdate();
    return true;
  }
  async onunload() {
    this.automationAuthorized = false;
    for (const child of this.cliProcesses) child.kill();
    this.cliProcesses.clear();
    if (this.server) {
      this.server.close();
    }
    this.stopKnowledgeBaseAutoUpdate();
    this.stopAllScheduledTasks();
  }
  // 启动所有定时任务
  startAllScheduledTasks() {
    if (this.settings.scheduledTasks) {
      this.settings.scheduledTasks.forEach((task) => {
        this.startScheduledTask(task);
      });
    }
  }
  // 停止所有定时任务
  stopAllScheduledTasks() {
    this.tasks.forEach((timer) => clearTimeout(timer));
    this.tasks.clear();
  }
  // 启动单个定时任务
  startScheduledTask(task) {
    if (!this.automationAuthorized) return;
    if (this.tasks.has(task.id)) {
      clearTimeout(this.tasks.get(task.id));
    }
    const scheduleNextRun = () => {
      if (!this.automationAuthorized) return;
      const now = /* @__PURE__ */ new Date();
      let nextRun;
      if (task.scheduleType === "once") {
        nextRun = new Date(task.dateTime);
        if (nextRun <= now) {
          return;
        }
      } else {
        const [scheduledHour, scheduledMinute] = task.schedule.split(":").map(Number);
        nextRun = new Date(now);
        nextRun.setHours(scheduledHour, scheduledMinute, 0, 0);
        if (nextRun <= now) {
          nextRun.setDate(nextRun.getDate() + 1);
        }
      }
      const delay = nextRun.getTime() - now.getTime();
      if (!Number.isFinite(delay)) return;
      const timer = setTimeout(async () => {
        if (!this.automationAuthorized || this.tasks.get(task.id) !== timer) return;
        if (Date.now() < nextRun.getTime()) {
          scheduleNextRun();
          return;
        }
        const isCurrent = () => this.automationAuthorized && this.tasks.get(task.id) === timer;
        try {
          const sourceFile = this.app.vault.getAbstractFileByPath(task.sourcePath);
          if (!sourceFile || !(sourceFile instanceof obsidian.TFile)) {
            throw new Error(`源文件不存在: ${task.sourcePath}`);
          }
          const content = await this.app.vault.read(sourceFile);
          let contextContent = content;
          const dataviewRegex = /```dataview\n([\s\S]*?)```/;
          const dataviewMatch = content.match(dataviewRegex);
          if (dataviewMatch) {
            try {
              const dataviewApi = this.app.plugins.plugins.dataview?.api;
              if (!dataviewApi) {
                throw new Error("Dataview 插件未安装或未启用");
              }
              const pages = await dataviewApi.query(dataviewMatch[1]);
              if (pages.successful) {
                let relatedContent = "";
                const fileLinks = [];
                const tableData = pages.value.values;
                for (const row of tableData) {
                  const link = row.file?.link || row[0];
                  if (link) {
                    let fileName2 = link;
                    if (typeof fileName2 === "object" && fileName2.path) {
                      fileName2 = fileName2.path;
                    }
                    if (fileName2.startsWith("[[") && fileName2.endsWith("]]")) {
                      fileName2 = fileName2.slice(2, -2);
                    }
                    fileLinks.push(fileName2);
                  }
                }
                for (const fileName2 of fileLinks) {
                  const file = this.app.vault.getFiles().find((f) => f.basename === fileName2 || f.path === fileName2);
                  if (file) {
                    const fileContent = await this.app.vault.read(file);
                    relatedContent += `
---
## ${file.basename}
${fileContent}
`;
                  }
                }
                contextContent = contextContent.replace(
                  dataviewMatch[0],
                  relatedContent ? `数据视图查询结果的相关文章内容：${relatedContent}` : ""
                );
              }
            } catch (error) {
              console.error("处理 Dataview 查询时出错:", error);
            }
          }
          const wikiLinkRegex = /\[\[(.*?)\]\]/g;
          const matches = contextContent.match(wikiLinkRegex);
          if (matches) {
            for (const match of matches) {
              const fileName2 = match.slice(2, -2);
              const file = this.app.vault.getFiles().find((f) => f.basename === fileName2);
              if (file) {
                try {
                  const fileContent = await this.app.vault.read(file);
                  contextContent = contextContent.replace(
                    match,
                    `${fileName2}的内容：
${fileContent}
`
                  );
                } catch (error) {
                  console.error(`读取文件 ${fileName2} 失败:`, error);
                }
              }
            }
          }
          if (!isCurrent()) return;
          const generatedContent = await this.generateAIContent(contextContent, task.model);
          if (!isCurrent()) return;
          let fileName;
          if (task.customFileName) {
            fileName = task.customFileName.replace("{YYYY}", nextRun.getFullYear()).replace("{MM}", String(nextRun.getMonth() + 1).padStart(2, "0")).replace("{DD}", String(nextRun.getDate()).padStart(2, "0")).replace("{HH}", String(nextRun.getHours()).padStart(2, "0")).replace("{mm}", String(nextRun.getMinutes()).padStart(2, "0"));
          } else {
            fileName = [
              nextRun.getFullYear(),
              String(nextRun.getMonth() + 1).padStart(2, "0"),
              String(nextRun.getDate()).padStart(2, "0"),
              String(nextRun.getHours()).padStart(2, "0"),
              String(nextRun.getMinutes()).padStart(2, "0")
            ].join("-");
          }
          const targetPath = `${task.targetPath}/${fileName}.md`;
          const targetFile = this.app.vault.getAbstractFileByPath(targetPath);
          if (targetFile) {
            await this.app.vault.modify(targetFile, generatedContent);
          } else {
            await this.app.vault.create(targetPath, generatedContent);
          }
          if (isCurrent() && this.settings.emailEnabled && this.settings.emailTo && task.sendEmail !== false) {
            try {
              const div = document.createElement("div");
              await obsidian.MarkdownRenderer.render(this.app, generatedContent, div, targetPath, this);
              if (!isCurrent()) return;
              const heading = document.createElement("h1");
              heading.textContent = "定时任务 " + task.name + " 执行成功";
              const htmlBody = heading.outerHTML + "<hr>" + div.innerHTML;
              await this.sendEmail(this.settings.emailTo, `Obsidian AI 定时任务: ${task.name}`, htmlBody);
              new obsidian.Notice(`邮件已发送至 ${this.settings.emailTo}`);
            } catch (emailError) {
              console.error("发送邮件失败:", emailError);
              new obsidian.Notice(`发送邮件失败: ${emailError.message}`);
            }
          }
          new obsidian.Notice(`定时任务 "${task.name}" 执行成功`);
          if (!isCurrent()) return;
          if (task.scheduleType === "daily") {
            scheduleNextRun();
          } else {
            const taskIndex = this.settings.scheduledTasks.findIndex((t) => t.id === task.id);
            if (taskIndex !== -1) {
              this.settings.scheduledTasks.splice(taskIndex, 1);
              await this.saveSettings();
            }
            this.tasks.delete(task.id);
          }
        } catch (error) {
          if (!isCurrent()) return;
          console.error(`定时任务 "${task.name}" 执行失败:`, error);
          new obsidian.Notice(`定时任务 "${task.name}" 执行失败: ${error.message}`);
          if (task.scheduleType === "daily") {
            scheduleNextRun();
          }
        }
      }, Math.min(delay, 2147483647));
      this.tasks.set(task.id, timer);
    };
    scheduleNextRun();
  }
  // 修改 generateAIContent 方法的参数
  async generateAIContent(prompt, model = this.settings.defaultModel) {
    model = this.resolveModelAlias(model);
    const selectedModelInfo = [...BUILT_IN_MODELS, ...this.settings.customModels].find((m) => m.value === model);
    if (!selectedModelInfo) {
      throw new Error("未找到选择的模型");
    }
    switch (selectedModelInfo.provider) {
      case "codex-cli":
      case "opencode-cli":
        return generateWithCli(
          selectedModelInfo.provider.replace("-cli", ""),
          prompt,
          this.settings,
          this.cliProcesses
        );
      case "openai-compatible":
        const providerConfig = this.getOpenAICompatibleProvider(selectedModelInfo.customProviderId);
        if (!providerConfig) {
          throw new Error("请先为该模型绑定 OpenAI 兼容供应商");
        }
        if (!providerConfig.apiBaseUrl) {
          throw new Error(`供应商 ${providerConfig.name || ""} 未设置 URL`);
        }
        if (!providerConfig.apiKey) {
          throw new Error(`供应商 ${providerConfig.name || ""} 未设置 API Key`);
        }
        const compatibleResponse = await this.generateWithOpenAICompatible(
          prompt,
          selectedModelInfo.value,
          providerConfig
        );
        if (!compatibleResponse?.choices?.length) {
          throw new Error("OpenAI兼容接口返回了无效的数据");
        }
        return compatibleResponse.choices[0].message.content;
      case "siliconflow":
        if (!this.settings.siliconFlowApiKey) {
          throw new Error("请先设置 SiliconFlow API Key");
        }
        const siliconFlowResponse = await this.generateWithSiliconFlow(prompt, selectedModelInfo.value);
        if (!siliconFlowResponse || !siliconFlowResponse.choices || !siliconFlowResponse.choices.length) {
          console.error("SiliconFlow 响应异常:", siliconFlowResponse);
          throw new Error("SiliconFlow API 返回了无效的数据，请查看控制台日志");
        }
        return siliconFlowResponse.choices[0].message.content;
      case "gemini":
        if (!this.settings.geminiApiKey) {
          throw new Error("请先设置 Gemini API Key");
        }
        const geminiResponse = await this.generateWithGemini(prompt, selectedModelInfo.value);
        return geminiResponse.choices[0].message.content;
      case "deepseek":
        if (!this.settings.deepseekApiKey) {
          throw new Error("请先设置 Deepseek API Key");
        }
        const deepseekResponse = await this.generateWithDeepseek(prompt, selectedModelInfo.value);
        return deepseekResponse.choices[0].message.content;
      case "openrouter":
      default:
        if (!this.settings.openrouterApiKey) {
          throw new Error("请先设置 OpenRouter API Key");
        }
        const openrouterResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${this.settings.openrouterApiKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "http://localhost:8080",
            "X-Title": "Obsidian OpenRouter Plugin"
          },
          body: JSON.stringify({
            model: selectedModelInfo.value,
            messages: [{
              role: "user",
              content: prompt
            }]
          })
        });
        if (!openrouterResponse.ok) throw new Error(`OpenRouter 请求失败 (${openrouterResponse.status})`);
        const data = await openrouterResponse.json();
        if (!data.choices?.[0]?.message?.content) throw new Error("OpenRouter 未返回文本");
        return data.choices[0].message.content;
    }
  }
  /**
   * 生成图片的核心方法
   * @param {string} prompt - 图片生成提示词
   * @param {string} model - 图片生成模型
   * @param {Object} options - 生成选项
   * @returns {Promise<Array>} 返回生成的图片数据数组
   */
  async generateImage(prompt, model = null, options = {}) {
    if (model) model = this.resolveModelAlias(model);
    const imageModel = model || this.settings.defaultImageModel;
    if ((imageModel.includes("gemini") || imageModel.includes("imagen") || imageModel.includes("veo")) && !this.settings.geminiApiKey) {
      throw new Error("请先设置 Gemini API Key");
    }
    if ((imageModel.includes("Kolors") || imageModel.includes("Qwen-Image")) && !this.settings.siliconFlowApiKey) {
      throw new Error("请先设置 SiliconFlow API Key");
    }
    const config = {
      numberOfImages: options.numberOfImages || this.settings.numberOfImages || 1,
      imageSize: options.imageSize || this.settings.imageSize || "1K",
      aspectRatio: options.aspectRatio || this.settings.aspectRatio || "1:1"
    };
    try {
      let images = [];
      if (imageModel.includes("imagen")) {
        images = await this.generateWithImagen(prompt, config, imageModel);
      } else if (imageModel.includes("veo")) {
        images = await this.generateWithVeo(prompt, config, imageModel);
      } else if (imageModel.includes("gemini") && (imageModel.includes("image") || imageModel.includes("nano-banana"))) {
        images = await this.generateWithGeminiImage(prompt, config, imageModel);
      } else if (imageModel.includes("Kolors") || imageModel.includes("Qwen-Image")) {
        images = await this.generateWithSiliconFlowImage(prompt, config, imageModel);
      } else {
        images = await this.generateWithGenericModel(prompt, config, imageModel);
      }
      if (images && images.length > 0) {
        const savedPaths = await this.saveGeneratedImages(images, "ai_generated");
        if (savedPaths && savedPaths.length > 0) {
          return {
            success: true,
            imagePath: savedPaths[0],
            // 返回第一张图片的路径
            allPaths: savedPaths
            // 返回所有图片路径
          };
        }
      }
      return {
        success: false,
        error: "没有生成任何图片"
      };
    } catch (error) {
      console.error("图片生成失败:", error);
      return {
        success: false,
        error: error.message
      };
    }
  }
  /**
   * 使用 Imagen 模型生成图片
   * @param {string} prompt - 图片生成提示词
   * @param {Object} config - 生成配置
   * @param {string} model - 具体的模型名称
   * @returns {Promise<Array>} 返回生成的图片数据数组
   */
  async generateWithImagen(prompt, config, model = "imagen-4.0-generate-001") {
    const apiEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:predict`;
    const response = await fetch(apiEndpoint, {
      method: "POST",
      headers: {
        "x-goog-api-key": this.settings.geminiApiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        instances: [
          {
            prompt
          }
        ],
        parameters: {
          sampleCount: config.numberOfImages,
          imageSize: config.imageSize,
          aspectRatio: config.aspectRatio,
          // 添加人物生成设置，默认允许成人但不允许儿童
          personGeneration: "allow_adult"
        }
      })
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Imagen API 错误: ${errorData.error?.message || response.statusText}`);
    }
    const data = await response.json();
    const images = [];
    if (data.predictions && Array.isArray(data.predictions)) {
      for (const prediction of data.predictions) {
        if (prediction.bytesBase64Encoded) {
          images.push({
            imageBytes: prediction.bytesBase64Encoded,
            mimeType: prediction.mimeType || "image/png"
          });
        }
      }
    }
    return images;
  }
  /**
   * 使用 Gemini 原生图片生成
   * @param {string} prompt - 图片生成提示词
   * @param {Object} config - 生成配置
   * @param {string} model - 具体的模型名称
   * @returns {Promise<Array>} 返回生成的图片数据数组
   */
  async generateWithGeminiImage(prompt, config, model = "gemini-3.1-flash-image") {
    model = this.resolveModelAlias(model);
    const apiEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const response = await fetch(apiEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": this.settings.geminiApiKey
      },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: `Generate an image: ${prompt}`
          }]
        }]
      })
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Gemini 图片生成 API 错误: ${errorData.error?.message || response.statusText}`);
    }
    const data = await response.json();
    const images = [];
    if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) {
      for (const part of data.candidates[0].content.parts) {
        if (part.inlineData) {
          images.push({
            imageBytes: part.inlineData.data,
            mimeType: part.inlineData.mimeType
          });
        }
      }
    }
    return images;
  }
  /**
   * 使用 Veo 模型生成视频/图片
   * @param {string} prompt - 生成提示词
   * @param {Object} config - 生成配置
   * @param {string} model - 具体的模型名称
   * @returns {Promise<Array>} 返回生成的数据数组
   */
  async generateWithVeo(prompt, config, model) {
    const apiEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const requestBody = {
      contents: [{
        parts: [{
          text: `Generate a video/image: ${prompt}`
        }]
      }]
    };
    const response = await fetch(apiEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": this.settings.geminiApiKey
      },
      body: JSON.stringify(requestBody)
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Veo API 错误: ${errorData.error?.message || response.statusText}`);
    }
    const data = await response.json();
    const media = [];
    if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) {
      for (const part of data.candidates[0].content.parts) {
        if (part.inlineData) {
          media.push({
            imageBytes: part.inlineData.data,
            mimeType: part.inlineData.mimeType
          });
        }
      }
    }
    return media;
  }
  /**
   * 使用通用模型尝试图片生成
   * @param {string} prompt - 图片生成提示词
   * @param {Object} config - 生成配置
   * @param {string} model - 具体的模型名称
   * @returns {Promise<Array>} 返回生成的图片数据数组
   */
  async generateWithGenericModel(prompt, config, model) {
    const endpoints = [
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:predict`
    ];
    for (let i = 0; i < endpoints.length; i++) {
      const apiEndpoint = endpoints[i];
      try {
        const requestBody = i === 0 ? {
          contents: [{
            parts: [{
              text: `Generate an image: ${prompt}`
            }]
          }]
        } : {
          instances: [{
            prompt
          }],
          parameters: {
            sampleCount: config.numberOfImages,
            imageSize: config.imageSize,
            aspectRatio: config.aspectRatio
          }
        };
        const response = await fetch(apiEndpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": this.settings.geminiApiKey
          },
          body: JSON.stringify(requestBody)
        });
        if (response.ok) {
          const data = await response.json();
          let images = [];
          if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) {
            for (const part of data.candidates[0].content.parts) {
              if (part.inlineData) {
                images.push({
                  imageBytes: part.inlineData.data,
                  mimeType: part.inlineData.mimeType
                });
              }
            }
          }
          if (data.predictions && data.predictions.length > 0) {
            images = data.predictions;
          }
          if (images.length > 0) {
            return images;
          }
        } else {
          const errorData = await response.json();
          console.error(`端点 ${i + 1} 错误:`, errorData);
        }
      } catch (error) {
        console.error(`端点 ${i + 1} 异常:`, error.message);
      }
    }
    throw new Error(`所有端点都失败了，模型 ${model} 可能不支持图片生成`);
  }
  /**
   * 保存生成的图片到指定路径
   * @param {Array} images - 图片数据数组
   * @param {string} baseName - 基础文件名
   * @returns {Promise<Array>} 返回保存的文件路径数组
   */
  async saveGeneratedImages(images, baseName = "generated_image") {
    const savedPaths = [];
    const imagePath = this.settings.imageGenerationPath || "images";
    const imageFolder = this.app.vault.getAbstractFileByPath(imagePath);
    if (!imageFolder) {
      await this.app.vault.createFolder(imagePath);
    }
    for (let i = 0; i < images.length; i++) {
      const image = images[i];
      const timestamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
      const fileName = `${baseName}_${timestamp}_${i + 1}.png`;
      const filePath = `${imagePath}/${fileName}`;
      try {
        let imageBytes;
        if (image.imageBytes) {
          imageBytes = image.imageBytes;
        } else if (image.image && image.image.imageBytes) {
          imageBytes = image.image.imageBytes;
        } else {
          console.warn("无法找到图片数据");
          continue;
        }
        const binaryString = atob(imageBytes);
        const bytes = new Uint8Array(binaryString.length);
        for (let j = 0; j < binaryString.length; j++) {
          bytes[j] = binaryString.charCodeAt(j);
        }
        await this.app.vault.createBinary(filePath, bytes.buffer);
        savedPaths.push(filePath);
        new obsidian.Notice(`图片已保存: ${fileName}`);
      } catch (error) {
        console.error(`保存图片失败: ${error.message}`);
        new obsidian.Notice(`保存图片失败: ${error.message}`);
      }
    }
    return savedPaths;
  }
  /**
   * 保存生成的音频文件
   * @param {ArrayBuffer} audioBuffer - 音频数据
   * @param {string} baseName - 基础文件名
   * @param {string} extension - 文件扩展名
   * @returns {Promise<string>} 返回保存的文件路径
   */
  async saveGeneratedAudio(audioBuffer, baseName = "generated_speech", extension = "mp3") {
    const audioPath = this.settings.imageGenerationPath || "audio";
    const folder = this.app.vault.getAbstractFileByPath(audioPath);
    if (!folder) {
      await this.app.vault.createFolder(audioPath);
    }
    const timestamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
    const fileName = `${baseName}_${timestamp}.${extension}`;
    const filePath = `${audioPath}/${fileName}`;
    try {
      await this.app.vault.createBinary(filePath, audioBuffer);
      new obsidian.Notice(`音频已保存: ${fileName}`);
      return filePath;
    } catch (error) {
      console.error(`保存音频失败: ${error.message}`);
      new obsidian.Notice(`保存音频失败: ${error.message}`);
      throw error;
    }
  }
  /**
   * 创建知识库
   * @param {Object} knowledgeBaseConfig - 知识库配置
   * @returns {Promise<string>} 返回知识库ID
   */
  async createKnowledgeBase(knowledgeBaseConfig) {
    const { name, path, vectorPath, embeddingProvider, embeddingModel, autoUpdate, updateFrequency } = knowledgeBaseConfig;
    const id = `kb_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const vectorFolder = this.app.vault.getAbstractFileByPath(vectorPath);
    if (!vectorFolder) {
      await this.app.vault.createFolder(vectorPath);
    }
    const knowledgeBase = {
      id,
      name,
      path,
      embeddingProvider,
      embeddingModel,
      vectorPath,
      autoUpdate: autoUpdate !== false,
      // 默认启用
      updateFrequency: updateFrequency || this.settings.defaultUpdateFrequency,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      lastUpdated: (/* @__PURE__ */ new Date()).toISOString()
    };
    if (!this.settings.knowledgeBases) {
      this.settings.knowledgeBases = [];
    }
    this.settings.knowledgeBases.push(knowledgeBase);
    await this.saveSettings();
    await this.updateKnowledgeBase(id);
    if (knowledgeBase.autoUpdate && this.settings.enableKnowledgeBaseAutoUpdate) {
      this.startKnowledgeBaseTimer(knowledgeBase);
    }
    new obsidian.Notice(`知识库 "${name}" 创建成功`);
    return id;
  }
  /**
   * 启动知识库自动更新
   */
  canAutoUpdateKnowledgeBase(kb) {
    return this.automationAuthorized && this.settings.enableKnowledgeBaseAutoUpdate === true && (!kb || kb.autoUpdate !== false);
  }
  startKnowledgeBaseAutoUpdate() {
    if (!this.canAutoUpdateKnowledgeBase()) return;
    this.settings.knowledgeBases?.forEach((kb) => {
      if (kb.autoUpdate !== false) {
        this.startKnowledgeBaseTimer(kb);
      }
    });
  }
  /**
   * 停止知识库自动更新
   */
  stopKnowledgeBaseAutoUpdate() {
    if (this.knowledgeBaseTimers) {
      this.knowledgeBaseTimers.forEach((timer, kbId) => {
        clearInterval(timer);
      });
      this.knowledgeBaseTimers.clear();
    }
  }
  /**
   * 为单个知识库启动定时器
   */
  startKnowledgeBaseTimer(kb) {
    if (!this.canAutoUpdateKnowledgeBase(kb)) return;
    if (!this.knowledgeBaseTimers) {
      this.knowledgeBaseTimers = /* @__PURE__ */ new Map();
    }
    if (this.knowledgeBaseTimers.has(kb.id)) {
      clearInterval(this.knowledgeBaseTimers.get(kb.id));
    }
    const intervalMs = (kb.updateFrequency || this.settings.defaultUpdateFrequency) * 60 * 1e3;
    const timer = setInterval(async () => {
      if (!this.canAutoUpdateKnowledgeBase(kb) || this.knowledgeBaseTimers.get(kb.id) !== timer) return;
      try {
        await this.updateKnowledgeBase(kb.id, false, () => this.canAutoUpdateKnowledgeBase(kb) && this.knowledgeBaseTimers.get(kb.id) === timer);
      } catch (error) {
        console.error(`自动更新知识库 ${kb.name} 失败:`, error);
      }
    }, intervalMs);
    this.knowledgeBaseTimers.set(kb.id, timer);
  }
  /**
   * 停止单个知识库的定时器
   */
  stopKnowledgeBaseTimer(kbId) {
    if (this.knowledgeBaseTimers && this.knowledgeBaseTimers.has(kbId)) {
      clearInterval(this.knowledgeBaseTimers.get(kbId));
      this.knowledgeBaseTimers.delete(kbId);
    }
  }
  /**
   * 更新知识库（智能增量更新）
   * @param {string} knowledgeBaseId - 知识库ID
   * @param {boolean} forceUpdate - 是否强制更新所有文件
   */
  async updateKnowledgeBase(knowledgeBaseId, forceUpdate = false, isAllowed = () => true) {
    const kb = this.settings.knowledgeBases?.find((k) => k.id === knowledgeBaseId);
    if (!kb) {
      throw new Error("知识库不存在");
    }
    try {
      const folder = this.app.vault.getAbstractFileByPath(kb.path);
      if (!folder || !(folder instanceof obsidian.TFolder)) {
        throw new Error("知识库路径不存在或不是文件夹");
      }
      const vectorFolder = this.app.vault.getAbstractFileByPath(kb.vectorPath);
      if (!vectorFolder) {
        await this.app.vault.createFolder(kb.vectorPath);
      }
      const files = this.app.vault.getMarkdownFiles().filter(
        (file) => file.path.startsWith(kb.path + "/") && !file.path.includes("/.vectors/") && !file.path.startsWith(kb.vectorPath + "/")
      );
      if (!kb.fileTracker) {
        kb.fileTracker = {};
      }
      let updatedCount = 0;
      let skippedCount = 0;
      for (const file of files) {
        const needsUpdate = forceUpdate || await this.checkFileNeedsUpdate(file, kb);
        if (needsUpdate) {
          if (!isAllowed()) return;
          await this.processFileForKnowledgeBase(file, kb);
          updatedCount++;
        } else {
          skippedCount++;
        }
      }
      if (!isAllowed()) return;
      const deletedCount = await this.cleanupDeletedFileVectors(kb, files);
      if (!forceUpdate && updatedCount === 0 && deletedCount === 0) {
        return;
      }
      kb.lastUpdated = (/* @__PURE__ */ new Date()).toISOString();
      await this.saveSettings();
      const message = forceUpdate ? `知识库 "${kb.name}" 强制更新完成，处理了 ${updatedCount} 个文件` : `知识库 "${kb.name}" 增量更新完成，更新了 ${updatedCount} 个文件，跳过了 ${skippedCount} 个未变化文件`;
      new obsidian.Notice(message);
    } catch (error) {
      console.error("更新知识库失败:", error);
      new obsidian.Notice(`更新知识库失败: ${error.message}`);
    }
  }
  /**
   * 检查文件是否需要更新
   * @param {TFile} file - 文件对象
   * @param {Object} knowledgeBase - 知识库配置
   * @returns {Promise<boolean>} 是否需要更新
   */
  async checkFileNeedsUpdate(file, knowledgeBase) {
    try {
      const currentMtime = file?.stat && typeof file.stat.mtime === "number" ? file.stat.mtime : (await this.app.vault.adapter.stat(file.path)).mtime;
      if (!knowledgeBase.fileTracker) {
        knowledgeBase.fileTracker = {};
      }
      const fileTracker = knowledgeBase.fileTracker[file.path];
      if (!fileTracker) {
        return true;
      }
      if (currentMtime > fileTracker.lastProcessed) {
        return true;
      }
      const vectorExists = await this.checkVectorFilesExist(file, knowledgeBase);
      if (!vectorExists) {
        return true;
      }
      return false;
    } catch (error) {
      console.error(`检查文件 ${file.path} 更新状态失败:`, error);
      return true;
    }
  }
  /**
   * 检查向量文件是否存在
   * @param {TFile} file - 文件对象
   * @param {Object} knowledgeBase - 知识库配置
   * @returns {Promise<boolean>} 向量文件是否存在
   */
  async checkVectorFilesExist(file, knowledgeBase) {
    try {
      const vectorFiles = await this.app.vault.adapter.list(knowledgeBase.vectorPath);
      const fileBaseName = file.basename;
      const expectedPrefix = `${fileBaseName}_chunk_`;
      const hasVectorFiles = vectorFiles.files.some(
        (vectorFile) => (vectorFile.split("/").pop() || vectorFile).startsWith(expectedPrefix) && vectorFile.endsWith(".json")
      );
      return hasVectorFiles;
    } catch (error) {
      console.error(`检查向量文件存在性失败:`, error);
      return false;
    }
  }
  /**
   * 清理已删除文件的向量
   * @param {Object} knowledgeBase - 知识库配置
   * @param {Array} currentFiles - 当前存在的文件列表
   */
  async cleanupDeletedFileVectors(knowledgeBase, currentFiles) {
    try {
      const currentFilePaths = new Set(currentFiles.map((f) => f.path));
      const fileTracker = knowledgeBase.fileTracker || {};
      const deletedFiles = Object.keys(fileTracker).filter(
        (filePath) => !currentFilePaths.has(filePath)
      );
      for (const deletedFilePath of deletedFiles) {
        const fileName = deletedFilePath.split("/").pop().replace(".md", "");
        await this.deleteFileVectorsByName(fileName, knowledgeBase);
        delete knowledgeBase.fileTracker[deletedFilePath];
      }
      return deletedFiles.length;
    } catch (error) {
      console.error("清理已删除文件向量失败:", error);
      return 0;
    }
  }
  /**
   * 根据文件名删除向量文件
   * @param {string} fileName - 文件名（不含扩展名）
   * @param {Object} knowledgeBase - 知识库配置
   */
  async deleteFileVectorsByName(fileName, knowledgeBase) {
    try {
      const vectorFiles = await this.app.vault.adapter.list(knowledgeBase.vectorPath);
      const expectedPrefix = `${fileName}_chunk_`;
      for (const vectorFileName of vectorFiles.files) {
        const base = vectorFileName.split("/").pop() || vectorFileName;
        if (base.startsWith(expectedPrefix) && vectorFileName.endsWith(".json")) {
          try {
            await this.app.vault.adapter.remove(vectorFileName);
          } catch (error) {
            console.error(`删除向量文件 ${vectorFileName} 失败:`, error);
          }
        }
      }
    } catch (error) {
      console.error(`删除文件 ${fileName} 的向量数据失败:`, error);
    }
  }
  /**
   * 处理单个文件的向量化
   * @param {TFile} file - 文件对象
   * @param {Object} knowledgeBase - 知识库配置
   */
  async processFileForKnowledgeBase(file, knowledgeBase) {
    try {
      await this.deleteFileVectors(file, knowledgeBase);
      const content = await this.app.vault.read(file);
      const chunks = this.splitTextIntoChunks(content, 1e3, 200);
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const embedding = await this.generateEmbedding(chunk, knowledgeBase.embeddingProvider, knowledgeBase.embeddingModel);
        const vectorData = {
          id: `${file.path}_chunk_${i}`,
          filePath: file.path,
          fileName: file.basename,
          chunkIndex: i,
          content: chunk,
          embedding,
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        const vectorFileName = `${file.basename}_chunk_${i}.json`;
        const vectorFilePath = `${knowledgeBase.vectorPath}/${vectorFileName}`;
        await this.app.vault.adapter.write(vectorFilePath, JSON.stringify(vectorData, null, 2));
      }
      const fileStat = await this.app.vault.adapter.stat(file.path);
      if (!knowledgeBase.fileTracker) {
        knowledgeBase.fileTracker = {};
      }
      knowledgeBase.fileTracker[file.path] = {
        lastProcessed: fileStat.mtime,
        chunkCount: chunks.length,
        processedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
    } catch (error) {
      console.error(`处理文件 ${file.path} 失败:`, error);
      throw error;
    }
  }
  /**
   * 分割文本为块
   * @param {string} text - 原始文本
   * @param {number} chunkSize - 块大小
   * @param {number} overlap - 重叠大小
   * @returns {Array<string>} 文本块数组
   */
  splitTextIntoChunks(text, chunkSize = 1e3, overlap = 200) {
    const chunks = [];
    let start = 0;
    while (start < text.length) {
      let end = start + chunkSize;
      if (end < text.length) {
        const lastPeriod = text.lastIndexOf(".", end);
        const lastNewline = text.lastIndexOf("\n", end);
        const lastSpace = text.lastIndexOf(" ", end);
        const breakPoint = Math.max(lastPeriod, lastNewline, lastSpace);
        if (breakPoint > start + chunkSize * 0.5) {
          end = breakPoint + 1;
        }
      }
      chunks.push(text.slice(start, end).trim());
      start = end - overlap;
    }
    return chunks.filter((chunk) => chunk.length > 0);
  }
  /**
   * 生成嵌入向量
   * @param {string} text - 文本内容
   * @param {string} provider - 提供商 (gemini, openrouter, ollama)
   * @param {string} model - 模型名称
   * @returns {Promise<Array<number>>} 嵌入向量
   */
  async generateEmbedding(text, provider, model) {
    switch (provider) {
      case "gemini":
        return await this.generateEmbeddingWithGemini(text, model);
      case "openrouter":
        return await this.generateEmbeddingWithOpenRouter(text, model);
      case "ollama":
        return await this.generateEmbeddingWithOllama(text, model);
      case "siliconflow":
        return await this.generateEmbeddingWithSiliconFlow(text, model);
      default:
        throw new Error(`不支持的嵌入提供商: ${provider}`);
    }
  }
  async parseJsonResponseSafe(response) {
    const responseText = await response.text();
    try {
      return { data: JSON.parse(responseText), responseText };
    } catch (error) {
      return { data: null, responseText };
    }
  }
  async runEmbeddingE2ETest(text) {
    const now = () => typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
    const inputText = typeof text === "string" ? text : String(text ?? "");
    const testCases = [
      { provider: "gemini", model: "text-embedding-004" },
      { provider: "openrouter", model: "google/gemini-embedding-001" }
    ];
    const results = [];
    for (const testCase of testCases) {
      const startedAt = now();
      try {
        const embedding = await this.generateEmbedding(inputText, testCase.provider, testCase.model);
        const endedAt = now();
        results.push({
          provider: testCase.provider,
          model: testCase.model,
          ok: Array.isArray(embedding) && embedding.length > 0,
          dimensions: Array.isArray(embedding) ? embedding.length : 0,
          ms: Math.round((endedAt - startedAt) * 1e3) / 1e3
        });
      } catch (error) {
        const endedAt = now();
        results.push({
          provider: testCase.provider,
          model: testCase.model,
          ok: false,
          dimensions: 0,
          ms: Math.round((endedAt - startedAt) * 1e3) / 1e3,
          error: error?.message || String(error)
        });
      }
    }
    return {
      textLength: inputText.length,
      results,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  /**
   * 使用 Gemini 生成嵌入向量
   */
  async generateEmbeddingWithGemini(text, model = "text-embedding-004") {
    if (!this.settings.geminiApiKey) {
      throw new Error("请先设置 Gemini API Key");
    }
    const apiEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent`;
    const response = await fetch(apiEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": this.settings.geminiApiKey
      },
      body: JSON.stringify({
        content: {
          parts: [{
            text
          }]
        }
      })
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Gemini 嵌入 API 错误: ${errorData.error?.message || response.statusText}`);
    }
    const data = await response.json();
    return data.embedding?.values || [];
  }
  /**
   * 使用 OpenRouter 生成嵌入向量
   */
  async generateEmbeddingWithOpenRouter(text, model = "text-embedding-3-small") {
    if (!this.settings.openrouterApiKey) {
      throw new Error("请先设置 OpenRouter API Key");
    }
    const openRouterApiBaseUrl = "https://openrouter.ai/api/v1";
    const normalizedModel = model.includes("/") ? model : `openai/${model}`;
    const response = await fetch(`${openRouterApiBaseUrl}/embeddings`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${this.settings.openrouterApiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "http://localhost:8080",
        "X-Title": "Obsidian OpenRouter Plugin"
      },
      body: JSON.stringify({
        model: normalizedModel,
        input: [text],
        encoding_format: "float",
        provider: { allow_fallbacks: true }
      })
    });
    const { data, responseText } = await this.parseJsonResponseSafe(response);
    if (!response.ok) {
      const errorMessage = data?.error?.message || data?.message || response.statusText || "未知错误";
      const errorCode = data?.error?.code || data?.code;
      const bodyPreview = typeof responseText === "string" ? responseText.slice(0, 300) : "";
      const suffix = bodyPreview ? ` | body: ${bodyPreview}` : "";
      throw new Error(`OpenRouter 嵌入 API 错误 (${response.status}${errorCode ? `, code=${errorCode}` : ""}): ${errorMessage}${suffix}`);
    }
    const embedding = data?.data?.[0]?.embedding;
    return Array.isArray(embedding) ? embedding : [];
  }
  /**
   * 使用 Ollama 生成嵌入向量
   */
  async generateEmbeddingWithOllama(text, model = "nomic-embed-text") {
    const ollamaUrl = this.settings.ollamaUrl || "http://localhost:11434";
    const response = await fetch(`${ollamaUrl}/api/embeddings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        prompt: text
      })
    });
    if (!response.ok) {
      throw new Error(`Ollama 嵌入 API 错误: ${response.statusText}`);
    }
    const data = await response.json();
    return data.embedding || [];
  }
  /**
   * 在知识库中搜索相关内容
   * @param {string} query - 查询文本
   * @param {string} knowledgeBaseId - 知识库ID
   * @param {number} topK - 返回最相关的K个结果
   * @returns {Promise<Array>} 搜索结果
   */
  async searchKnowledgeBase(query, knowledgeBaseId, topK = 5) {
    const kb = this.settings.knowledgeBases?.find((k) => k.id === knowledgeBaseId);
    if (!kb) {
      throw new Error("知识库不存在");
    }
    try {
      const queryEmbedding = await this.generateEmbedding(query, kb.embeddingProvider, kb.embeddingModel);
      const vectorFiles = await this.app.vault.adapter.list(kb.vectorPath);
      const results = [];
      for (const fileName of vectorFiles.files) {
        if (fileName.endsWith(".json")) {
          try {
            const vectorData = JSON.parse(await this.app.vault.adapter.read(fileName));
            const similarity = this.cosineSimilarity(queryEmbedding, vectorData.embedding);
            results.push({
              ...vectorData,
              similarity
            });
          } catch (error) {
            console.error(`读取向量文件失败: ${fileName}`, error);
          }
        }
      }
      return results.sort((a, b) => b.similarity - a.similarity).slice(0, topK);
    } catch (error) {
      console.error("搜索知识库失败:", error);
      throw error;
    }
  }
  /**
   * 计算余弦相似度
   * @param {Array<number>} vecA - 向量A
   * @param {Array<number>} vecB - 向量B
   * @returns {number} 相似度值 (0-1)
   */
  cosineSimilarity(vecA, vecB) {
    if (vecA.length !== vecB.length) {
      return 0;
    }
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < vecA.length; i++) {
      dotProduct += vecA[i] * vecB[i];
      normA += vecA[i] * vecA[i];
      normB += vecB[i] * vecB[i];
    }
    if (normA === 0 || normB === 0) {
      return 0;
    }
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }
  /**
   * 处理文件变化（创建或修改）
   * @param {TFile} file - 变化的文件
   */
  async handleFileChange(file) {
    if (!this.kbEventReady || !this.canAutoUpdateKnowledgeBase()) {
      return;
    }
    if (!this.settings.knowledgeBases || this.settings.knowledgeBases.length === 0) {
      return;
    }
    for (const kb of this.settings.knowledgeBases) {
      if (this.canAutoUpdateKnowledgeBase(kb) && file.path.startsWith(kb.path + "/") && !file.path.includes("/.vectors/")) {
        try {
          const needsUpdate = await this.checkFileNeedsUpdate(file, kb);
          if (!needsUpdate) {
            continue;
          }
          if (!this.canAutoUpdateKnowledgeBase(kb)) return;
          await this.processFileForKnowledgeBase(file, kb);
          kb.lastUpdated = (/* @__PURE__ */ new Date()).toISOString();
          await this.saveSettings();
        } catch (error) {
          console.error(`更新知识库 ${kb.name} 中的文件 ${file.path} 失败:`, error);
        }
      }
    }
  }
  /**
   * 处理文件删除
   * @param {TFile} file - 被删除的文件
   */
  async handleFileDelete(file) {
    if (!this.kbEventReady || !this.canAutoUpdateKnowledgeBase()) {
      return;
    }
    if (!this.settings.knowledgeBases || this.settings.knowledgeBases.length === 0) {
      return;
    }
    for (const kb of this.settings.knowledgeBases) {
      if (this.canAutoUpdateKnowledgeBase(kb) && file.path.startsWith(kb.path + "/") && !file.path.includes("/.vectors/")) {
        try {
          await this.deleteFileVectors(file, kb);
          if (kb.fileTracker && kb.fileTracker[file.path]) {
            delete kb.fileTracker[file.path];
          }
          kb.lastUpdated = (/* @__PURE__ */ new Date()).toISOString();
          await this.saveSettings();
        } catch (error) {
          console.error(`从知识库 ${kb.name} 中删除文件 ${file.path} 的向量失败:`, error);
        }
      }
    }
  }
  /**
   * 删除文件的向量数据
   * @param {TFile} file - 文件对象
   * @param {Object} knowledgeBase - 知识库配置
   */
  async deleteFileVectors(file, knowledgeBase) {
    try {
      const vectorFiles = await this.app.vault.adapter.list(knowledgeBase.vectorPath);
      const fileBaseName = file.basename;
      const expectedPrefix = `${fileBaseName}_chunk_`;
      for (const vectorFileName of vectorFiles.files) {
        const base = vectorFileName.split("/").pop() || vectorFileName;
        if (base.startsWith(expectedPrefix) && vectorFileName.endsWith(".json")) {
          try {
            await this.app.vault.adapter.remove(vectorFileName);
          } catch (error) {
            console.error(`删除向量文件 ${vectorFileName} 失败:`, error);
          }
        }
      }
    } catch (error) {
      console.error(`删除文件 ${file.path} 的向量数据失败:`, error);
    }
  }
  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    for (const key of ["defaultModel", "defaultImageModel"]) {
      this.settings[key] = this.resolveModelAlias(this.settings[key]);
    }
    for (const key of ["scheduledTasks", "quickGenerateSettings"]) {
      this.settings[key] = (this.settings[key] || []).map((item) => ({ ...item, model: this.resolveModelAlias(item.model) }));
    }
    if (!Array.isArray(this.settings.customModels)) {
      this.settings.customModels = [];
    }
    if (!Array.isArray(this.settings.openaiCompatibleProviders)) {
      this.settings.openaiCompatibleProviders = [];
    }
    if (this.settings.openaiCompatibleProviders.length === 1) {
      const providerId = this.settings.openaiCompatibleProviders[0].id;
      this.settings.customModels = this.settings.customModels.map((model) => {
        if (model.provider === "openai-compatible" && !model.customProviderId) {
          return { ...model, customProviderId: providerId };
        }
        return model;
      });
    }
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
  // 只迁移已停用的文本/图片标识，不自动更换知识库向量模型。
  resolveModelAlias(model) {
    const aliases = {
      "google/gemini-flash-2.5": "gemini-3.8-flash",
      "gemini-2.5-flash": "gemini-3.8-flash",
      "gemini-2.5-pro": "gemini-4-argon",
      "gemini-3-pro-preview": "gemini-4-argon",
      "gemini-2.5-flash-image-preview": "gemini-3.1-flash-image",
      "gemini-3-pro-image-preview": "gemini-3-pro-image",
      "nano-banana-pro-preview": "gemini-3-pro-image"
    };
    return aliases[model] || model;
  }
  getOpenAICompatibleProvider(providerId) {
    if (!providerId) {
      return null;
    }
    return this.settings.openaiCompatibleProviders.find((provider) => provider.id === providerId) || null;
  }
  buildOpenAICompatibleEndpoint(apiBaseUrl) {
    const base = (apiBaseUrl || "").trim().replace(/^['"`\s]+|['"`\s]+$/g, "").replace(/\/chat\/completions\/?$/i, "").replace(/\/v1\/?$/i, "").replace(/\/+$/, "");
    return `${base}/chat/completions`;
  }
  /**
   * 根据 DeepSeek 当前 OpenAI 兼容文档，将模型名与推理参数统一转换为标准请求体。
   * 兼容已经弃用但仍可能出现在旧配置中的 `deepseek-chat` 和 `deepseek-reasoner`。
   * @param {string} model - 用户当前选择的模型名称
   * @param {string} prompt - 用户输入的提示词
   * @returns {object} DeepSeek 聊天补全请求体
   */
  buildDeepseekRequestBody(model, prompt) {
    const normalizedModel = (model || "deepseek-v4-flash").trim();
    const requestBody = {
      model: normalizedModel,
      messages: [
        { role: "system", content: "You are a helpful assistant." },
        { role: "user", content: prompt }
      ],
      stream: false
    };
    if (normalizedModel === "deepseek-chat") {
      requestBody.model = "deepseek-v4-flash";
      return requestBody;
    }
    if (normalizedModel === "deepseek-reasoner") {
      requestBody.model = "deepseek-v4-flash";
      requestBody.reasoning_effort = "high";
      requestBody.thinking = { type: "enabled" };
      return requestBody;
    }
    if (normalizedModel === "deepseek-v4-pro") {
      requestBody.reasoning_effort = "high";
      requestBody.thinking = { type: "enabled" };
    }
    return requestBody;
  }
  async generateWithOpenAICompatible(prompt, model, providerConfig) {
    const endpoint = this.buildOpenAICompatibleEndpoint(providerConfig.apiBaseUrl);
    try {
      const response = await obsidian.requestUrl({
        url: endpoint,
        method: "POST",
        headers: {
          "Authorization": `Bearer ${providerConfig.apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model,
          messages: [{
            role: "user",
            content: prompt
          }]
        }),
        throw: false
      });
      if (response.status < 200 || response.status >= 300) {
        const errorData = response.json || {};
        const message = errorData.error?.message || errorData.message || `HTTP ${response.status}`;
        throw new Error(`OpenAI兼容接口错误: ${message}`);
      }
      if (response.json) {
        return response.json;
      }
      try {
        return JSON.parse(response.text || "{}");
      } catch (error) {
        throw new Error("OpenAI兼容接口返回了非 JSON 数据");
      }
    } catch (error) {
      throw new Error(`OpenAI兼容接口请求失败: ${error.message}`);
    }
  }
  async generateWithGemini(prompt, modelName, images = []) {
    modelName = this.resolveModelAlias(modelName);
    const apiEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`;
    try {
      const parts = [{ text: prompt }];
      if (images && images.length > 0) {
        for (const image of images) {
          parts.push({
            inline_data: {
              mime_type: image.mimeType,
              data: image.data
            }
          });
        }
      }
      const response = await fetch(apiEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": this.settings.geminiApiKey
        },
        body: JSON.stringify({
          contents: [{
            parts
          }]
        })
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`Gemini API 错误: ${errorData.error?.message || "未知错误"}`);
      }
      const data = await response.json();
      if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) {
        throw new Error("Gemini API 返回了意外的响应格式");
      }
      const generatedText = data.candidates[0].content.parts.filter((part) => !part.thought).map((part) => part.text || "").join("");
      if (!generatedText) {
        throw new Error("Gemini API 未返回生成的文本");
      }
      return {
        choices: [{
          message: {
            content: generatedText
          }
        }]
      };
    } catch (error) {
      console.error("Gemini API 错误:", error);
      throw error;
    }
  }
  async generateWithDeepseek(prompt, model) {
    const endpoint = this.buildOpenAICompatibleEndpoint("https://api.deepseek.com");
    const requestBody = this.buildDeepseekRequestBody(model, prompt);
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${this.settings.deepseekApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(requestBody)
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`DeepSeek API 错误: ${errorData.error?.message || "未知错误"}`);
    }
    return await response.json();
  }
  async generateWithSiliconFlow(prompt, model) {
    const response = await fetch("https://api.siliconflow.cn/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${this.settings.siliconFlowApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        messages: [
          { "role": "system", "content": "You are a helpful assistant." },
          { "role": "user", "content": prompt }
        ],
        stream: false
      })
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`SiliconFlow API 错误: ${errorData.error?.message || "未知错误"}`);
    }
    const data = await response.json();
    return data;
  }
  async generateWithSiliconFlowImage(prompt, config, model) {
    const response = await fetch("https://api.siliconflow.cn/v1/images/generations", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${this.settings.siliconFlowApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        prompt,
        image_size: config.imageSize === "2K" ? "1024x1024" : "1024x1024",
        // SiliconFlow Kolors usually supports 1024x1024
        num_inference_steps: 20
      })
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`SiliconFlow Image API 错误: ${errorData.error?.message || response.statusText}`);
    }
    const data = await response.json();
    const images = [];
    if (data.data) {
      for (const item of data.data) {
        if (item.url) {
          const imgResp = await fetch(item.url);
          const arrayBuffer = await imgResp.arrayBuffer();
          const base64 = btoa(
            new Uint8Array(arrayBuffer).reduce((data2, byte) => data2 + String.fromCharCode(byte), "")
          );
          images.push({
            imageBytes: base64,
            mimeType: "image/png"
          });
        } else if (item.b64_json) {
          images.push({
            imageBytes: item.b64_json,
            mimeType: "image/png"
          });
        }
      }
    }
    return images;
  }
  async generateEmbeddingWithSiliconFlow(text, model = "Qwen/Qwen3-Embedding-8B") {
    if (!this.settings.siliconFlowApiKey) {
      throw new Error("请先设置 SiliconFlow API Key");
    }
    const response = await fetch("https://api.siliconflow.cn/v1/embeddings", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${this.settings.siliconFlowApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        input: text
      })
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`SiliconFlow Embedding API 错误: ${errorData.error?.message || response.statusText}`);
    }
    const data = await response.json();
    return data.data[0]?.embedding || [];
  }
  async generateWithSiliconFlowVideo(prompt, model) {
    const response = await fetch("https://api.siliconflow.cn/v1/video/generations", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${this.settings.siliconFlowApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        prompt
        // 可以添加其他可选参数
      })
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`SiliconFlow Video API Error: ${errorData.error?.message || response.statusText}`);
    }
    const data = await response.json();
    if (data.data && data.data[0] && data.data[0].url) {
      return data.data[0].url;
    }
    const taskId = data.requestId || data.id;
    if (!taskId) {
      throw new Error("Failed to get video generation task ID");
    }
    let attempts = 0;
    const maxAttempts = 120;
    while (attempts < maxAttempts) {
      await new Promise((r) => setTimeout(r, 5e3));
      const statusResp = await fetch(`https://api.siliconflow.cn/v1/video/generations/${taskId}`, {
        headers: {
          "Authorization": `Bearer ${this.settings.siliconFlowApiKey}`,
          "Content-Type": "application/json"
        }
      });
      if (statusResp.ok) {
        const statusData = await statusResp.json();
        const status = statusData.status || statusData.state;
        if (status === "succeeded" || status === "success" || status === "completed") {
          if (statusData.data && statusData.data[0] && statusData.data[0].url) {
            return statusData.data[0].url;
          }
          if (statusData.result && statusData.result.url) {
            return statusData.result.url;
          }
          if (statusData.url) return statusData.url;
        }
        if (status === "failed") {
          throw new Error(`Video generation failed: ${statusData.error?.message || "Unknown error"}`);
        }
      } else {
        console.warn(`Failed to check video status: ${statusResp.statusText}`);
      }
      attempts++;
    }
    throw new Error("Video generation timed out");
  }
  // Placeholder for Speech Generation
  async generateWithSiliconFlowSpeech(text, model) {
    const response = await fetch("https://api.siliconflow.cn/v1/audio/speech", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${this.settings.siliconFlowApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        input: text,
        voice: "alloy"
        // Default voice, might need configuration
      })
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`SiliconFlow Speech API 错误: ${errorData.error?.message || "未知错误"}`);
    }
    return await response.arrayBuffer();
  }
  // 修改搜索文件路径方法，增加类型参数
  searchFilePaths(query, type = "all") {
    const files = this.app.vault.getFiles();
    const results = [];
    const queryLower = query.toLowerCase();
    const folders = /* @__PURE__ */ new Set();
    files.forEach((file) => {
      const parts = file.path.split("/");
      let currentPath = "";
      parts.slice(0, -1).forEach((part) => {
        currentPath += (currentPath ? "/" : "") + part;
        if (currentPath.toLowerCase().includes(queryLower)) {
          folders.add({
            path: currentPath,
            type: "folder",
            basename: part
          });
        }
      });
    });
    if (type === "folder") {
      return [...folders];
    }
    files.forEach((file) => {
      if (file.path.toLowerCase().includes(queryLower)) {
        results.push({
          path: file.path,
          type: "file",
          basename: file.basename
        });
      }
    });
    return type === "file" ? results : [...results, ...folders];
  }
  async handleQuickGenerate(editor, setting) {
    const cursor = editor.getCursor();
    const fileContent = editor.getValue();
    const cursorPos = editor.posToOffset(cursor);
    let contextContent = "";
    if (setting.contextLength > 0) {
      const startPos = Math.max(0, cursorPos - setting.contextLength);
      contextContent = fileContent.substring(startPos, cursorPos);
    }
    let previewEl;
    try {
      const templateFile = this.app.vault.getAbstractFileByPath(setting.templatePath);
      if (!templateFile || !(templateFile instanceof obsidian.TFile)) {
        throw new Error(`模板文件不存在: ${setting.templatePath}`);
      }
      const templateContent = await this.app.vault.read(templateFile);
      const prompt = `${templateContent}

上下文内容：
${contextContent}`;
      previewEl = document.createElement("div");
      previewEl.addClass("quick-generate-preview");
      const editorEl = editor.containerEl.querySelector(".cm-content");
      if (!editorEl) {
        throw new Error("无法获取编辑器元素");
      }
      const editorRect = editorEl.getBoundingClientRect();
      const cursorCoords = editor.coordsAtPos(cursor);
      if (!cursorCoords) {
        throw new Error("无法获取光标位置");
      }
      previewEl.style.position = "absolute";
      previewEl.style.left = `${cursorCoords.left}px`;
      previewEl.style.top = `${cursorCoords.bottom}px`;
      previewEl.style.width = `${editorRect.width}px`;
      previewEl.style.maxWidth = `${editorRect.width}px`;
      previewEl.setText("正在生成...");
      const doc = editor.containerEl.ownerDocument;
      doc.body.appendChild(previewEl);
      const generatedContent = await this.generateAIContent(prompt, setting.model);
      if (!generatedContent) {
        throw new Error("生成的内容为空");
      }
      previewEl.setText(generatedContent);
      const handleKeyDown = (e) => {
        if (e.key === "Tab") {
          e.preventDefault();
          editor.replaceRange(generatedContent, cursor);
          const newCursor = {
            line: cursor.line,
            ch: cursor.ch + generatedContent.length
          };
          editor.setCursor(newCursor);
        }
        cleanup();
      };
      const handleChange = () => {
        cleanup();
      };
      const cleanup = () => {
        doc.removeEventListener("keydown", handleKeyDown, true);
        if (this.changeHandler) {
          this.app.workspace.offref(this.changeHandler);
          this.changeHandler = null;
        }
        previewEl.remove();
      };
      doc.addEventListener("keydown", handleKeyDown, true);
      this.changeHandler = this.app.workspace.on("editor-change", handleChange);
    } catch (error) {
      console.error("快速生成失败:", error);
      new obsidian.Notice(`快速生成失败: ${error.message}`);
      if (previewEl) {
        previewEl.remove();
      }
    }
  }
  // 获取模板列表
  async getTemplates(path, searchText = "") {
    try {
      const templateFolder = this.app.vault.getAbstractFileByPath(path);
      if (!templateFolder) {
        return [];
      }
      const templates = [];
      const files = this.app.vault.getFiles();
      for (const file of files) {
        if (file.path.startsWith(path) && file.extension === "md") {
          if (searchText && !file.basename.toLowerCase().includes(searchText.toLowerCase())) {
            continue;
          }
          templates.push({
            name: file.basename,
            path: file.path
          });
        }
      }
      return templates;
    } catch (error) {
      console.error("获取模板列表失败:", error);
      return [];
    }
  }
  // 获取模板内容
  async getTemplateContent(path) {
    try {
      const file = this.app.vault.getAbstractFileByPath(path);
      if (!file) {
        throw new Error("模板文件不存在");
      }
      const content = await this.app.vault.read(file);
      return content;
    } catch (error) {
      console.error("获取模板内容失败:", error);
      throw error;
    }
  }
  // 发送邮件功能
  async sendEmail(to, subject, htmlBody) {
    if (!this.automationAuthorized) throw new Error("请先激活自动化功能");
    if (!this.settings.emailEnabled) throw new Error("请先启用邮件通知");
    if (!this.settings.emailHost || !this.settings.emailUser || !this.settings.emailPass || !to) {
      throw new Error("请检查邮件配置，确保服务器、账号、密码和接收邮箱均已填写");
    }
    const tls = require("tls");
    const { Buffer: Buffer2 } = require("buffer");
    const host = this.settings.emailHost;
    const port = this.settings.emailPort;
    const user = this.settings.emailUser;
    const pass = this.settings.emailPass;
    const fromName = this.settings.emailFrom || "Obsidian AI";
    const fromEmail = user;
    if ([fromEmail, to].some((value) => !/^[^\s<>@]+@[^\s<>@]+$/.test(value))) {
      throw new Error("发件人与收件人均须为单个有效邮箱地址");
    }
    const b64 = (str) => Buffer2.from(str).toString("base64");
    const utf8B64 = (str) => Buffer2.from(str, "utf8").toString("base64");
    const headers = [
      `From: "=?UTF-8?B?${utf8B64(fromName)}?=" <${fromEmail}>`,
      `To: ${to}`,
      `Subject: =?UTF-8?B?${utf8B64(subject)}?=`,
      "MIME-Version: 1.0",
      "Content-Type: text/html; charset=UTF-8",
      "Content-Transfer-Encoding: base64"
    ].join("\r\n");
    const body = utf8B64(htmlBody);
    const message = `${headers}\r
\r
${body}`;
    return new Promise((resolve, reject) => {
      const socket = tls.connect(port, host);
      socket.setTimeout(3e4, () => socket.destroy(new Error("SMTP 连接超时")));
      socket.once("close", () => reject(new Error("SMTP 连接已关闭")));
      let step = 0;
      let buffer = "";
      const send = (cmd) => {
        socket.write(cmd + "\r\n");
      };
      socket.setEncoding("utf8");
      socket.on("data", (data) => {
        buffer += data;
        if (!buffer.includes("\n")) return;
        const response = buffer;
        buffer = "";
        if (step === 0 && response.includes("220")) {
          send(`EHLO localhost`);
          step++;
        } else if (step === 1 && response.includes("250")) {
          send("AUTH LOGIN");
          step++;
        } else if (step === 2 && response.includes("334")) {
          send(b64(user));
          step++;
        } else if (step === 3 && response.includes("334")) {
          send(b64(pass));
          step++;
        } else if (step === 4 && response.includes("235")) {
          send(`MAIL FROM:<${fromEmail}>`);
          step++;
        } else if (step === 5 && response.includes("250")) {
          send(`RCPT TO:<${to}>`);
          step++;
        } else if (step === 6 && response.includes("250")) {
          send("DATA");
          step++;
        } else if (step === 7 && response.includes("354")) {
          socket.write(message + "\r\n.\r\n");
          step++;
        } else if (step === 8 && response.includes("250")) {
          send("QUIT");
          step++;
          socket.end();
          resolve();
        } else if (response.match(/^[45]\d\d/)) {
          if (step === 1 && response.includes("250-")) return;
          socket.end();
          reject(new Error("SMTP 服务器拒绝了请求"));
        }
      });
      socket.on("error", (err) => {
        reject(err);
      });
    });
  }
  // 保存生成的内容
  async saveGeneratedContent(content, path) {
    try {
      const folderPath = (path || "AI_Content").replace(/^\/+/, "");
      const timestamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
      const fileName = `${folderPath}/${timestamp}.md`;
      try {
        if (!this.app.vault.getAbstractFileByPath(folderPath)) {
          await this.app.vault.createFolder(folderPath);
        }
        const file = await this.app.vault.create(fileName, content);
        this.app.workspace.trigger("file-created", file);
        return {
          success: true,
          path: file.path,
          fullPath: `${this.app.vault.adapter.basePath}/${file.path}`
        };
      } catch (error) {
        console.error("创建文件失败:", error);
        throw new Error(`创建文件失败: ${error.message}`);
      }
    } catch (error) {
      console.error("保存文件失败:", error);
      throw new Error(`保存文件失败: ${error.message}`);
    }
  }
};
var KnowledgeBaseSuggestModal = class extends obsidian.SuggestModal {
  /**
   * @param {App} app - Obsidian App 实例
   * @param {Array} knowledgeBases - 知识库列表
   * @param {Function} onChoose - 选择回调函数
   */
  constructor(app, knowledgeBases, onChoose) {
    super(app);
    this.knowledgeBases = knowledgeBases;
    this.onChoose = onChoose;
    this.modalEl.addClass("ai-auto-suggest-modal");
  }
  /**
   * 获取建议项
   * @param {string} query - 搜索关键词
   */
  getSuggestions(query) {
    const kbs = [{ name: "不使用知识库", id: "", path: "" }, ...this.knowledgeBases];
    return kbs.filter((kb) => kb.name.toLowerCase().includes(query.toLowerCase()));
  }
  /**
   * 渲染建议项
   * @param {Object} kb - 知识库对象
   * @param {HTMLElement} el - 容器元素
   */
  renderSuggestion(kb, el) {
    el.createEl("div", { text: kb.name });
    if (kb.path) {
      el.createEl("small", { text: kb.path });
    }
  }
  /**
   * 处理选择事件
   * @param {Object} kb - 选中的知识库
   * @param {Event} evt - 事件对象
   */
  onChooseSuggestion(kb, evt) {
    this.onChoose(kb);
  }
};
var TemplateSuggestModal = class extends obsidian.SuggestModal {
  /**
   * @param {App} app - Obsidian App 实例
   * @param {Array} templates - 模板列表
   * @param {Function} onChoose - 选择回调函数
   */
  constructor(app, templates, onChoose) {
    super(app);
    this.templates = templates;
    this.onChoose = onChoose;
    this.modalEl.addClass("ai-auto-suggest-modal");
  }
  /**
   * 获取建议项
   * @param {string} query - 搜索关键词
   */
  getSuggestions(query) {
    const normalizedQuery = query.toLowerCase();
    return this.templates.filter(
      (t) => t.name.toLowerCase().includes(normalizedQuery) || (t.path || "").toLowerCase().includes(normalizedQuery)
    );
  }
  /**
   * 渲染建议项
   * @param {Object} template - 模板对象
   * @param {HTMLElement} el - 容器元素
   */
  renderSuggestion(template, el) {
    el.createEl("div", { text: template.name });
    el.createEl("small", { text: template.path || "" });
    el.createEl("small", { text: template.content.slice(0, 50) + (template.content.length > 50 ? "..." : "") });
  }
  /**
   * 处理选择事件
   * @param {Object} template - 选中的模板
   * @param {Event} evt - 事件对象
   */
  onChooseSuggestion(template, evt) {
    this.onChoose(template);
  }
};
var PromptModal = class extends obsidian.Modal {
  constructor(app, editor, plugin, mode = "replace") {
    super(app);
    this.app = app;
    this.editor = editor;
    this.settings = plugin.settings;
    this.promptInput = "";
    this.selectedModel = this.settings.defaultModel;
    this.mode = mode;
    this.templates = [];
    this.plugin = plugin;
  }
  getTemplatePaths() {
    const raw = this.settings.templatePath || "";
    const paths = raw.split(/[\n,;]+/).map((path) => path.trim().replace(/^\/+|\/+$/g, "")).filter(Boolean);
    return [...new Set(paths)];
  }
  async loadTemplates() {
    this.templates = [];
    const templatePaths = this.getTemplatePaths();
    if (!templatePaths.length) return;
    const allFiles = this.app.vault.getFiles();
    const templateMap = /* @__PURE__ */ new Map();
    for (const templatePath of templatePaths) {
      const templateFolder = this.app.vault.getAbstractFileByPath(templatePath);
      if (!templateFolder || !(templateFolder instanceof obsidian.TFolder)) {
        continue;
      }
      const prefix = `${templatePath}/`;
      const files = allFiles.filter(
        (file) => file.extension === "md" && file.path.startsWith(prefix)
      );
      for (const file of files) {
        if (templateMap.has(file.path)) {
          continue;
        }
        const content = await this.app.vault.read(file);
        templateMap.set(file.path, {
          name: file.basename,
          path: file.path,
          content
        });
      }
    }
    this.templates = Array.from(templateMap.values()).sort((a, b) => {
      return a.name.localeCompare(b.name, "zh-Hans-CN") || a.path.localeCompare(b.path, "zh-Hans-CN");
    });
  }
  async onOpen() {
    await this.loadTemplates();
    const { contentEl } = this;
    contentEl.createEl("h3", { text: "输入提示词" });
    const modelContainer = contentEl.createDiv();
    modelContainer.createEl("label", { text: "选择模型：" }).style.marginRight = "10px";
    const modelSelect = modelContainer.createEl("select");
    const allModels = [...BUILT_IN_MODELS, ...this.settings.customModels];
    allModels.forEach((model) => {
      const option = modelSelect.createEl("option", {
        value: model.value,
        text: `${model.label} (${model.provider})`
        // 显示提供商信息
      });
    });
    modelSelect.value = this.selectedModel;
    modelSelect.addEventListener("change", (e) => {
      this.selectedModel = e.target.value;
    });
    modelContainer.style.marginBottom = "1em";
    const statusContainer = contentEl.createDiv({ cls: "status-container" });
    statusContainer.style.marginBottom = "5px";
    statusContainer.style.fontSize = "0.8em";
    statusContainer.style.color = "var(--text-muted)";
    const kbStatus = statusContainer.createSpan({ text: "当前知识库: 无" });
    this.selectedKnowledgeBase = "";
    const inputContainer = contentEl.createDiv();
    const input = inputContainer.createEl("textarea", {
      placeholder: "请输入提示词...\n输入 @ 选择知识库\n输入 / 搜索模板\n按回车发送\nShift+Enter 换行"
    });
    inputContainer.createDiv({
      cls: "prompt-input-help",
      text: "提示：输入 @ 选择知识库，输入 / 搜索模板。按回车发送，Shift+Enter 换行。模板支持多个文件夹检索。"
    });
    input.style.width = "100%";
    input.style.height = "100px";
    input.style.marginBottom = "1em";
    input.style.padding = "8px";
    input.style.resize = "vertical";
    setTimeout(() => {
      input.focus();
    }, 0);
    input.addEventListener("input", () => {
      const cursorPosition = input.selectionStart;
      const textBeforeCursor = input.value.substring(0, cursorPosition);
      if (textBeforeCursor.endsWith("@")) {
        const kbs = this.settings.knowledgeBases || [];
        new KnowledgeBaseSuggestModal(this.app, kbs, (kb) => {
          this.selectedKnowledgeBase = kb.id;
          kbStatus.setText(`当前知识库: ${kb.name}`);
          const newValue = input.value.substring(0, cursorPosition - 1) + input.value.substring(cursorPosition);
          input.value = newValue;
          input.setSelectionRange(cursorPosition - 1, cursorPosition - 1);
          input.focus();
        }).open();
      } else if (textBeforeCursor.endsWith("/")) {
        new TemplateSuggestModal(this.app, this.templates, (template) => {
          const content = template.content;
          const newValue = input.value.substring(0, cursorPosition - 1) + content + input.value.substring(cursorPosition);
          input.value = newValue;
          const newCursorPos = cursorPosition - 1 + content.length;
          input.setSelectionRange(newCursorPos, newCursorPos);
          input.focus();
        }).open();
      }
    });
    input.addEventListener("keydown", async (e) => {
      const isPlainEnter = e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (!isPlainEnter || e.isComposing) {
        return;
      }
      e.preventDefault();
      this.promptInput = input.value;
      this.close();
      await this.generateContent();
    });
    const buttonContainer = contentEl.createDiv({ cls: "prompt-modal-buttons" });
    const cancelButton = buttonContainer.createEl("button", { text: "取消" });
    cancelButton.addEventListener("click", () => {
      this.close();
    });
    const submitButton = buttonContainer.createEl("button", {
      text: "提交",
      cls: "mod-cta"
    });
    submitButton.addEventListener("click", async () => {
      this.promptInput = input.value;
      this.close();
      await this.generateContent();
    });
  }
  async generateContent() {
    const selectedText = this.editor.getSelection();
    const cursor = this.editor.getCursor("to");
    const images = [];
    let loadingNotice = null;
    try {
      loadingNotice = new obsidian.Notice("正在生成内容...", 0);
      let contextContent = selectedText;
      if (this.mode !== "direct") {
        const dataviewRegex = /```dataview\n([\s\S]*?)```/;
        const dataviewMatch = selectedText.match(dataviewRegex);
        if (dataviewMatch) {
          try {
            const dataviewApi = this.app.plugins.plugins.dataview?.api;
            if (!dataviewApi) {
              throw new Error("Dataview 插件未安装或未启用");
            }
            const pages = await dataviewApi.query(dataviewMatch[1]);
            if (pages.successful) {
              let relatedContent = "";
              const fileLinks = [];
              const tableData = pages.value.values;
              for (const row of tableData) {
                const link = row.file?.link || row[0];
                if (link) {
                  let fileName = link;
                  if (typeof fileName === "object" && fileName.path) {
                    fileName = fileName.path;
                  }
                  if (fileName.startsWith("[[") && fileName.endsWith("]]")) {
                    fileName = fileName.slice(2, -2);
                  }
                  fileLinks.push(fileName);
                }
              }
              for (const fileName of fileLinks) {
                const file = this.app.vault.getFiles().find((f) => f.basename === fileName || f.path === fileName);
                if (file) {
                  try {
                    const content = await this.app.vault.read(file);
                    relatedContent += `
---
## ${file.basename}
${content}
`;
                  } catch (error) {
                    console.error(`读取文件 ${fileName} 失败:`, error);
                  }
                } else {
                }
              }
              if (relatedContent) {
                contextContent = contextContent.replace(
                  dataviewMatch[0],
                  `数据视图查询结果的相关文章内容：${relatedContent}`
                );
              } else {
              }
            } else {
              console.error("Dataview 查询失败:", pages.error);
            }
          } catch (error) {
            console.error("处理 Dataview 查询时出错:", error);
            new obsidian.Notice("处理 Dataview 查询失败: " + error.message);
          }
        }
        const wikiLinkRegex = /\[\[(.*?)\]\]/g;
        const matches = contextContent.match(wikiLinkRegex);
        if (matches) {
          for (const match of matches) {
            const fileName = match.slice(2, -2);
            const file = this.app.vault.getFiles().find((f) => f.basename === fileName);
            if (file) {
              try {
                const fileContent = await this.app.vault.read(file);
                contextContent = contextContent.replace(
                  match,
                  `${fileName}的内容：
${fileContent}
`
                );
              } catch (error) {
                console.error(`读取文件 ${fileName} 失败:`, error);
              }
            }
          }
        }
        const imageRegex = /!\[\[(.*?)\]\]/g;
        const imageMatches = contextContent.match(imageRegex);
        const sourcePath = this.app.workspace.getActiveFile()?.path || "";
        if (imageMatches) {
          for (const match of imageMatches) {
            let linkText = match.slice(3, -2);
            linkText = linkText.split("|")[0];
            const { path } = obsidian.parseLinktext(linkText);
            const file = this.app.metadataCache.getFirstLinkpathDest(path, sourcePath);
            if (file) {
              const isImage = ["png", "jpg", "jpeg", "webp", "heic", "heif"].includes(file.extension.toLowerCase());
              if (isImage) {
                try {
                  const arrayBuffer = await this.app.vault.readBinary(file);
                  let binary = "";
                  const bytes = new Uint8Array(arrayBuffer);
                  const len = bytes.byteLength;
                  for (let i = 0; i < len; i++) {
                    binary += String.fromCharCode(bytes[i]);
                  }
                  const base64Data = window.btoa(binary);
                  images.push({
                    mimeType: `image/${file.extension === "jpg" ? "jpeg" : file.extension}`,
                    data: base64Data
                  });
                } catch (error) {
                  console.error(`读取图片 ${file.path} 失败:`, error);
                }
              }
            } else {
            }
          }
        }
        const mdImageRegex = /!\[.*?\]\((.*?)\)/g;
        const mdImageMatches = contextContent.match(mdImageRegex);
        if (mdImageMatches) {
          for (const match of mdImageMatches) {
            const matchResult = /!\[.*?\]\((.*?)\)/.exec(match);
            if (matchResult && matchResult[1]) {
              let imagePath = matchResult[1];
              if (imagePath.includes(' "')) imagePath = imagePath.split(' "')[0];
              if (imagePath.includes(" '")) imagePath = imagePath.split(" '")[0];
              try {
                imagePath = decodeURIComponent(imagePath);
              } catch (e) {
              }
              if (imagePath.startsWith("http://") || imagePath.startsWith("https://")) {
                try {
                  const response = await obsidian.requestUrl({ url: imagePath });
                  const arrayBuffer = response.arrayBuffer;
                  let binary = "";
                  const bytes = new Uint8Array(arrayBuffer);
                  const len = bytes.byteLength;
                  for (let i = 0; i < len; i++) {
                    binary += String.fromCharCode(bytes[i]);
                  }
                  const base64Data = window.btoa(binary);
                  let mimeType = response.headers["content-type"];
                  if (!mimeType) {
                    const ext = imagePath.split(".").pop().toLowerCase().split("?")[0];
                    if (["png", "jpg", "jpeg", "webp", "heic", "heif"].includes(ext)) {
                      mimeType = `image/${ext === "jpg" ? "jpeg" : ext}`;
                    } else {
                      mimeType = "image/jpeg";
                    }
                  }
                  images.push({
                    mimeType,
                    data: base64Data
                  });
                } catch (error) {
                  console.error(`读取网络图片 ${imagePath} 失败:`, error);
                }
                continue;
              }
              const file = this.app.metadataCache.getFirstLinkpathDest(imagePath, sourcePath);
              if (file) {
                const isImage = ["png", "jpg", "jpeg", "webp", "heic", "heif"].includes(file.extension.toLowerCase());
                if (isImage) {
                  try {
                    const arrayBuffer = await this.app.vault.readBinary(file);
                    let binary = "";
                    const bytes = new Uint8Array(arrayBuffer);
                    const len = bytes.byteLength;
                    for (let i = 0; i < len; i++) {
                      binary += String.fromCharCode(bytes[i]);
                    }
                    const base64Data = window.btoa(binary);
                    images.push({
                      mimeType: `image/${file.extension === "jpg" ? "jpeg" : file.extension}`,
                      data: base64Data
                    });
                  } catch (error) {
                    console.error(`读取图片 ${file.path} 失败:`, error);
                  }
                }
              } else {
              }
            }
          }
        }
      }
      let generatedText = "";
      const selectedModelInfo = [...BUILT_IN_MODELS, ...this.settings.customModels].find((m) => m.value === this.selectedModel);
      if (!selectedModelInfo) {
        throw new Error("未找到选择的模型");
      }
      let prompt;
      let knowledgeContext = "";
      if (this.selectedKnowledgeBase) {
        try {
          const searchResults = await this.plugin.searchKnowledgeBase(
            this.promptInput,
            this.selectedKnowledgeBase,
            5
          );
          if (searchResults.length > 0) {
            knowledgeContext = "\n\n相关知识库内容：\n";
            searchResults.forEach((result, index) => {
              knowledgeContext += `
${index + 1}. 来源：${result.fileName}
`;
              knowledgeContext += `内容：${result.content}
`;
              knowledgeContext += `相似度：${(result.similarity * 100).toFixed(1)}%
`;
            });
          }
        } catch (error) {
          console.error("知识库搜索失败:", error);
          new obsidian.Notice(`知识库搜索失败: ${error.message}`);
        }
      }
      if (this.mode === "direct") {
        prompt = this.promptInput + knowledgeContext;
      } else {
        if (selectedModelInfo.provider.includes("speech")) {
          prompt = contextContent || this.promptInput;
        } else if (selectedModelInfo.provider.includes("image") || selectedModelInfo.provider.includes("video")) {
          const parts = [];
          if (this.promptInput) parts.push(this.promptInput);
          if (contextContent) parts.push(contextContent);
          prompt = parts.join(", ");
        } else {
          prompt = `${this.promptInput}

上文：${contextContent}${knowledgeContext}`;
        }
      }
      switch (selectedModelInfo.provider) {
        case "codex-cli":
        case "opencode-cli":
          if (images.length) throw new Error("CLI 文字生成暂不支持图片，请选择 Gemini 图片理解模型");
          generatedText = await this.plugin.generateAIContent(prompt, selectedModelInfo.value);
          break;
        case "image":
        case "image-siliconflow":
          const imageResult = await this.plugin.generateImage(prompt, selectedModelInfo.value);
          if (imageResult && imageResult.success) {
            if (loadingNotice) loadingNotice.hide();
            const imageMarkdown = `![Generated Image](${imageResult.imagePath})`;
            if (this.mode === "replace") {
              this.editor.replaceSelection(imageMarkdown);
            } else {
              const insertText = "\n\n" + imageMarkdown + "\n\n";
              this.editor.setCursor(cursor);
              this.editor.replaceRange(insertText, cursor);
            }
            new obsidian.Notice("图片生成成功！", 3e3);
            this.close();
            return;
          } else {
            throw new Error(imageResult?.error || "图片生成失败");
          }
          break;
        case "speech-siliconflow":
        case "speech-gemini":
          if (loadingNotice) loadingNotice.setMessage("正在生成语音...");
          let audioBuffer;
          if (selectedModelInfo.provider === "speech-siliconflow") {
            audioBuffer = await this.plugin.generateWithSiliconFlowSpeech(prompt, selectedModelInfo.value);
          } else {
            throw new Error("Gemini 语音生成暂不支持");
          }
          if (audioBuffer) {
            if (loadingNotice) loadingNotice.hide();
            const audioPath = await this.plugin.saveGeneratedAudio(audioBuffer);
            const audioEmbed = `![[${audioPath}]]`;
            if (this.mode === "replace") {
              this.editor.replaceSelection(audioEmbed);
            } else {
              const insertText = "\n\n" + audioEmbed + "\n\n";
              this.editor.setCursor(cursor);
              this.editor.replaceRange(insertText, cursor);
            }
            new obsidian.Notice("语音生成成功！", 3e3);
            this.close();
            return;
          }
          break;
        case "video-siliconflow":
          if (loadingNotice) loadingNotice.setMessage("正在生成视频...");
          const videoUrl = await this.plugin.generateWithSiliconFlowVideo(prompt, selectedModelInfo.value);
          if (videoUrl) {
            if (loadingNotice) loadingNotice.hide();
            try {
              const videoResp = await fetch(videoUrl);
              const videoBuffer = await videoResp.arrayBuffer();
              const videoPath = this.plugin.settings.imageGenerationPath || "videos";
              if (!this.app.vault.getAbstractFileByPath(videoPath)) {
                await this.app.vault.createFolder(videoPath);
              }
              const timestamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
              const fileName = `generated_video_${timestamp}.mp4`;
              const filePath = `${videoPath}/${fileName}`;
              await this.app.vault.createBinary(filePath, videoBuffer);
              new obsidian.Notice(`视频已保存: ${fileName}`);
              const videoEmbed = `![[${filePath}]]`;
              if (this.mode === "replace") {
                this.editor.replaceSelection(videoEmbed);
              } else {
                const insertText = "\n\n" + videoEmbed + "\n\n";
                this.editor.setCursor(cursor);
                this.editor.replaceRange(insertText, cursor);
              }
              new obsidian.Notice("视频生成成功！", 3e3);
              this.close();
              return;
            } catch (err) {
              throw new Error(`保存视频失败: ${err.message}`);
            }
          }
          break;
        case "siliconflow":
          if (!this.settings.siliconFlowApiKey) {
            throw new Error("请先设置 SiliconFlow API Key");
          }
          const siliconFlowResponse = await this.plugin.generateWithSiliconFlow(prompt, selectedModelInfo.value);
          if (!siliconFlowResponse || !siliconFlowResponse.choices || !siliconFlowResponse.choices.length) {
            console.error("SiliconFlow 响应异常:", siliconFlowResponse);
            throw new Error("SiliconFlow API 返回了无效的数据，请查看控制台日志");
          }
          generatedText = siliconFlowResponse.choices[0].message.content;
          break;
        case "gemini":
          if (!this.settings.geminiApiKey) {
            throw new Error("请先设置 Gemini API Key");
          }
          const geminiResponse = await this.plugin.generateWithGemini(prompt, selectedModelInfo.value, images);
          generatedText = geminiResponse.choices[0].message.content;
          break;
        case "deepseek":
          if (!this.settings.deepseekApiKey) {
            throw new Error("请先设置 Deepseek API Key");
          }
          const deepseekResponse = await this.plugin.generateWithDeepseek(prompt, selectedModelInfo.value);
          generatedText = deepseekResponse.choices[0].message.content;
          break;
        case "openai-compatible":
          const providerConfig = this.plugin.getOpenAICompatibleProvider(selectedModelInfo.customProviderId);
          if (!providerConfig) {
            throw new Error("请先为该模型绑定 OpenAI 兼容供应商");
          }
          if (!providerConfig.apiBaseUrl) {
            throw new Error(`供应商 ${providerConfig.name || ""} 未设置 URL`);
          }
          if (!providerConfig.apiKey) {
            throw new Error(`供应商 ${providerConfig.name || ""} 未设置 API Key`);
          }
          const compatibleResponse = await this.plugin.generateWithOpenAICompatible(
            prompt,
            selectedModelInfo.value,
            providerConfig
          );
          if (compatibleResponse && compatibleResponse.choices && compatibleResponse.choices.length > 0) {
            generatedText = compatibleResponse.choices[0].message.content;
          } else {
            throw new Error("OpenAI兼容接口返回了无效的数据");
          }
          break;
        case "openrouter":
        default:
          if (!this.settings.openrouterApiKey) {
            throw new Error("请先设置 OpenRouter API Key");
          }
          const openrouterResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${this.settings.openrouterApiKey}`,
              "Content-Type": "application/json",
              "HTTP-Referer": "http://localhost:8080",
              "X-Title": "Obsidian OpenRouter Plugin"
            },
            body: JSON.stringify({
              model: this.selectedModel,
              messages: [{
                role: "user",
                content: prompt
              }]
            })
          });
          const data = await openrouterResponse.json();
          if (data && data.choices && data.choices.length > 0) {
            generatedText = data.choices[0].message.content;
          } else {
            throw new Error(data.error?.message || "OpenRouter API returned invalid response");
          }
          break;
      }
      if (loadingNotice) loadingNotice.hide();
      if (generatedText) {
        if (this.mode === "replace") {
          this.editor.replaceSelection(generatedText);
        } else {
          const insertText = "\n\n" + generatedText + "\n\n";
          this.editor.setCursor(cursor);
          this.editor.replaceRange(insertText, cursor);
        }
        new obsidian.Notice("内容生成成功！", 3e3);
      } else {
        throw new Error("生成的内容为空");
      }
    } catch (error) {
      if (loadingNotice) loadingNotice.hide();
      console.error("Content generation error:", error);
      new obsidian.Notice("请求失败：" + error.message, 5e3);
    }
  }
  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
};
var OpenRouterSettingTab = class extends obsidian.PluginSettingTab {
  plugin;
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    const activated = this.plugin.automationAuthorized;
    new obsidian.Setting(containerEl).setName("自动化授权").setHeading();
    const activation = new obsidian.Setting(containerEl).setName(activated ? "已激活" : "未激活").setDesc("定时生成、邮件通知、知识库自动更新需要激活。手动生成和知识库手动增量更新仍可使用。");
    if (activated) {
      activation.addButton((button) => button.setButtonText("移除此设备的激活码").onClick(async () => {
        button.setDisabled(true);
        try {
          await this.plugin.setAutomationLicense("");
          this.display();
        } catch {
          button.setDisabled(false);
          new obsidian.Notice("无法保存授权状态");
        }
      }));
    } else {
      let code = "";
      activation.addText((input) => {
        input.inputEl.type = "password";
        input.setPlaceholder("输入激活码").onChange((value) => {
          code = value;
        });
      });
      activation.addButton((button) => button.setButtonText("激活").onClick(async () => {
        if (!code.trim()) {
          new obsidian.Notice("请输入激活码");
          return;
        }
        button.setDisabled(true);
        try {
          if (await this.plugin.setAutomationLicense(code)) this.display();
          else new obsidian.Notice("激活码无效或不适用于此插件");
        } catch {
          new obsidian.Notice("无法保存授权状态");
        } finally {
          button.setDisabled(false);
        }
      }));
      activation.controlEl.createEl("a", {
        cls: "external-link",
        text: "购买激活码",
        href: "https://app.notion.com/p/Obsidian-AI-Auto-4269b82ce22081f2a39ecc5f5634f767",
        attr: { target: "_blank", rel: "noopener noreferrer" }
      });
    }
    let bridgeToken = "";
    new obsidian.Setting(containerEl).setName("本地 HTTP 接口").setDesc(this.plugin.settings.localBridgeToken ? "已配置。客户端需提供 Bearer 令牌。" : "默认关闭。仅供本机受信任客户端使用。").addText((input) => {
      input.inputEl.type = "password";
      input.setPlaceholder("至少 32 位随机令牌").onChange((value) => {
        bridgeToken = value.trim();
      });
    }).addButton((button) => button.setButtonText("保存令牌").onClick(async () => {
      if (bridgeToken.length < 32 || !/^[\x21-\x7e]+$/.test(bridgeToken)) {
        new obsidian.Notice("令牌须为至少 32 位无空格 ASCII 字符");
        return;
      }
      this.plugin.settings.localBridgeToken = bridgeToken;
      await this.plugin.saveSettings();
      this.plugin.restartLocalBridge();
      this.display();
    })).addButton((button) => button.setButtonText("关闭接口").setDisabled(!this.plugin.settings.localBridgeToken).onClick(async () => {
      this.plugin.settings.localBridgeToken = "";
      await this.plugin.saveSettings();
      this.plugin.restartLocalBridge();
      this.display();
    }));
    new obsidian.Setting(containerEl).setName("商品模板使用的模型").setDesc("程序小店模板专用；CLI 使用本机已有登录，不需要复制 API Key。").addDropdown((dropdown) => {
      for (const model of BUILT_IN_MODELS.filter((item) => ["codex-cli", "opencode-cli", "deepseek", "gemini"].includes(item.provider))) {
        dropdown.addOption(model.value, model.label);
      }
      dropdown.setValue(this.plugin.settings.productTemplateModel).onChange(async (value) => {
        this.plugin.settings.productTemplateModel = value;
        await this.plugin.saveSettings();
      });
    });
    for (const [key, name, description] of [
      ["codexCliPath", "Codex CLI 路径", "留空自动寻找；可指定 codex.exe 或 codex.js，不能填写命令参数。"],
      ["codexCliModel", "Codex CLI 模型", "默认 gpt-6-luna，需当前 Codex 账户支持。"],
      ["opencodeCliPath", "OpenCode CLI 路径", "留空自动寻找；Windows 请指定原生 opencode.exe。"],
      ["opencodeCliModel", "OpenCode CLI 模型", "使用 provider/model 格式，可用模型通过 opencode models 查看。"]
    ]) {
      new obsidian.Setting(containerEl).setName(name).setDesc(description).addText((text) => text.setValue(this.plugin.settings[key]).onChange(async (value) => {
        this.plugin.settings[key] = value.trim();
        await this.plugin.saveSettings();
      }));
    }
    new obsidian.Setting(containerEl).setName("OpenRouter API Key").setDesc("输入你的 OpenRouter API Key").addText((text) => text.setPlaceholder("输入 API Key").setValue(this.plugin.settings.openrouterApiKey).onChange(async (value) => {
      this.plugin.settings.openrouterApiKey = value;
      await this.plugin.saveSettings();
    }));
    new obsidian.Setting(containerEl).setName("Gemini API Key").setDesc("输入你的 Google Gemini API Key").addText((text) => text.setPlaceholder("输入 API Key").setValue(this.plugin.settings.geminiApiKey).onChange(async (value) => {
      this.plugin.settings.geminiApiKey = value;
      await this.plugin.saveSettings();
    }));
    new obsidian.Setting(containerEl).setName("Deepseek API Key").setDesc("输入你的 Deepseek API Key").addText((text) => text.setPlaceholder("输入 API Key").setValue(this.plugin.settings.deepseekApiKey).onChange(async (value) => {
      this.plugin.settings.deepseekApiKey = value;
      await this.plugin.saveSettings();
    }));
    new obsidian.Setting(containerEl).setName("SiliconFlow API Key").setDesc("输入你的 SiliconFlow API Key").addText((text) => text.setPlaceholder("输入 API Key").setValue(this.plugin.settings.siliconFlowApiKey).onChange(async (value) => {
      this.plugin.settings.siliconFlowApiKey = value;
      await this.plugin.saveSettings();
    }));
    containerEl.createEl("h3", { text: "OpenAI兼容供应商" });
    new obsidian.Setting(containerEl).setName("供应商管理").setDesc("统一管理 OpenAI 兼容协议的 URL 和 API Key，可被多个自定义模型复用").addButton((button) => button.setButtonText("添加供应商").onClick(() => {
      const modal = new OpenAICompatibleProviderModal(this.app, null, async (providerData) => {
        this.plugin.settings.openaiCompatibleProviders.push(providerData);
        await this.plugin.saveSettings();
        this.display();
      });
      modal.open();
    }));
    if (this.plugin.settings.openaiCompatibleProviders.length > 0) {
      const providersContainer = containerEl.createDiv("custom-model-list");
      this.plugin.settings.openaiCompatibleProviders.forEach((provider, index) => {
        const providerDiv = providersContainer.createDiv("custom-model-item");
        providerDiv.createEl("span", { text: `${provider.name} (${provider.apiBaseUrl})` });
        const editButton = providerDiv.createEl("button", { text: "编辑" });
        editButton.onclick = () => {
          const modal = new OpenAICompatibleProviderModal(this.app, provider, async (updatedProvider) => {
            this.plugin.settings.openaiCompatibleProviders[index] = {
              ...provider,
              ...updatedProvider,
              id: provider.id
            };
            await this.plugin.saveSettings();
            this.display();
          });
          modal.open();
        };
        const deleteButton = providerDiv.createEl("button", { text: "删除" });
        deleteButton.onclick = async () => {
          const boundModels = (this.plugin.settings.customModels || []).filter((model) => model.provider === "openai-compatible" && model.customProviderId === provider.id);
          if (boundModels.length > 0) {
            new obsidian.Notice(`请先移除使用该供应商的模型：${boundModels.map((item) => item.label).join("、")}`);
            return;
          }
          this.plugin.settings.openaiCompatibleProviders.splice(index, 1);
          await this.plugin.saveSettings();
          this.display();
        };
      });
    }
    new obsidian.Setting(containerEl).setName("默认文本模型").setDesc("选择默认使用的文本生成模型").addDropdown((dropdown) => {
      const textModels = [...BUILT_IN_MODELS, ...this.plugin.settings.customModels].filter(
        (model) => !["image", "image-siliconflow", "speech-siliconflow", "speech-gemini", "video-siliconflow"].includes(model.provider)
      );
      textModels.forEach((model) => {
        dropdown.addOption(model.value, model.label);
      });
      dropdown.setValue(this.plugin.settings.defaultModel).onChange(async (value) => {
        this.plugin.settings.defaultModel = value;
        await this.plugin.saveSettings();
      });
    });
    new obsidian.Setting(containerEl).setName("自定义模型").setDesc("添加自定义模型").addButton((button) => button.setButtonText("添加模型").onClick(() => {
      const modal = new CustomModelModal(this.app, this.plugin, async (modelInfo) => {
        this.plugin.settings.customModels.push(modelInfo);
        await this.plugin.saveSettings();
        this.display();
      });
      modal.open();
    }));
    if (this.plugin.settings.customModels.length > 0) {
      const customModelContainer = containerEl.createDiv("custom-model-list");
      this.plugin.settings.customModels.forEach((model, index) => {
        const modelDiv = customModelContainer.createDiv("custom-model-item");
        const providerText = model.provider === "openai-compatible" ? `OpenAI兼容/${this.plugin.getOpenAICompatibleProvider(model.customProviderId)?.name || "未绑定供应商"}` : model.provider;
        modelDiv.createEl("span", { text: `${model.label} (${model.value}) - ${providerText}` });
        const deleteButton = modelDiv.createEl("button", { text: "删除" });
        deleteButton.onclick = async () => {
          this.plugin.settings.customModels.splice(index, 1);
          await this.plugin.saveSettings();
          this.display();
        };
      });
    }
    new obsidian.Setting(containerEl).setName("提示词模板路径").setDesc("设置存放提示词模板的文件夹路径，支持多个文件夹").addText((text) => text.setPlaceholder("例如：模板/prompts, 模板/工作流").setValue(this.plugin.settings.templatePath).onChange(async (value) => {
      this.plugin.settings.templatePath = value;
      await this.plugin.saveSettings();
    }));
    containerEl.createEl("div", {
      text: "提示：",
      cls: "setting-item-description"
    });
    const templateHints = containerEl.createEl("ul", { cls: "setting-item-description" });
    for (const hint of [
      "在指定路径下创建 .md 文件作为提示词模板",
      "多个文件夹用逗号、分号或换行分隔",
      "生成时可按文件名选模板，文件内容将填入提示词"
    ]) {
      templateHints.createEl("li", { text: hint });
    }
    containerEl.createEl("h3", { text: "图片生成设置" });
    new obsidian.Setting(containerEl).setName("图片保存路径").setDesc("设置生成的图片保存的文件夹路径").addText((text) => text.setPlaceholder("例如：images").setValue(this.plugin.settings.imageGenerationPath).onChange(async (value) => {
      this.plugin.settings.imageGenerationPath = value;
      await this.plugin.saveSettings();
    }));
    new obsidian.Setting(containerEl).setName("默认图片生成模型").setDesc("选择默认使用的图片生成模型").addDropdown((dropdown) => {
      const imageModels = BUILT_IN_MODELS.filter((model) => ["image", "image-siliconflow"].includes(model.provider));
      imageModels.forEach((model) => {
        dropdown.addOption(model.value, model.label);
      });
      dropdown.setValue(this.plugin.settings.defaultImageModel).onChange(async (value) => {
        this.plugin.settings.defaultImageModel = value;
        await this.plugin.saveSettings();
      });
    });
    new obsidian.Setting(containerEl).setName("默认图片尺寸").setDesc("选择默认的图片尺寸").addDropdown((dropdown) => {
      dropdown.addOption("1K", "1024x1024 (标准)");
      dropdown.addOption("2K", "2048x2048 (高清)");
      dropdown.setValue(this.plugin.settings.imageSize).onChange(async (value) => {
        this.plugin.settings.imageSize = value;
        await this.plugin.saveSettings();
      });
    });
    new obsidian.Setting(containerEl).setName("默认宽高比").setDesc("选择默认的图片宽高比").addDropdown((dropdown) => {
      dropdown.addOption("1:1", "1:1 (正方形)");
      dropdown.addOption("3:4", "3:4 (竖版)");
      dropdown.addOption("4:3", "4:3 (横版)");
      dropdown.addOption("9:16", "9:16 (手机竖屏)");
      dropdown.addOption("16:9", "16:9 (宽屏)");
      dropdown.setValue(this.plugin.settings.aspectRatio).onChange(async (value) => {
        this.plugin.settings.aspectRatio = value;
        await this.plugin.saveSettings();
      });
    });
    new obsidian.Setting(containerEl).setName("默认生成数量").setDesc("选择默认生成的图片数量").addDropdown((dropdown) => {
      for (let i = 1; i <= 4; i++) {
        dropdown.addOption(i.toString(), `${i} 张图片`);
      }
      dropdown.setValue(this.plugin.settings.numberOfImages.toString()).onChange(async (value) => {
        this.plugin.settings.numberOfImages = parseInt(value);
        await this.plugin.saveSettings();
      });
    });
    containerEl.createEl("h3", { text: "语音和视频设置" });
    new obsidian.Setting(containerEl).setName("默认语音模型").setDesc("选择默认使用的语音生成模型").addDropdown((dropdown) => {
      const speechModels = BUILT_IN_MODELS.filter((model) => ["speech-siliconflow", "speech-gemini"].includes(model.provider));
      speechModels.forEach((model) => {
        dropdown.addOption(model.value, model.label);
      });
      dropdown.setValue(this.plugin.settings.defaultAudioModel).onChange(async (value) => {
        this.plugin.settings.defaultAudioModel = value;
        await this.plugin.saveSettings();
      });
    });
    new obsidian.Setting(containerEl).setName("默认视频模型").setDesc("选择默认使用的视频生成模型").addDropdown((dropdown) => {
      const videoModels = BUILT_IN_MODELS.filter((model) => ["video-siliconflow"].includes(model.provider));
      videoModels.forEach((model) => {
        dropdown.addOption(model.value, model.label);
      });
      dropdown.setValue(this.plugin.settings.defaultVideoModel).onChange(async (value) => {
        this.plugin.settings.defaultVideoModel = value;
        await this.plugin.saveSettings();
      });
    });
    containerEl.createEl("h3", { text: "知识库设置" });
    new obsidian.Setting(containerEl).setName("默认嵌入模型提供商").setDesc("选择默认的嵌入模型提供商").addDropdown((dropdown) => {
      dropdown.addOption("gemini", "Google Gemini");
      dropdown.addOption("openrouter", "OpenRouter");
      dropdown.addOption("ollama", "Ollama (本地)");
      dropdown.addOption("siliconflow", "SiliconFlow");
      dropdown.setValue(this.plugin.settings.defaultEmbeddingProvider).onChange(async (value) => {
        this.plugin.settings.defaultEmbeddingProvider = value;
        await this.plugin.saveSettings();
      });
    });
    new obsidian.Setting(containerEl).setName("默认嵌入模型").setDesc("设置默认的嵌入模型名称").addText((text) => text.setPlaceholder("例如：text-embedding-004").setValue(this.plugin.settings.defaultEmbeddingModel).onChange(async (value) => {
      this.plugin.settings.defaultEmbeddingModel = value;
      await this.plugin.saveSettings();
    }));
    new obsidian.Setting(containerEl).setName("Ollama 服务地址").setDesc("设置本地 Ollama 服务的地址").addText((text) => text.setPlaceholder("http://localhost:11434").setValue(this.plugin.settings.ollamaUrl).onChange(async (value) => {
      this.plugin.settings.ollamaUrl = value;
      await this.plugin.saveSettings();
    }));
    new obsidian.Setting(containerEl).setName("启用知识库自动更新").setDesc(activated ? "开启后按设定频率和文件变化更新" : "激活后可开启知识库自动更新").addToggle((toggle) => toggle.setDisabled(!activated).setValue(this.plugin.settings.enableKnowledgeBaseAutoUpdate === true).onChange(async (value) => {
      this.plugin.settings.enableKnowledgeBaseAutoUpdate = value;
      await this.plugin.saveSettings();
      if (value) {
        this.plugin.startKnowledgeBaseAutoUpdate();
        new obsidian.Notice("知识库自动更新已启用");
      } else {
        this.plugin.stopKnowledgeBaseAutoUpdate();
        new obsidian.Notice("知识库自动更新已禁用");
      }
    }));
    new obsidian.Setting(containerEl).setName("默认更新频率").setDesc("新建知识库的默认自动更新频率（分钟）").addText((text) => text.setPlaceholder("10").setValue(String(this.plugin.settings.defaultUpdateFrequency || 10)).onChange(async (value) => {
      const frequency = parseInt(value);
      if (frequency && frequency > 0) {
        this.plugin.settings.defaultUpdateFrequency = frequency;
        await this.plugin.saveSettings();
      }
    }));
    new obsidian.Setting(containerEl).setName("知识库管理").setDesc("创建和管理知识库").addButton((button) => button.setButtonText("创建知识库").onClick(() => {
      const modal = new KnowledgeBaseModal(this.app, this.plugin, null, async (kbData) => {
        await this.plugin.createKnowledgeBase(kbData);
        this.display();
      });
      modal.open();
    }));
    if (this.plugin.settings.knowledgeBases?.length > 0) {
      const kbContainer = containerEl.createDiv("knowledge-base-list");
      this.plugin.settings.knowledgeBases.forEach((kb, index) => {
        const kbDiv = kbContainer.createDiv("knowledge-base-item");
        kbDiv.createEl("strong", { text: kb.name });
        const infoDiv = kbDiv.createDiv("kb-info");
        infoDiv.createEl("span", { text: `路径: ${kb.path}` });
        infoDiv.createEl("br");
        infoDiv.createEl("span", { text: `向量路径: ${kb.vectorPath || kb.path + "/.vectors"}` });
        infoDiv.createEl("br");
        infoDiv.createEl("span", { text: `嵌入模型: ${kb.embeddingProvider} (${kb.embeddingModel})` });
        infoDiv.createEl("br");
        const autoUpdateStatus = this.plugin.canAutoUpdateKnowledgeBase(kb) ? "启用" : "停用";
        const updateFreq = kb.updateFrequency || this.plugin.settings.defaultUpdateFrequency || 10;
        infoDiv.createEl("span", { text: `自动更新: ${autoUpdateStatus} (${updateFreq}分钟)` });
        infoDiv.createEl("br");
        const trackedFiles = kb.fileTracker ? Object.keys(kb.fileTracker).length : 0;
        infoDiv.createEl("span", { text: `已跟踪文件: ${trackedFiles} 个` });
        if (kb.lastUpdated) {
          infoDiv.createEl("br");
          const lastUpdate = new Date(kb.lastUpdated).toLocaleString();
          infoDiv.createEl("span", { text: `最后更新: ${lastUpdate}` });
        }
        const buttonContainer = kbDiv.createDiv("kb-buttons");
        const editButton = buttonContainer.createEl("button", { text: "编辑" });
        editButton.onclick = () => {
          const modal = new KnowledgeBaseModal(this.app, this.plugin, kb, async (kbData) => {
            this.plugin.stopKnowledgeBaseTimer(kb.id);
            const updatedKb = {
              ...kb,
              ...kbData,
              lastUpdated: (/* @__PURE__ */ new Date()).toISOString()
            };
            this.plugin.settings.knowledgeBases[index] = updatedKb;
            await this.plugin.saveSettings();
            if (updatedKb.autoUpdate && this.plugin.settings.enableKnowledgeBaseAutoUpdate) {
              this.plugin.startKnowledgeBaseTimer(updatedKb);
            }
            this.display();
            new obsidian.Notice("知识库配置已更新");
          });
          modal.open();
        };
        const updateButton = buttonContainer.createEl("button", { text: "增量更新" });
        updateButton.onclick = async () => {
          updateButton.disabled = true;
          updateButton.textContent = "更新中...";
          try {
            await this.plugin.updateKnowledgeBase(kb.id, false);
          } finally {
            updateButton.disabled = false;
            updateButton.textContent = "增量更新";
          }
        };
        const forceUpdateButton = buttonContainer.createEl("button", { text: "强制更新" });
        forceUpdateButton.style.marginLeft = "5px";
        forceUpdateButton.onclick = async () => {
          if (confirm(`确定要强制重新生成知识库 "${kb.name}" 的所有向量吗？这将产生API费用。`)) {
            forceUpdateButton.disabled = true;
            forceUpdateButton.textContent = "强制更新中...";
            try {
              await this.plugin.updateKnowledgeBase(kb.id, true);
            } finally {
              forceUpdateButton.disabled = false;
              forceUpdateButton.textContent = "强制更新";
            }
          }
        };
        const deleteButton = buttonContainer.createEl("button", { text: "删除" });
        deleteButton.onclick = async () => {
          if (confirm(`确定要删除知识库 "${kb.name}" 吗？`)) {
            this.plugin.stopKnowledgeBaseTimer(kb.id);
            this.plugin.settings.knowledgeBases.splice(index, 1);
            await this.plugin.saveSettings();
            this.display();
          }
        };
      });
    }
    containerEl.createEl("h3", { text: "定时任务" });
    new obsidian.Setting(containerEl).setName("定时任务").setDesc(activated ? "管理自动执行 AI 生成任务" : "激活后可添加和运行定时任务，既有配置已保留").addButton((button) => button.setButtonText("添加任务").setDisabled(!activated).onClick(() => {
      const modal = new ScheduledTaskModal(this.app, this.plugin, null, async (taskData) => {
        if (!this.plugin.settings.scheduledTasks) {
          this.plugin.settings.scheduledTasks = [];
        }
        this.plugin.settings.scheduledTasks.push(taskData);
        await this.plugin.saveSettings();
        this.plugin.startScheduledTask(taskData);
        this.display();
      });
      modal.open();
    }));
    if (this.plugin.settings.scheduledTasks?.length > 0) {
      const taskContainer = containerEl.createDiv("scheduled-tasks-list");
      this.plugin.settings.scheduledTasks.forEach((task, index) => {
        const taskDiv = taskContainer.createDiv("scheduled-task-item");
        const taskInfo = taskDiv.createDiv("task-info");
        taskInfo.createEl("strong", { text: task.name });
        if (task.scheduleType === "daily") {
          taskInfo.createEl("span", { text: ` - 每天 ${task.schedule} 执行` });
        } else {
          const dateTime = new Date(task.dateTime);
          taskInfo.createEl("span", {
            text: ` - 将于 ${dateTime.toLocaleString()} 执行`
          });
        }
        taskInfo.createEl("br");
        taskInfo.createEl("small", {
          text: `源文件: ${task.sourcePath} → 目标路径: ${task.targetPath}`
        });
        const buttonContainer = taskDiv.createDiv("task-buttons");
        const editButton = buttonContainer.createEl("button", { text: "编辑" });
        editButton.disabled = !activated;
        editButton.onclick = () => {
          const modal = new ScheduledTaskModal(this.app, this.plugin, task, async (updatedTask) => {
            this.plugin.settings.scheduledTasks[index] = updatedTask;
            await this.plugin.saveSettings();
            this.plugin.startScheduledTask(updatedTask);
            this.display();
          });
          modal.open();
        };
        const deleteButton = buttonContainer.createEl("button", { text: "删除" });
        deleteButton.onclick = async () => {
          if (this.plugin.tasks.has(task.id)) {
            clearTimeout(this.plugin.tasks.get(task.id));
            this.plugin.tasks.delete(task.id);
          }
          this.plugin.settings.scheduledTasks.splice(index, 1);
          await this.plugin.saveSettings();
          this.display();
        };
      });
    }
    containerEl.createEl("h3", { text: "快速生成设置" });
    new obsidian.Setting(containerEl).setName("快速生成配置").setDesc("配置快速生成内容的设置").addButton((button) => button.setButtonText("添加配置").onClick(() => {
      const modal = new QuickGenerateSettingModal(this.app, this.plugin, null, async (settingData) => {
        if (!this.plugin.settings.quickGenerateSettings) {
          this.plugin.settings.quickGenerateSettings = [];
        }
        this.plugin.settings.quickGenerateSettings.push(settingData);
        await this.plugin.saveSettings();
        this.plugin.addCommand({
          id: `quick-generate-${settingData.id}`,
          name: `快速生成: ${settingData.name}`,
          editorCallback: async (editor) => {
            await this.plugin.handleQuickGenerate(editor, settingData);
          }
        });
        this.display();
        new obsidian.Notice("配置已添加");
      });
      modal.open();
    }));
    if (this.plugin.settings.quickGenerateSettings?.length > 0) {
      const settingsContainer = containerEl.createDiv("quick-generate-settings-list");
      this.plugin.settings.quickGenerateSettings.forEach((setting, index) => {
        const settingDiv = settingsContainer.createDiv("quick-generate-setting-item");
        const settingInfo = settingDiv.createDiv("setting-info");
        settingInfo.createEl("strong", { text: setting.name });
        settingInfo.createEl("br");
        settingInfo.createEl("small", {
          text: `模板: ${setting.templatePath} | 上下文长度: ${setting.contextLength} 字符`
        });
        const buttonContainer = settingDiv.createDiv("setting-buttons");
        const editButton = buttonContainer.createEl("button", { text: "编辑" });
        editButton.onclick = () => {
          const modal = new QuickGenerateSettingModal(
            this.app,
            this.plugin,
            setting,
            async (updatedSetting) => {
              this.plugin.settings.quickGenerateSettings[index] = updatedSetting;
              await this.plugin.saveSettings();
              this.plugin.addCommand({
                id: `quick-generate-${updatedSetting.id}`,
                name: `快速生成: ${updatedSetting.name}`,
                editorCallback: async (editor) => {
                  await this.plugin.handleQuickGenerate(editor, updatedSetting);
                }
              });
              this.display();
              new obsidian.Notice("设置已更新");
            }
          );
          modal.open();
        };
        const deleteButton = buttonContainer.createEl("button", { text: "删除" });
        deleteButton.onclick = async () => {
          this.plugin.settings.quickGenerateSettings.splice(index, 1);
          await this.plugin.saveSettings();
          this.display();
          new obsidian.Notice("配置已删除");
        };
      });
    }
    containerEl.createEl("h3", { text: "邮件通知设置" });
    new obsidian.Setting(containerEl).setName("启用邮件通知").setDesc("定时任务完成后发送邮件通知").addToggle((toggle) => toggle.setDisabled(!activated).setValue(this.plugin.settings.emailEnabled).onChange(async (value) => {
      this.plugin.settings.emailEnabled = value;
      await this.plugin.saveSettings();
      this.display();
    }));
    if (activated && this.plugin.settings.emailEnabled) {
      new obsidian.Setting(containerEl).setName("SMTP 服务器").setDesc("例如: smtp.qq.com, smtp.gmail.com").addText((text) => text.setPlaceholder("smtp.example.com").setValue(this.plugin.settings.emailHost).onChange(async (value) => {
        this.plugin.settings.emailHost = value;
        await this.plugin.saveSettings();
      }));
      new obsidian.Setting(containerEl).setName("SMTP 端口").setDesc("使用隐式 TLS 的 SMTP 端口，通常为 465").addText((text) => text.setPlaceholder("465").setValue(String(this.plugin.settings.emailPort)).onChange(async (value) => {
        this.plugin.settings.emailPort = parseInt(value);
        await this.plugin.saveSettings();
      }));
      new obsidian.Setting(containerEl).setName("邮箱账号").setDesc("发送邮件的邮箱账号").addText((text) => text.setPlaceholder("user@example.com").setValue(this.plugin.settings.emailUser).onChange(async (value) => {
        this.plugin.settings.emailUser = value;
        await this.plugin.saveSettings();
      }));
      new obsidian.Setting(containerEl).setName("邮箱密码/授权码").setDesc("邮箱密码或应用专用授权码").addText((text) => {
        text.inputEl.type = "password";
        text.setPlaceholder("password").setValue(this.plugin.settings.emailPass).onChange(async (value) => {
          this.plugin.settings.emailPass = value;
          await this.plugin.saveSettings();
        });
      });
      new obsidian.Setting(containerEl).setName("发件人名称").setDesc("邮件中显示的发件人名称 (可选)").addText((text) => text.setPlaceholder("Obsidian AI Assistant").setValue(this.plugin.settings.emailFrom).onChange(async (value) => {
        this.plugin.settings.emailFrom = value;
        await this.plugin.saveSettings();
      }));
      new obsidian.Setting(containerEl).setName("接收邮箱").setDesc("接收通知的邮箱地址").addText((text) => text.setPlaceholder("recipient@example.com").setValue(this.plugin.settings.emailTo).onChange(async (value) => {
        this.plugin.settings.emailTo = value;
        await this.plugin.saveSettings();
      }));
      new obsidian.Setting(containerEl).setName("测试邮件").setDesc("发送一封测试邮件以验证配置").addButton((button) => button.setButtonText("发送测试邮件").onClick(async () => {
        button.setButtonText("发送中...");
        button.setDisabled(true);
        try {
          await this.plugin.sendEmail(
            this.plugin.settings.emailTo,
            "Obsidian AI 插件测试邮件",
            "<h1>测试成功</h1><p>这是一封来自 Obsidian AI 插件的测试邮件。</p>"
          );
          new obsidian.Notice("测试邮件发送成功！");
        } catch (error) {
          new obsidian.Notice(`发送失败: ${error.message}`);
          console.error(error);
        } finally {
          button.setButtonText("发送测试邮件");
          button.setDisabled(false);
        }
      }));
    }
  }
};
var CustomModelModal = class extends obsidian.Modal {
  constructor(app, plugin, onSubmit) {
    super(app);
    this.plugin = plugin;
    this.onSubmit = onSubmit;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.createEl("h3", { text: "添加自定义模型" });
    const form = contentEl.createDiv();
    const valueInput = form.createEl("input", {
      type: "text",
      placeholder: "模型标识 (例如: company/model-name)"
    });
    valueInput.style.marginBottom = "10px";
    const labelInput = form.createEl("input", {
      type: "text",
      placeholder: "显示名称"
    });
    labelInput.style.marginBottom = "10px";
    const providerSelect = form.createEl("select");
    const providerOptions = [
      { value: "openrouter", label: "OpenRouter" },
      { value: "gemini", label: "Gemini" },
      { value: "deepseek", label: "Deepseek" },
      { value: "siliconflow", label: "SiliconFlow" },
      { value: "openai-compatible", label: "OpenAI兼容" }
    ];
    providerOptions.forEach((provider) => {
      providerSelect.createEl("option", {
        value: provider.value,
        text: provider.label
      });
    });
    providerSelect.style.marginBottom = "10px";
    const customProviderSelect = form.createEl("select");
    customProviderSelect.style.marginBottom = "10px";
    customProviderSelect.style.display = "none";
    const updateProviderSelector = () => {
      customProviderSelect.empty();
      if (providerSelect.value !== "openai-compatible") {
        customProviderSelect.style.display = "none";
        return;
      }
      const providers = this.plugin.settings.openaiCompatibleProviders || [];
      customProviderSelect.style.display = "block";
      if (providers.length === 0) {
        customProviderSelect.createEl("option", {
          value: "",
          text: "请先在设置中添加 OpenAI 兼容供应商"
        });
        return;
      }
      providers.forEach((provider) => {
        customProviderSelect.createEl("option", {
          value: provider.id,
          text: provider.name
        });
      });
    };
    providerSelect.addEventListener("change", updateProviderSelector);
    updateProviderSelector();
    const submitButton = form.createEl("button", {
      text: "添加",
      cls: "mod-cta"
    });
    submitButton.onclick = () => {
      if (valueInput.value && labelInput.value) {
        if (providerSelect.value === "openai-compatible" && !customProviderSelect.value) {
          new obsidian.Notice("请先添加并选择 OpenAI 兼容供应商");
          return;
        }
        const modelData = {
          value: valueInput.value,
          label: labelInput.value,
          provider: providerSelect.value
        };
        if (providerSelect.value === "openai-compatible") {
          modelData.customProviderId = customProviderSelect.value;
        }
        this.onSubmit(modelData);
        this.close();
      } else {
        new obsidian.Notice("请填写所有字段");
      }
    };
  }
  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
};
var OpenAICompatibleProviderModal = class extends obsidian.Modal {
  constructor(app, provider, onSubmit) {
    super(app);
    this.provider = provider;
    this.onSubmit = onSubmit;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.createEl("h3", { text: this.provider ? "编辑 OpenAI 兼容供应商" : "添加 OpenAI 兼容供应商" });
    const form = contentEl.createDiv();
    const nameInput = form.createEl("input", {
      type: "text",
      placeholder: "供应商名称（例如：阿里百炼）",
      value: this.provider?.name || ""
    });
    nameInput.style.marginBottom = "10px";
    const urlInput = form.createEl("input", {
      type: "text",
      placeholder: "接口基地址（例如：https://api.example.com/v1）",
      value: this.provider?.apiBaseUrl || ""
    });
    urlInput.style.marginBottom = "10px";
    const keyInput = form.createEl("input", {
      type: "password",
      placeholder: "API Key",
      value: this.provider?.apiKey || ""
    });
    keyInput.style.marginBottom = "10px";
    const submitButton = form.createEl("button", {
      text: this.provider ? "保存" : "添加",
      cls: "mod-cta"
    });
    submitButton.onclick = () => {
      const name = nameInput.value.trim();
      const apiBaseUrl = urlInput.value.trim();
      const apiKey = keyInput.value.trim();
      if (!name || !apiBaseUrl || !apiKey) {
        new obsidian.Notice("请填写所有字段");
        return;
      }
      this.onSubmit({
        id: this.provider?.id || `provider-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name,
        apiBaseUrl,
        apiKey
      });
      this.close();
    };
  }
  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
};
var ScheduledTaskModal = class extends obsidian.Modal {
  constructor(app, plugin, task = null, onSubmit) {
    super(app);
    this.plugin = plugin;
    this.task = task;
    this.onSubmit = onSubmit;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h3", { text: this.task ? "编辑定时任务" : "新建定时任务" });
    const nameContainer = contentEl.createDiv("scheduled-task-modal");
    nameContainer.createEl("label", { text: "任务名称：" });
    const nameInput = nameContainer.createEl("input", {
      type: "text",
      placeholder: "例如：每日新闻摘要",
      value: this.task?.name || ""
    });
    const sourceContainer = contentEl.createDiv("scheduled-task-modal");
    sourceContainer.createEl("label", { text: "源文件路径：" });
    const sourceInput = sourceContainer.createEl("input", {
      type: "text",
      placeholder: "例如：daily/news.md",
      value: this.task?.sourcePath || ""
    });
    const sourceResultsContainer = sourceContainer.createDiv("path-search-results");
    sourceResultsContainer.style.display = "none";
    let sourceSelectedIndex = -1;
    let sourceResults = [];
    const updateSourceResults = () => {
      sourceResultsContainer.empty();
      if (sourceResults.length > 0 && sourceInput.value) {
        sourceResultsContainer.style.display = "block";
        sourceResults.slice(0, 5).forEach((result, index) => {
          const resultItem = sourceResultsContainer.createDiv("path-search-item");
          if (index === sourceSelectedIndex) {
            resultItem.addClass("selected");
          }
          resultItem.createEl("span", {
            text: result.path,
            cls: `path-type-${result.type}`
          });
          resultItem.addEventListener("click", () => {
            sourceInput.value = result.path;
            sourceResultsContainer.style.display = "none";
          });
        });
      } else {
        sourceResultsContainer.style.display = "none";
      }
    };
    sourceInput.addEventListener("input", () => {
      const query = sourceInput.value;
      sourceResults = this.plugin.searchFilePaths(query, "file");
      sourceSelectedIndex = -1;
      updateSourceResults();
    });
    sourceInput.addEventListener("keydown", (event) => {
      if (!sourceResults.length) return;
      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          sourceSelectedIndex = Math.min(sourceSelectedIndex + 1, sourceResults.length - 1);
          updateSourceResults();
          break;
        case "ArrowUp":
          event.preventDefault();
          sourceSelectedIndex = Math.max(sourceSelectedIndex - 1, 0);
          updateSourceResults();
          break;
        case "Enter":
          event.preventDefault();
          if (sourceSelectedIndex >= 0) {
            sourceInput.value = sourceResults[sourceSelectedIndex].path;
            sourceResultsContainer.style.display = "none";
          }
          break;
        case "Escape":
          sourceResultsContainer.style.display = "none";
          break;
      }
      const selectedItem = sourceResultsContainer.children[sourceSelectedIndex];
      if (selectedItem) {
        selectedItem.scrollIntoView({ block: "nearest" });
      }
    });
    const targetContainer = contentEl.createDiv("scheduled-task-modal");
    targetContainer.createEl("label", { text: "目标路径：" });
    const targetInput = targetContainer.createEl("input", {
      type: "text",
      placeholder: "例如：summaries/news",
      value: this.task?.targetPath || ""
    });
    const targetResultsContainer = targetContainer.createDiv("path-search-results");
    targetResultsContainer.style.display = "none";
    let targetSelectedIndex = -1;
    let targetResults = [];
    const updateTargetResults = () => {
      targetResultsContainer.empty();
      if (targetResults.length > 0 && targetInput.value) {
        targetResultsContainer.style.display = "block";
        targetResults.slice(0, 5).forEach((result, index) => {
          const resultItem = targetResultsContainer.createDiv("path-search-item");
          if (index === targetSelectedIndex) {
            resultItem.addClass("selected");
          }
          resultItem.createEl("span", {
            text: result.path,
            cls: "path-type-folder"
          });
          resultItem.addEventListener("click", () => {
            targetInput.value = result.path;
            targetResultsContainer.style.display = "none";
          });
        });
      } else {
        targetResultsContainer.style.display = "none";
      }
    };
    targetInput.addEventListener("input", () => {
      const query = targetInput.value;
      targetResults = this.plugin.searchFilePaths(query, "folder");
      targetSelectedIndex = -1;
      updateTargetResults();
    });
    targetInput.addEventListener("keydown", (event) => {
      if (!targetResults.length) return;
      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          targetSelectedIndex = Math.min(targetSelectedIndex + 1, targetResults.length - 1);
          updateTargetResults();
          break;
        case "ArrowUp":
          event.preventDefault();
          targetSelectedIndex = Math.max(targetSelectedIndex - 1, 0);
          updateTargetResults();
          break;
        case "Enter":
          event.preventDefault();
          if (targetSelectedIndex >= 0) {
            targetInput.value = targetResults[targetSelectedIndex].path;
            targetResultsContainer.style.display = "none";
          }
          break;
        case "Escape":
          targetResultsContainer.style.display = "none";
          break;
      }
      const selectedItem = targetResultsContainer.children[targetSelectedIndex];
      if (selectedItem) {
        selectedItem.scrollIntoView({ block: "nearest" });
      }
    });
    const modelContainer = contentEl.createDiv("scheduled-task-modal");
    modelContainer.createEl("label", { text: "选择模型：" });
    const modelSelect = modelContainer.createEl("select");
    [...BUILT_IN_MODELS, ...this.plugin.settings.customModels].forEach((model) => {
      modelSelect.createEl("option", {
        value: model.value,
        text: `${model.label} (${model.provider})`
      });
    });
    if (this.task && this.task.model) {
      modelSelect.value = this.task.model;
    }
    const typeContainer = contentEl.createDiv("scheduled-task-modal");
    typeContainer.createEl("label", { text: "执行类型：" });
    const typeSelect = typeContainer.createEl("select");
    const types = [
      { value: "daily", label: "每日执行" },
      { value: "once", label: "单次执行" }
    ];
    types.forEach((type) => {
      typeSelect.createEl("option", {
        value: type.value,
        text: type.label
      });
    });
    if (this.task && this.task.scheduleType) {
      typeSelect.value = this.task.scheduleType;
    }
    const timeContainer = contentEl.createDiv("scheduled-task-modal");
    let timeInput;
    const updateTimeInput = () => {
      timeContainer.empty();
      if (typeSelect.value === "daily") {
        timeContainer.createEl("label", { text: "执行时间：" });
        timeInput = timeContainer.createEl("input", {
          type: "time",
          value: this.task?.schedule || "09:00"
        });
        timeContainer.createEl("div", {
          text: "设置每天执行的时间，格式为 HH:MM（24小时制）",
          cls: "setting-item-description"
        });
      } else {
        timeContainer.createEl("label", { text: "执行时间：" });
        timeInput = timeContainer.createEl("input", {
          type: "datetime-local",
          value: this.task?.dateTime || new Date(Date.now() + 24 * 60 * 60 * 1e3).toISOString().slice(0, 16)
        });
        timeContainer.createEl("div", {
          text: "设置具体的执行日期和时间",
          cls: "setting-item-description"
        });
      }
    };
    typeSelect.addEventListener("change", updateTimeInput);
    updateTimeInput();
    const fileNameContainer = contentEl.createDiv("scheduled-task-modal");
    fileNameContainer.createEl("label", { text: "自定义文件名（可选）：" });
    const fileNameInput = fileNameContainer.createEl("input", {
      type: "text",
      placeholder: "例如：summary-{YYYY}-{MM}-{DD}",
      value: this.task?.customFileName || ""
    });
    fileNameContainer.createEl("div", {
      text: "支持的变量：{YYYY}年份, {MM}月份, {DD}日期, {HH}小时, {mm}分钟",
      cls: "setting-item-description"
    });
    let sendEmail = this.task?.sendEmail !== false;
    new obsidian.Setting(contentEl).setName("发送邮件通知").setDesc("任务执行完成后发送邮件通知").addToggle((toggle) => toggle.setValue(sendEmail).onChange((value) => {
      sendEmail = value;
    }));
    const submitButton = contentEl.createEl("button", {
      text: "保存",
      cls: "mod-cta"
    });
    submitButton.onclick = async () => {
      const taskData = {
        id: this.task?.id || String(Date.now()),
        name: nameInput.value,
        sourcePath: sourceInput.value,
        targetPath: targetInput.value,
        model: modelSelect.value,
        scheduleType: typeSelect.value,
        schedule: typeSelect.value === "daily" ? timeInput.value : void 0,
        dateTime: typeSelect.value === "once" ? timeInput.value : void 0,
        customFileName: fileNameInput.value || void 0,
        // 如果为空则不保存
        sendEmail
      };
      if (!taskData.name || !taskData.sourcePath || !taskData.targetPath || taskData.scheduleType === "daily" && !taskData.schedule || taskData.scheduleType === "once" && !taskData.dateTime) {
        new obsidian.Notice("请填写所有必填字段");
        return;
      }
      await this.onSubmit(taskData);
      this.close();
    };
  }
};
var ImageGenerationModal = class extends obsidian.Modal {
  constructor(app, editor, plugin, initialPrompt = "") {
    super(app);
    this.editor = editor;
    this.plugin = plugin;
    this.settings = plugin.settings;
    this.initialPrompt = initialPrompt;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: "生成图片" });
    const promptContainer = contentEl.createDiv("prompt-container");
    promptContainer.createEl("label", { text: "图片描述提示词:" });
    const promptInput = promptContainer.createEl("textarea", {
      placeholder: "请输入图片描述，例如：一只可爱的小猫坐在窗台上，阳光透过窗户洒在它身上...\n按回车生成，Shift+Enter 换行",
      value: this.initialPrompt
    });
    promptInput.style.width = "100%";
    promptInput.style.height = "100px";
    promptInput.style.marginTop = "5px";
    promptContainer.createDiv({
      cls: "prompt-input-help",
      text: "提示：按回车生成图片，Shift+Enter 换行。"
    });
    const modelContainer = contentEl.createDiv("model-container");
    modelContainer.createEl("label", { text: "图片生成模型:" });
    const modelSelect = modelContainer.createEl("select");
    modelSelect.style.width = "100%";
    modelSelect.style.marginTop = "5px";
    const imageModels = BUILT_IN_MODELS.filter((model) => ["image", "image-siliconflow"].includes(model.provider));
    imageModels.forEach((model) => {
      const option = modelSelect.createEl("option", {
        value: model.value,
        text: model.label
      });
      if (model.value === this.settings.defaultImageModel) {
        option.selected = true;
      }
    });
    const configContainer = contentEl.createDiv("config-container");
    configContainer.style.marginTop = "15px";
    const countContainer = configContainer.createDiv("count-container");
    countContainer.createEl("label", { text: "生成数量:" });
    const countSelect = countContainer.createEl("select");
    countSelect.style.width = "100%";
    countSelect.style.marginTop = "5px";
    for (let i = 1; i <= 4; i++) {
      const option = countSelect.createEl("option", {
        value: i.toString(),
        text: `${i} 张图片`
      });
      if (i === this.settings.numberOfImages) {
        option.selected = true;
      }
    }
    const sizeContainer = configContainer.createDiv("size-container");
    sizeContainer.createEl("label", { text: "图片尺寸:" });
    const sizeSelect = sizeContainer.createEl("select");
    sizeSelect.style.width = "100%";
    sizeSelect.style.marginTop = "5px";
    const sizes = [
      { value: "1K", label: "1024x1024 (标准)" },
      { value: "2K", label: "2048x2048 (高清)" }
    ];
    sizes.forEach((size) => {
      const option = sizeSelect.createEl("option", {
        value: size.value,
        text: size.label
      });
      if (size.value === this.settings.imageSize) {
        option.selected = true;
      }
    });
    const ratioContainer = configContainer.createDiv("ratio-container");
    ratioContainer.createEl("label", { text: "宽高比:" });
    const ratioSelect = ratioContainer.createEl("select");
    ratioSelect.style.width = "100%";
    ratioSelect.style.marginTop = "5px";
    const ratios = [
      { value: "1:1", label: "1:1 (正方形)" },
      { value: "3:4", label: "3:4 (竖版)" },
      { value: "4:3", label: "4:3 (横版)" },
      { value: "9:16", label: "9:16 (手机竖屏)" },
      { value: "16:9", label: "16:9 (宽屏)" }
    ];
    ratios.forEach((ratio) => {
      const option = ratioSelect.createEl("option", {
        value: ratio.value,
        text: ratio.label
      });
      if (ratio.value === this.settings.aspectRatio) {
        option.selected = true;
      }
    });
    const buttonContainer = contentEl.createDiv("button-container");
    buttonContainer.style.marginTop = "20px";
    buttonContainer.style.display = "flex";
    buttonContainer.style.gap = "10px";
    const generateButton = buttonContainer.createEl("button", {
      text: "生成图片",
      cls: "mod-cta"
    });
    generateButton.style.flex = "1";
    const cancelButton = buttonContainer.createEl("button", {
      text: "取消"
    });
    cancelButton.style.flex = "1";
    const progressContainer = contentEl.createDiv("progress-container");
    progressContainer.style.marginTop = "15px";
    progressContainer.style.display = "none";
    const progressText = progressContainer.createEl("div", {
      text: "正在生成图片，请稍候..."
    });
    progressText.style.textAlign = "center";
    progressText.style.color = "#666";
    const submitImageGeneration = async () => {
      const prompt = promptInput.value.trim();
      if (!prompt) {
        new obsidian.Notice("请输入图片描述");
        return;
      }
      try {
        generateButton.disabled = true;
        generateButton.textContent = "生成中...";
        progressContainer.style.display = "block";
        const plugin = this.plugin;
        if (!plugin) {
          throw new Error("插件未找到");
        }
        const options = {
          numberOfImages: parseInt(countSelect.value),
          imageSize: sizeSelect.value,
          aspectRatio: ratioSelect.value
        };
        const result = await plugin.generateImage(prompt, modelSelect.value, options);
        if (!result.success) {
          throw new Error(result.error || "图片生成失败");
        }
        if (result.allPaths && result.allPaths.length > 0) {
          const cursor = this.editor.getCursor();
          let insertText = "";
          result.allPaths.forEach((path, index) => {
            if (index > 0) insertText += "\n";
            insertText += `![[${path}]]`;
          });
          this.editor.replaceRange(insertText, cursor);
          new obsidian.Notice(`成功生成并插入 ${result.allPaths.length} 张图片`);
        }
        this.close();
      } catch (error) {
        console.error("图片生成失败:", error);
        new obsidian.Notice(`图片生成失败: ${error.message}`);
      } finally {
        generateButton.disabled = false;
        generateButton.textContent = "生成图片";
        progressContainer.style.display = "none";
      }
    };
    promptInput.addEventListener("keydown", async (event) => {
      const isPlainEnter = event.key === "Enter" && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey;
      if (!isPlainEnter || event.isComposing) {
        return;
      }
      event.preventDefault();
      await submitImageGeneration();
    });
    generateButton.onclick = submitImageGeneration;
    cancelButton.onclick = () => {
      this.close();
    };
    setTimeout(() => {
      promptInput.focus();
      if (this.initialPrompt) {
        promptInput.setSelectionRange(this.initialPrompt.length, this.initialPrompt.length);
      }
    }, 100);
  }
  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
};
var KnowledgeBaseModal = class extends obsidian.Modal {
  constructor(app, plugin, knowledgeBase = null, onSubmit) {
    super(app);
    this.plugin = plugin;
    this.knowledgeBase = knowledgeBase;
    this.onSubmit = onSubmit;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", {
      text: this.knowledgeBase ? "编辑知识库" : "创建知识库"
    });
    const attachFolderSearch = (containerEl, inputEl) => {
      containerEl.style.position = "relative";
      const resultsContainer = containerEl.createDiv("path-search-results");
      resultsContainer.style.display = "none";
      let selectedIndex = -1;
      let results = [];
      const updateResults = () => {
        resultsContainer.empty();
        if (results.length > 0 && inputEl.value) {
          resultsContainer.style.display = "block";
          results.slice(0, 8).forEach((result, index) => {
            const resultItem = resultsContainer.createDiv("path-search-item");
            if (index === selectedIndex) {
              resultItem.addClass("selected");
            }
            resultItem.createEl("span", {
              text: result.path,
              cls: "path-type-folder"
            });
            resultItem.addEventListener("click", () => {
              inputEl.value = result.path;
              resultsContainer.style.display = "none";
              inputEl.dispatchEvent(new Event("input"));
            });
          });
        } else {
          resultsContainer.style.display = "none";
        }
      };
      inputEl.addEventListener("input", () => {
        const query = inputEl.value;
        results = this.plugin.searchFilePaths(query, "folder");
        selectedIndex = -1;
        updateResults();
      });
      inputEl.addEventListener("keydown", (event) => {
        if (!results.length) return;
        switch (event.key) {
          case "ArrowDown":
            event.preventDefault();
            selectedIndex = Math.min(selectedIndex + 1, Math.min(results.length, 8) - 1);
            updateResults();
            break;
          case "ArrowUp":
            event.preventDefault();
            selectedIndex = Math.max(selectedIndex - 1, 0);
            updateResults();
            break;
          case "Enter":
            if (selectedIndex >= 0) {
              event.preventDefault();
              inputEl.value = results[selectedIndex].path;
              resultsContainer.style.display = "none";
              inputEl.dispatchEvent(new Event("input"));
            }
            break;
          case "Escape":
            resultsContainer.style.display = "none";
            break;
        }
        const selectedItem = resultsContainer.children[selectedIndex];
        if (selectedItem) {
          selectedItem.scrollIntoView({ block: "nearest" });
        }
      });
      inputEl.addEventListener("blur", () => {
        setTimeout(() => {
          resultsContainer.style.display = "none";
        }, 150);
      });
    };
    const nameContainer = contentEl.createDiv("kb-name-container");
    nameContainer.createEl("label", { text: "知识库名称:" });
    const nameInput = nameContainer.createEl("input", {
      type: "text",
      placeholder: "输入知识库名称",
      value: this.knowledgeBase?.name || ""
    });
    nameInput.style.width = "100%";
    nameInput.style.marginTop = "5px";
    const pathContainer = contentEl.createDiv("kb-path-container");
    pathContainer.createEl("label", { text: "文件夹路径:" });
    const pathInput = pathContainer.createEl("input", {
      type: "text",
      placeholder: "选择要作为知识库的文件夹路径",
      value: this.knowledgeBase?.path || ""
    });
    pathInput.style.width = "100%";
    pathInput.style.marginTop = "5px";
    attachFolderSearch(pathContainer, pathInput);
    const selectFolderButton = pathContainer.createEl("button", {
      text: "选择文件夹"
    });
    selectFolderButton.style.marginTop = "5px";
    selectFolderButton.onclick = () => {
      const folderSuggester = new FolderSuggester(this.app, pathInput);
      folderSuggester.open();
    };
    const vectorPathContainer = contentEl.createDiv("kb-vector-path-container");
    vectorPathContainer.createEl("label", { text: "向量存储路径:" });
    const vectorPathInput = vectorPathContainer.createEl("input", {
      type: "text",
      placeholder: "输入向量文件存储的文件夹路径",
      value: this.knowledgeBase?.vectorPath || ""
    });
    vectorPathInput.style.width = "100%";
    vectorPathInput.style.marginTop = "5px";
    attachFolderSearch(vectorPathContainer, vectorPathInput);
    const selectVectorPathButton = vectorPathContainer.createEl("button", {
      text: "选择向量存储文件夹"
    });
    selectVectorPathButton.style.marginTop = "5px";
    selectVectorPathButton.onclick = () => {
      const vectorFolderSuggester = new FolderSuggester(this.app, vectorPathInput);
      vectorFolderSuggester.open();
    };
    const providerContainer = contentEl.createDiv("kb-provider-container");
    providerContainer.createEl("label", { text: "嵌入模型提供商:" });
    const providerSelect = providerContainer.createEl("select");
    providerSelect.style.width = "100%";
    providerSelect.style.marginTop = "5px";
    const providers = [
      { value: "gemini", label: "Google Gemini" },
      { value: "openrouter", label: "OpenRouter" },
      { value: "ollama", label: "Ollama (本地)" }
    ];
    providers.forEach((provider) => {
      const option = providerSelect.createEl("option", {
        value: provider.value,
        text: provider.label
      });
      if (provider.value === (this.knowledgeBase?.embeddingProvider || this.plugin.settings.defaultEmbeddingProvider)) {
        option.selected = true;
      }
    });
    const modelContainer = contentEl.createDiv("kb-model-container");
    modelContainer.createEl("label", { text: "嵌入模型名称:" });
    const modelInput = modelContainer.createEl("input", {
      type: "text",
      placeholder: "输入嵌入模型名称",
      value: this.knowledgeBase?.embeddingModel || this.plugin.settings.defaultEmbeddingModel
    });
    modelInput.style.width = "100%";
    modelInput.style.marginTop = "5px";
    const modelSuggestions = contentEl.createDiv("model-suggestions");
    modelSuggestions.style.marginTop = "10px";
    modelSuggestions.style.fontSize = "12px";
    modelSuggestions.style.color = "#666";
    const updateModelSuggestions = (provider) => {
      let suggestions = "";
      switch (provider) {
        case "gemini":
          suggestions = "推荐模型：text-embedding-004, text-embedding-3-small";
          break;
        case "openrouter":
          suggestions = "推荐模型：text-embedding-3-small, text-embedding-ada-002";
          break;
        case "ollama":
          suggestions = "推荐模型：nomic-embed-text, all-minilm";
          break;
      }
      modelSuggestions.textContent = suggestions;
    };
    updateModelSuggestions(providerSelect.value);
    providerSelect.addEventListener("change", () => {
      updateModelSuggestions(providerSelect.value);
    });
    const autoUpdateContainer = contentEl.createDiv("kb-auto-update-container");
    autoUpdateContainer.createEl("label", { text: "自动更新设置:" });
    const autoUpdateCheckboxContainer = autoUpdateContainer.createDiv();
    autoUpdateCheckboxContainer.style.marginTop = "5px";
    const autoUpdateCheckbox = autoUpdateCheckboxContainer.createEl("input", {
      type: "checkbox"
    });
    autoUpdateCheckbox.checked = this.knowledgeBase?.autoUpdate !== false;
    autoUpdateCheckboxContainer.createEl("span", { text: " 启用自动更新" });
    const frequencyContainer = contentEl.createDiv("kb-frequency-container");
    frequencyContainer.createEl("label", { text: "更新频率（分钟）:" });
    const frequencyInput = frequencyContainer.createEl("input", {
      type: "number",
      placeholder: "输入更新频率（分钟）",
      value: this.knowledgeBase?.updateFrequency || this.plugin.settings.defaultUpdateFrequency,
      min: "1",
      max: "1440"
      // 最大24小时
    });
    frequencyInput.style.width = "100%";
    frequencyInput.style.marginTop = "5px";
    const buttonContainer = contentEl.createDiv("button-container");
    buttonContainer.style.marginTop = "20px";
    buttonContainer.style.display = "flex";
    buttonContainer.style.gap = "10px";
    const saveButton = buttonContainer.createEl("button", {
      text: this.knowledgeBase ? "保存" : "创建",
      cls: "mod-cta"
    });
    saveButton.style.flex = "1";
    const cancelButton = buttonContainer.createEl("button", {
      text: "取消"
    });
    cancelButton.style.flex = "1";
    saveButton.onclick = async () => {
      const name = nameInput.value.trim();
      const path = pathInput.value.trim();
      const vectorPath = vectorPathInput.value.trim();
      const embeddingProvider = providerSelect.value;
      const embeddingModel = modelInput.value.trim();
      if (!name || !path || !vectorPath || !embeddingModel) {
        new obsidian.Notice("请填写所有必填字段");
        return;
      }
      const folder = this.app.vault.getAbstractFileByPath(path);
      if (!folder || !(folder instanceof obsidian.TFolder)) {
        new obsidian.Notice("指定的知识库文件夹路径不存在");
        return;
      }
      const vectorFolder = this.app.vault.getAbstractFileByPath(vectorPath);
      if (!vectorFolder) {
        try {
          await this.app.vault.createFolder(vectorPath);
        } catch (error) {
          new obsidian.Notice(`无法创建向量存储文件夹: ${error.message}`);
          return;
        }
      }
      const kbData = {
        name,
        path,
        vectorPath,
        embeddingProvider,
        embeddingModel,
        autoUpdate: autoUpdateCheckbox.checked,
        updateFrequency: parseInt(frequencyInput.value) || this.plugin.settings.defaultUpdateFrequency
      };
      try {
        await this.onSubmit(kbData);
        this.close();
      } catch (error) {
        new obsidian.Notice(`操作失败: ${error.message}`);
      }
    };
    cancelButton.onclick = () => {
      this.close();
    };
    setTimeout(() => {
      nameInput.focus();
    }, 100);
  }
  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
};
var FolderSuggester = class extends obsidian.FuzzySuggestModal {
  constructor(app, inputEl) {
    super(app);
    this.inputEl = inputEl;
  }
  getItems() {
    return this.app.vault.getAllLoadedFiles().filter((file) => file instanceof obsidian.TFolder).map((folder) => folder.path);
  }
  getItemText(item) {
    return item;
  }
  onChooseItem(item) {
    this.inputEl.value = item;
    this.inputEl.dispatchEvent(new Event("input"));
  }
};
var QuickGenerateSettingModal = class extends obsidian.Modal {
  constructor(app, plugin, setting = null, onSubmit) {
    super(app);
    this.plugin = plugin;
    this.setting = setting;
    this.onSubmit = onSubmit;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h3", { text: this.setting ? "编辑快速生成配置" : "新建快速生成配置" });
    const nameContainer = contentEl.createDiv("quick-generate-modal");
    nameContainer.createEl("label", { text: "配置名称：" });
    const nameInput = nameContainer.createEl("input", {
      type: "text",
      placeholder: "例如：生成总结",
      value: this.setting?.name || ""
    });
    const modelContainer = contentEl.createDiv("quick-generate-modal");
    modelContainer.createEl("label", { text: "选择模型：" });
    const modelSelect = modelContainer.createEl("select");
    [...BUILT_IN_MODELS, ...this.plugin.settings.customModels].forEach((model) => {
      modelSelect.createEl("option", {
        value: model.value,
        text: `${model.label} (${model.provider})`
      });
    });
    if (this.setting && this.setting.model) {
      modelSelect.value = this.setting.model;
    }
    const templateContainer = contentEl.createDiv("quick-generate-modal");
    templateContainer.createEl("label", { text: "模板文件路径：" });
    const templateInput = templateContainer.createEl("input", {
      type: "text",
      placeholder: "例如：templates/summary.md",
      value: this.setting?.templatePath || ""
    });
    const templateResultsContainer = templateContainer.createDiv("path-search-results");
    templateResultsContainer.style.display = "none";
    let templateSelectedIndex = -1;
    let templateResults = [];
    const updateTemplateResults = () => {
      templateResultsContainer.empty();
      if (templateResults.length > 0 && templateInput.value) {
        templateResultsContainer.style.display = "block";
        templateResults.forEach((result, index) => {
          const resultItem = templateResultsContainer.createDiv("path-search-item");
          if (index === templateSelectedIndex) {
            resultItem.addClass("selected");
          }
          resultItem.createEl("span", {
            text: result.path,
            cls: `path-type-${result.type}`
          });
          resultItem.addEventListener("click", () => {
            templateInput.value = result.path;
            templateResultsContainer.style.display = "none";
          });
        });
      } else {
        templateResultsContainer.style.display = "none";
      }
    };
    templateInput.addEventListener("input", () => {
      const query = templateInput.value;
      templateResults = this.plugin.searchFilePaths(query, "file").filter((file) => file.path.endsWith(".md"));
      templateSelectedIndex = -1;
      updateTemplateResults();
    });
    templateInput.addEventListener("keydown", (event) => {
      if (!templateResults.length) return;
      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          templateSelectedIndex = Math.min(templateSelectedIndex + 1, templateResults.length - 1);
          updateTemplateResults();
          break;
        case "ArrowUp":
          event.preventDefault();
          templateSelectedIndex = Math.max(templateSelectedIndex - 1, 0);
          updateTemplateResults();
          break;
        case "Enter":
          event.preventDefault();
          if (templateSelectedIndex >= 0) {
            templateInput.value = templateResults[templateSelectedIndex].path;
            templateResultsContainer.style.display = "none";
          }
          break;
        case "Escape":
          templateResultsContainer.style.display = "none";
          break;
      }
    });
    const contextContainer = contentEl.createDiv("quick-generate-modal");
    contextContainer.createEl("label", { text: "上下文长度（字符）：" });
    const contextInput = contextContainer.createEl("input", {
      type: "number",
      placeholder: "例如：300",
      value: this.setting?.contextLength || "300"
    });
    const submitButton = contentEl.createEl("button", {
      text: "保存",
      cls: "mod-cta"
    });
    submitButton.onclick = async () => {
      const settingData = {
        id: this.setting?.id || String(Date.now()),
        name: nameInput.value,
        model: modelSelect.value,
        templatePath: templateInput.value,
        contextLength: parseInt(contextInput.value) || 300,
        shortcut: this.setting?.shortcut
        // 保留原有的快捷键设置
      };
      if (!settingData.name || !settingData.templatePath) {
        new obsidian.Notice("请填写必填字段");
        return;
      }
      try {
        await this.onSubmit(settingData);
        this.close();
      } catch (error) {
        console.error("保存设置失败:", error);
        new obsidian.Notice(`保存设置失败: ${error.message}`);
      }
    };
  }
  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
};
module.exports = OpenRouterPlugin;

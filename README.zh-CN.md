# OmniFocus AI Capture

[English](README.md) · [下载最新版本](https://github.com/luckykong/raycast-omnifocus-ai/releases/latest)

选中邮件、聊天记录或会议通知，在 Raycast 里运行 **Capture Tasks with AI**。检查拆出的任务，按需补一句备注，按 **⌘↩** 写入 OmniFocus。保存前按 **Esc** 可取消。

例如“1 月 12 日 17 点前交修订稿，1 月 14 日上午 10 点参加评审会”会拆成两项。交稿时间是截止期限，开会时间是执行计划。

## 安装与使用

1. 在 Mac 上准备新版 Raycast 和支持计划日期的 OmniFocus Pro 4.7 或以上版本。数据库也需要支持计划日期。识别需要 Raycast AI 权限或自定义的 OpenAI 兼容接口。
2. 下载 [v1.0.0 源码](https://github.com/luckykong/raycast-omnifocus-ai/archive/refs/tags/v1.0.0.zip) 并解压，在 Raycast 中运行 **Import Extension**，选择包含 `package.json` 的文件夹。部分版本无法直接打开 `.rayext` 构建产物。也可以按[命令行安装说明](README.md#build-from-source)操作。
3. 在 Raycast 设置的 Extensions 里搜索 `ofai` 或 **Capture Tasks with AI**，自行绑定空闲快捷键。Review Language 可切换确认页和备注标题的语言。
4. 首次运行先核对数据发送说明。按 macOS 提示允许 Raycast 控制 OmniFocus。无法读取选区时，检查辅助功能权限或改用仅剪贴板。
5. 默认优先使用选区，选区为空或读取失败时自动读取当前剪贴板。只在启动命令时读取。多项任务可取消勾选、单独编辑或统一补备注。按 **⌘⇧E** 展开或收起全部。

## 识别范围与隐私

- 默认使用 Raycast AI。选择自定义服务时填写 Base URL、模型名和可选的密钥。支持 HTTPS 的 Chat Completions 接口，本机回环地址也支持 HTTP。连接失败不会自动切换服务。
- 识别会向所选服务发送原文、当前时间、时区和个人规则。默认同时发送可用项目路径和标签名。在 **Projects and Tags** 中选择本地匹配或仅收件箱，可避免传出这些名称。切换服务来源、文字来源或 AI 匹配权限后会再次询问。
- 查重仅在本机进行。用于查重的未完成任务标题、数据库标识符和你在确认页输入的备注不会发给模型。默认每项任务都附完整原文，可在 **Original Text** 中关闭。已保存内容遵循 OmniFocus 的同步设置。

## 时间与查重

原文明确的执行时间优先。仅有截止期限时，优先安排在截止日前两天上午 9 点。否则选取 9 点至 17 点之间下一个整点，兼顾临近截止和推迟时间。未指定时刻时，截止按 17 点，计划按 9 点。自动排期不会读取日历空闲情况，请核对重要时间。

默认提前 48 小时提醒。有截止日期时建立相对提醒，只有计划日期时生成固定提醒。错过的提醒会提示并跳过。相似任务会在保存前再次核对，查重可能有遗漏。批量保存意外中断时，先核查 OmniFocus 中已创建的项目，再决定是否重试。

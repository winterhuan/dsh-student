---
description: "从已确认教材生成互动课程，通过 Host 维护 SQLite 学习记录与复核反馈。"
kind: "package-bundle"
---

# @winterhuan/dsh-student

[English](README.md) | 中文

## 概述

从知识库选择已校对的教材章节或单元，制作互动课程，在学习侧栏继续原课堂并保存回答。Host 负责课程、复核和学习记录；模型编写教学草稿。课本原图、Markdown 和媒体保留为文件，核心记录使用 SQLite。新流程不要求每日计划，也不建立家长逐条核对清单。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [延伸阅读](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与待办](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用此包

通过[插件市场](https://winterhuan.github.io/dsh-creative/index.json)安装预构建版本，或在 DSH `0.2.2-rc.5` 中安装以下固定 Git 提交：

```sh
dsh plugin --profile market add 'git+https://github.com/winterhuan/dsh-student.git#v0.2.16&path:/packages/winterhuan/student'
```

将 `market` 替换为你已有的 DSH profile 名称。

在左侧栏打开学习工作区的「智能学习」会话，通过一级菜单「知识库」浏览教材。课文或单元的「生成互动课程」创建独立原生会话；学习侧栏展示保存的请求、生成进度及课堂。档案与教材管理在「课本管理」中。一个工作区共用一名学生的记录，切换会话不会复制学习档案。

领域技能和工具仅在智能学习模式中可用。已有会话保留原模式，会话状态和项目文件不迁移。

将已构建的包安装到 DSH `0.2.2-rc.5` 配置，打开独立的学习工作区并调用 `/study`。

```sh
dsh plugin --profile student add ./packages/winterhuan/student
```

配置需要已提供技能、工具、会话文件系统和沙箱策略。web 配置还提供对话、图片附件和学习工作台侧栏。安装层添加 `student` Host 行和 `preset-student` 模式行，不安装任何创作包。安装或重新构建后重启配置。

DSH `0.2.2-rc.5` Headless 不选择 Web 预设列表。非 Web 配置应禁用 `preset-student`，并在创建 Agent 前通过以下配置补丁加载已安装的 Student Agent 入口：

```yaml
- id: preset-student
  disabled: true
- insert:
    - id: student-headless-capabilities
      name: '@winterhuan/dsh-student/agent'
```

配置需要提供相同的原生工具与文件系统服务。安装已启用现有 `fs-observation-policy` 行，保留单个实例。在 `agent/created` 后加载 Student 入口无法捕获该 Agent 的普通输入归属。重启配置并创建新 Agent 后，再调用 `/study`。

### 导入课本照片

在「学习知识库」选择「课本管理」，即可导入照片、校对 Markdown 正文与裁剪配图。原图长期保留，已有修订与新解析候选稿分开保存。「审核并生成 / 重建知识目录」依次解析未处理页、审核正文、生成候选、审核并发布知识目录。失败保留候选与记录。有效页须连续、全部校对，并填写总页数后才能确认整本。误拍重复页可排除。书中确有的相同页可明确标记对应原页，仍分别计数。

自动处理默认关闭，累计 Jev 预算 `textbooks.reviewBudgetUsd` 默认为 0；服务端需要 `TYPESAFE_API_KEY`。预算按工作区累计，保留不确定请求的费用预留；调整预算不会清空历史费用。生成模型费用另计。`textbooks.autoProcess: true` 允许齐页且解析完成后自动处理，并在已发布来源改变后重建；失败任务不会自动重试。未返回的请求需点击明确标注可能再次计费的重试。此链路已用确定性模型验收，真实 Jev 识别质量需另行验证。

手机接口默认关闭。为 `student` Host 配置 `textbooks: { host: "具体局域网IP", port: 3082, certFile: "证书绝对路径", keyFile: "私钥绝对路径" }` 后，由同一进程提供 `/student/textbooks/v1` HTTPS 接口。管理网页可继续监听 `127.0.0.1:3082`。保留其他 Student 配置；不要向手机提供管理端凭据。在已授权学习会话中生成十分钟一次性配对信息，设备凭证只允许访问此工作区的课本，并可撤销。

文件位于 `.study/textbooks/<book>/pages/<page>/`：`page.json` 指向 `original.*`、不可覆盖的 `revisions/*.md` 和 `assets/*.png`。Agent 可用 `study_status kind=materials` 查课本，指定 `id=课本ID` 分页查正文路径。模型不可用或断线不会删除原图与人工稿；重启扫描持久化任务。解析使用当前会话所选视觉模型，可能产生模型费用。

开发验收：构建后运行 `node packages/winterhuan/student/tests/textbook-native.e2e.mjs`，使用临时工作区、独立 profile、TLS 与确定性视觉模型验证权限、原生工具限制、同步冲突和修订保留。真实教材正文与目录由项目的 Jev 审核流程保留逐项判断、源摘要和请求记录；测试夹具不证明识别准确性。

### 使用融合知识库

书架连接课文伴读、知识地图及原页。搜索可定位课文与知识点；整课阅读保留图文、逐页注音和上下课导航。目录与关系保存在 `.study/textbooks/<book>/knowledge.json`，须经 Jev 审核并匹配当前源内容；过期或损坏时保留原页入口。课页必须已校对，生成受理时重新核验所选范围和实际正文。

### 使用学习内容侧栏

选择「生成互动课程」后，Host 先保存请求与教材快照，再交给原生助手编写教学草稿。即使模型尚未产出课程，请求也会出现在侧栏，刷新后仍可继续。每张卡片显示状态与对应操作；「查看进度」只查询原任务，「继续准备」执行生成或复核。通过复核后才能打开完整课堂。

在课堂提交回答后点「保存课堂回答」。Host 先保存原始提交和同步位置，再复核评分；中断后可重复同步，原回答不重建。返回知识库、播放结束和生成成功均不表示掌握。历史课程仍可查看；新入口只提供互动课程，不提供独立问题学习或今日计划。

### 打开互动课

教学草稿包含导入、解释、示范、引导练习、独立检验与小结。Host 在提交前独立审查计划，生成后核对实际课堂与冻结题目。复核拒绝时保留记录；未提交的计划可以修订后继续，已提交课堂需要从知识库明确发起替代请求。服务暂时不可用时继续同一身份，不猜测已完成阶段。

Student 组合固定官方 OpenMAIC 0.4.0：四个工具和四个 DSH skill，可使用完整课堂、独立 simulation/game/code 组件、课件和教学卡片。Host 默认连接官方服务，Token 剩余不足 24 小时自动续登并核对相同 learner，安全读取遇到明确 401 最多续登重试一次。生成提交遇到拒绝、重定向或未知结果不会自动重发。生成及时返回结构化 job 身份，重启后继续同一活动只轮询原任务。正式记录通过 `study_course` 由 Host 保存；CLI 的业务命令调用同一受授权会话。[24 项方法来源清单](knowledge/skills/study/openmaic/README.zh.md)区分可复用教学方法与官网专用工作流，正文和引用按需读取。

Host 将每次网络请求（包括响应正文）限制在 `requestTimeoutMs`（默认 30 秒）内，每次授权或生成操作限制在 `operationTimeoutMs`（默认 120 秒）内；响应读取超过 8 MiB 时停止，不进入 JSON 解析。取消本地等待保留已接受的 job，不代表服务已取消。轮询地址和每次读取重定向必须保持已配置原点；原始错误及响应头不进入工具回执。

独立的已安装 Chrome 窗口通过官方登录流程核对账号后播放课堂；挑战保留同一窗口供家长登录，普通系统浏览器保持自身登录状态。

在「插件 → 内置插件配置 → Student → OpenMAIC 授权」填写 accessCode、OpenMAIC 账号和密码，点击「保存」。页面只显示配置状态，不回显已保存值；留空保留原值，关闭页面丢弃未保存输入。部分保存失败时，成功字段清空，失败字段保留供重试。账号和密码用于登录续期，accessCode 用于课程生成授权；保存只更新 DSH 凭据存储，不立即登录或生成课程。填写已有课程所属账号，避免后续授权与原学习记录不一致。

安装 Student 会启用 profile 已有的 DSH Credentials provider，包括 headless。保留已配置的存储，显式用户补丁仍优先；已保存引用优先于环境后备。Student 的 `openmaic` Host 配置默认引用 `OPEN_MAIC_USER`、`OPEN_MAIC_PASSWORD` 和 `OPEN_MAIC_ACCESS_CODE`，由受保护的 provider 解析值，不将值写入插件配置。账号授权与 job 恢复使用 provider 的私有 grant 记录。`browserProfileRoot` 可指定私有的持久化 Chrome 目录，默认使用 `DSH_HOME/student-openmaic-browser`（或 `~/.dsh/student-openmaic-browser`）。打开或继续课堂时核对过期时间；Host 释放时关闭所属 Chrome context，重启后复用该 profile。预构建包包含固定官方 Host 及其 npm 依赖，通过仅发布客户端的 Loader 行提供未修改的官方浏览器 bundle，并将工具和技能限定在 Student 模式内。安装无需构建或修改安装器策略；生成的 `lib/openmaic/source.json` 记录固定源码与依赖锁。

Student 在 Web 和 Headless 中启用 profile 已有的 `fs-observation-policy`，先于原生文件工具注册。原生覆盖要求先读取，拒绝已改变版本和并发创建；重试前重新读取并合并。Session 重启后须重新读取。Shell 命令、外部编辑和多文件迁移不受该单文件保护，须保留备份并报告冲突或部分完成。

DSH 从启动命令所在目录读取项目 `.env`，同时支持 `$DSH_HOME/.env`；切换 profile 不会自动加载另一个工作目录的 `.env`。独立验收请从包含凭据的项目目录启动，或通过 DSH 凭据设置保存引用；修改 `.env` 后重启 Host。不要把密码粘贴到对话或课程文件。

### 档案与历史

档案保留学生、学期、地区、年级与真实用户设置。可用旧题、原回答和历史评价沿用原结果，不因缺少新复核凭证统一失效；帮助或实际作答日期未知时保持未知，不要求逐条补录。现有教材管理、档案表单、知识地图和历史练习查询仍可使用。新课程直接使用知识库选定范围，不要求先建立每日任务或逐科学校进度。

<a id="use-default-textbooks"></a>
### 默认教材与知识地图

随包教材和十二份语文、数学、英语知识地图可作为参考，但不会自动建立校内进度。新课程入口使用知识库已确认的正文。默认材料的来源和读取方法见[默认教材](knowledge/skills/study/references/default-textbooks.md)。

<a id="use-the-knowledge-map"></a>

已有能力统计继续依据原回答与有效评价推导，保留原范围、帮助和实际日期。未知信息不贡献独立作答日；课程生成、内容复核和播放结束均不授予掌握或奖励。聊天导航、模型示范及组件点击也不是课堂提交。

-----

<a id="understand-the-implementation"></a>
## 理解实现

职责与信任边界见[学生学习子系统](https://github.com/winterhuan/dsh-creative/blob/codex%2Fstudent-openmaic-loop/docs/subsystems/student.zh.md)。在仓库根目录通过 `pnpm --filter @winterhuan/dsh-student build` 构建，通过 `pnpm --filter @winterhuan/dsh-student test` 测试。

Host 入口负责已验证工作区读取、类型化手动保存和配置。`./agent` 导出在 `student` preset 及继承它的原生子 Agent 组合内注册领域技能和工具。preset 提供任务专属 persona 和显式原生工具组合，不改变默认模式。学习模式使用文件、搜索、网页、提问、呈现和系统对应的 shell 工具，不默认挂载委派或创作生产工作流。

<details>
<summary>实现细节——点击展开</summary>

[配置补丁](cordis.patch.yml)加载[宿主插件](src/index.ts)。[知识地图加载器](src/curriculum.ts)读取并校验 `knowledge/curriculum/` 里的十二份地图与 `knowledge/curriculum/exercises/` 习题库，状态文件只保存目标引用。[学习状态更新器](src/learning/update/index.ts)检查课程、概念关联、奖励与复习转换，用地图校验内置目标引用，并从作答、纸上结果和错题阶段推导掌握状态、薄弱点与每日建议；[状态定义](src/schema.ts)校验模型输入和持久化数据，并迁移去掉已删除的时长字段。新增集合有默认空值，旧档案读取时不猜测概念关联。面板和工具共用持久化的题目、已提交答案、提示请求、纸上结果与工作区习题；辅导评分必须对应已保存题目和学生原始回答。示范保留在教学内容里。已发布练习单冻结每题的内容、目标与历史背景；来源错题更改或删除不影响练习单使用，替换卷面需要新身份。练习册照片核对后保留原答案和结果，不把接收时间当成实际作答日期。原生工具参数由同一输入定义投影生成。DSH 的常规工具日志记录调用和结果。

[记录服务](src/records/service.ts)按规范化工作区分配 `$DSH_HOME/student-records/<workspace-hash>/records.sqlite`；未设置 DSH_HOME 时使用 `~/.dsh/student-records`。SQLite 按[存储结构](../../../docs/storage-v2.zh.md)分表保存学生、学期、教材页与章节、课程、学习记录、课堂原始事件、回答和评价版本，事务同时提交相关记录，版本比较拒绝并发覆盖。每页只保留一份确认 Markdown；同一课程每次重学都有独立的学习记录和成绩。教材和媒体继续通过工作区文件系统读取。普通学习须使用受限沙箱，数据库不得处于工作区、额外可写根或系统临时目录内。

[课程操作](src/records/courses.ts)由原生工具、Remote 与认证 CLI 共用。请求在模型执行前落库；来源快照、题目、原始提交、评分和同步位置保留原身份。长时间生成与复核在事务外执行，回答与检查点先一起保存，评分通过后再接受，并保存受保护复核凭证的身份。模型临时故障最多自动重试一次，拒绝结果按内容缓存。课程导航与生成只读本地记录，不顺带核验其他课堂作答；同步和学业查询仍核验原来源。生成题目与审定清单不符时，Host 直接拒绝，不调用模型。草稿格式按课程或档案单独加载。

新工作区从空的 v2 数据库开始；更早的 Student 数据库会被拒绝且保持原样，不做迁移。SQLite 在线备份包含已提交 WAL 内容，以及全部登记教材文件和 SHA-256。恢复先校验文件和数据库完整性，再写入新的同级工作区，不覆盖当前工作区。

### 验证与恢复

`study_course action=validate` 验证当前正式记录。`action=backup` 返回本工作区的备份身份；`action=restore id=备份身份` 恢复缺少记录并报告冲突。恢复不覆盖已有回答。原生 Agent 使用这个工具，不读取管理凭据。

CLI 使用 `--url` 指定 Host、`--session` 指定受授权原生会话，业务动作与 `study_course` 相同。操作者通过 `STUDENT_HOST_COOKIE` 提供现有认证 Cookie；HTTP 只允许本机回环，远程需 HTTPS。不带 `--url` 的 `validate` 仅检查旧工作区 JSON。`schema` 和 `example` 仍提供只读格式资料。

从可信的工作区文件恢复已确认的学习档案和课本时，先停止 Student Host，再运行 `node <installed-package>/lib/cli.js import-library --workspace <root>`。目标 v2 数据库须为空。命令用一个事务写入学生、学期、课本及与正文匹配的章节目录，Markdown 和图片沿用原路径。导入后启动 Host，重新打开学习知识库。

构建与类型检查在子模块运行 `pnpm run typecheck`、`pnpm run build`，共享合同变更运行 `pnpm test`。原始回答保留、重复同步、评分变更、来源变化和恢复冲突由[业务测试](tests/records.spec.ts)覆盖，事务回滚和备份由[存储测试](tests/record-store.spec.ts)覆盖。真实界面必须使用独立 DSH profile 验证。

</details>

-----

<a id="further-exploration"></a>
## 延伸阅读

- [学习技能](knowledge/skills/study/SKILL.md)——家长设置与日常辅导。
- [OpenMAIC 教学与恢复](knowledge/skills/study/references/openmaic.md)——完整课堂、独立内联教学与受限授权。

- [教学参考](knowledge/skills/study/references/teaching.md)——学科方法和答案核验。
- [知识地图](knowledge/skills/study/references/knowledge-map.md)——内置知识点、掌握状态与巩固回路。
- [学习系统决策](https://github.com/winterhuan/dsh-creative/blob/feat%2Fstudent-native-chat/.agents/notes/implemented/feature/2026-10-05-student-learning.zh.md)——证据、来源与奖励边界。
- [默认教材决策](https://github.com/winterhuan/dsh-creative/blob/feat%2Fstudent-native-chat/.agents/notes/implemented/feature/2026-10-10-student-default-textbooks.zh.md)——随包资料与校内匹配限制。
- [知识地图决策](https://github.com/winterhuan/dsh-creative/blob/feat%2Fstudent-native-chat/.agents/notes/implemented/feature/2026-10-12-student-knowledge-map.zh.md)——内置地图、薄弱点规则与工作台主标签。
- [全面改造决策](https://github.com/winterhuan/dsh-creative/blob/feat%2Fstudent-native-chat/.agents/notes/implemented/feature/2026-10-30-student-overhaul.zh.md)——取消时长限制、习题知识库、1 / 7 / 16 / 35 复习与家长/学生流转简化。

<a id="model-experience"></a>
## 模型体验

### 学习指引与记录

#### 模型可见内容

Student 模式提供 `study_course`、`study_status` 与 `study_review`。技能正文、草稿 schema、原教材快照及教学方法按需读取。Agent 编写草稿，Host 保存正式记录。独立课程与评分复核使用当前模型路由的新上下文，不继承辅导历史或工具；受保护凭据不进入参数或学习记录。

#### Token 影响

同一原生首轮消息中，添加 `study_course` 前后的固定密度估算为 1,404 与 1,643 tokens，增加 239。该比较固定其他消息与工具，只衡量新增工具定义，不代表完整 Web 提示、提供方计费或整课成本。24 份官方方法正文仍按需加载。

#### KV Cache 影响

插件使用常规 DSH 技能与工具历史，不改写已有消息，独立内容复核使用单独的新上下文，不能复用辅导历史的 KV Cache。

## 已知限制与待办

<a id="known-limitations-and-deferred-work"></a>

- 依赖单个 Host 和外部模型／OpenMAIC 服务，不支持多端离线编辑合并。内容复核可能拒绝生成器改写的题目，也不能证明教学绝无错误。
- 不导入更早的 Student 记录。校订教材页会替换 Markdown，不保留旧正文；已记录的题目来源范围随之不再对应该页。恢复生成单独的工作区，不合并到当前工作区。
- 正常沙箱限制工作区与 Shell 写入；机主主动提权或通过其他不受限会话修改 Host 文件不在保证范围内。数据库不是加密资料库。
- 课堂原始答案通过授权来源读取。缺少实际日期、帮助、图片或音频时保留未知；历史无题目计划的课堂可保存回答，但不能自动补造新复核依据。
- 正式入口只生成互动课程；历史纸面练习和本地教学组件保持读取能力。物理打印、移动端离线同步与教学效果不由单元测试证明。
- 安装命令中的发布标签保持已有远程版本；本地源码与构建不会自动更新日常 profile。发布前须完成独立环境验收。

<a id="dev-note"></a>
### 开发备注

无。

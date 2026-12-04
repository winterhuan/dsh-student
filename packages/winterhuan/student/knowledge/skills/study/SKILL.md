---
name: study
description: 从 Student 教材库选定的材料生成互动课程，或在提交中断后重试同一课程。
---

# 生成教材互动课程

从教材库的制课消息取得课程 ID。缺少 ID 时用 `study_course action=list` 查找当前选定的教材，再用 `action=read` 核对范围。复用已有档案；无需补录档案。

调用 `study_course action=continue`，传原课程 ID。用户补充了教学目标、互动方式或题数时，将这些要求放进 `requirement`。Host 从已确认的教材选页上传正文和页图附件，原文不用粘贴进指令。教学方式使用官方 openmaic-teach；展示技能为 openmaic-slide、openmaic-widget 和 openmaic-render。

生成中用 `action=continue` 和原 ID 查询远端进度；`action=read` 只读本地状态，不刷新生成任务。首次提交前加载官方 openmaic-teach，以其方法组织教学要求。遇到错误说明具体原因，重试同一记录。以真实返回的 ready 状态报告生成完成。

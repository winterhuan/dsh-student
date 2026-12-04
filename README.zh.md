# @winterhuan/dsh-student

[English](README.md) | 中文

面向小学生的教材知识库、互动课程与由 Host 保存的学习记录。

[插件说明](packages/winterhuan/student/README.zh.md) · [发布包](https://github.com/winterhuan/dsh-student/releases/download/v0.2.23/winterhuan-dsh-student-0.2.23.tgz)

在 DSH `0.2.2-rc.5` 中启用「自定义插件市场」，在「发现」添加 `https://winterhuan.github.io/dsh-creative/index.json`。也可用 pnpm 11.7.0 安装已构建的 Git 版本：

```sh
dsh plugin --profile market add 'git+https://github.com/winterhuan/dsh-student.git#v0.2.23&path:/packages/winterhuan/student'
```

将 `market` 替换为你已有的 DSH profile 名称。

默认使用 Node 24，也兼容 Node 22.19 及以上；pnpm 版本为 11.7.0。

```sh
git clone https://github.com/winterhuan/dsh-student.git
cd dsh-student
git submodule update --init
pnpm install
pnpm run typecheck
pnpm run build
pnpm test
```

upstream 子模块提供客户端测试源码。构建使用发布版 DSH 依赖。插件源码位于 `packages/winterhuan/student`。

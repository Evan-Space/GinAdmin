# GinAdmin Agent 指南

面向 AI agent(Claude、Codex、Cursor 等)。进入项目后请先阅读本文件。

## 项目简介

GinAdmin 是一个前后端分离的后台管理系统(monorepo),包含用户、角色、菜单、部门、权限(RBAC)、文件上传、仪表盘等功能。

## 目录结构

```text
apps/server/   Go 后端(Gin + GORM + Casbin)
apps/web/      React 前端(Vite + Ant Design)
docker-compose.yml   mysql / backend / frontend 一键编排
Makefile             常用命令封装
go.work              Go workspace(使用 ./apps/server)
pnpm-workspace.yaml  pnpm workspace(apps/*)
```

## 技术栈

- 后端:Go、Gin、GORM(MySQL)、Casbin(RBAC)、JWT、Cobra、Zap + lumberjack/rotatelogs、validator、goccy/go-yaml
- 前端:React 19、TypeScript、Vite、Ant Design 6、TanStack Router(file-based)、Zustand、ahooks、Tailwind CSS
- 包管理:pnpm(前端)、Go modules(后端)

## 常用命令

```bash
# 根目录
pnpm dev:web          # 启动前端
pnpm dev:server       # 启动后端(go run . server)
pnpm build:web        # 构建前端
pnpm build:server     # 构建后端到 apps/server/bin/gin-admin

make up / down / build / restart / status / logs / logs-back   # Docker 相关
```

默认端口:前端 80(Docker)、后端 8080、MySQL 3306。数据库初始化 SQL 位于 `apps/server/SQL`。

## 后端结构(apps/server)

```text
main.go                入口
cmd/                   Cobra 命令(root.go、service、bootstrapx)
app/                   应用初始化
config/                配置(config.yaml、config.docker.yaml、autoload)
api/                   API 入口
rbac_model.conf        Casbin 模型
internal/
  routers/             路由注册
  middleware/          中间件(鉴权、权限等)
  controller/          控制器(admin_user、auth、dept、menu、role、upload...)
  service/             业务逻辑
  model/               GORM 模型
  validator/           参数校验(form/)
  access/casbin/       权限控制
  runtime/ global/     运行时与全局对象
  pkg/                 logger、response、request、errors、utils
```

约定:

- 分层:router → controller → service → model,controller 不直接写复杂业务与 SQL。
- 统一使用 `internal/pkg/response` 返回结果,`internal/pkg/errors` 处理业务错误。
- 新增接口需同步:路由、校验 form、菜单/API 映射与 Casbin 权限(见 `service/casbin_sync.go`)。
- 日志使用 Zap,不要用 `fmt.Println`。
- 配置改动同时检查 `config.yaml` 与 `config.docker.yaml`。

## 前端结构(apps/web)

```text
src/pages/__root.tsx      根路由
src/pages/_layout.tsx     后台布局路由
src/pages/_layout/        后台页面
src/pages/login/          登录页
src/layout/               Header/Sider/Content/Footer,constants.tsx 为侧边栏菜单
src/request/              API 请求层(request.ts 为共享请求封装)
src/store/                Zustand stores
src/style/                antd 主题与全局样式
src/routeTree.gen.ts      自动生成,禁止手改
```

约定:

- 详细规则见 `apps/web/CLAUDE.md`,大改动前请先阅读。
- 页面使用 `createFileRoute`;新页面需出现在侧边栏时更新 `src/layout/constants.tsx`,菜单 key 与路由路径一致。
- API 放在 `src/request/<domain>`,定义请求/响应类型;不硬编码后端 origin;401 与错误处理集中在共享请求层。
- 优先使用 Ant Design 组件,Tailwind 仅用于少量布局工具类。
- 页面需有 loading / empty / error / disabled 状态,避免 `any`。
- 前端不得保存第三方模型 API Key,AI 产生的高影响操作必须用户确认。

## 验证方式

- 后端:`cd apps/server && go build ./... && go vet ./...`
- 前端:`pnpm build:web`(当前无测试脚本)

## 修改原则

- 贴合现有风格,不做无关重构,不引入不必要依赖。
- 不覆盖用户已有修改。
- 不提交密钥、真实密码;`config.yaml`、docker-compose 中的数据库密码仅用于本地开发。
- 架构性约定变更后,同步更新本文件或相关文档(`apps/web/docs`、`apps/server/docs`)。

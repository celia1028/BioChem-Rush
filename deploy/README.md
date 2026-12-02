# 腾讯云部署与验收

本版本为现有静态游戏增加独立账号和持久存档，适用于 Ubuntu 云服务器。代码已在本机通过接口与模拟页面状态测试，尚未在云服务器构建或公开部署，真实浏览器的视觉验收也待完成。

## 请求和数据如何流动

浏览器通过 HTTPS 访问 Caddy。Caddy 将请求转给 Node.js 服务，静态文件由该服务返回，`/api/` 请求读写 SQLite。应用端口不映射到公网，公开端口为 Caddy 的 80 和 443。

题库仍由 Git 中的 JSON 管理，发布时只复制游戏所需文件到 `public/`。题库源稿、数据库、备份、开发预览和服务端源码均不作为静态文件返回。

| 表 | 内容 | 关键约束 |
| --- | --- | --- |
| users | 用户名、加盐密码哈希、创建时间 | 用户名唯一，不保存明文密码 |
| sessions | 登录令牌的哈希、用户 ID、过期时间 | 每次服务端请求按会话确认用户 |
| saves | 用户 ID、版本号、JSON 存档、更新时间 | 一人一份存档，通过外键关联用户并拒绝过期版本写入 |

会话 Cookie 使用 HttpOnly、SameSite=Lax，正式 HTTPS 环境另设 Secure。服务端从会话中取得用户 ID，并核对客户端当前账号，避免其他标签页切换账号后误写存档。数据库表在启动时初始化，不在每次请求中改表。

## 先完成的配置

1. 确定域名，可注册状态和实际首购、续费价格以下单页面为准。域名注册完成后按注册商要求实名认证。
2. 若服务器位于中国大陆，先按腾讯云要求完成 ICP 备案，再开通域名访问。腾讯云说明：https://cloud.tencent.com/document/product/1207/45756 。不通过改端口绕过备案要求。
3. 在服务器终端执行以下只读命令，确认系统、磁盘和当前端口。终端输出用于确认部署条件，不需要提供任何登录密码或私钥。

```sh
lsb_release -ds
uname -m
free -h
df -h /
sudo ss -lntp
docker --version
docker compose version
```

若没有 Docker，按对应 Ubuntu 版本的官方步骤安装 Docker Engine 与 Compose 插件，不重装系统：https://docs.docker.com/engine/install/ubuntu/ 。若现有服务已占用 80、443，先确认服务用途再调整配置。

## 域名和 HTTPS

ICP备案通过后，将根域名的 A 记录指向服务器公网 IPv4。没有配置 IPv6 服务时不添加 AAAA 记录。腾讯云防火墙放行 TCP 80、443，并保留已有管理入口规则。

复制 `.env.example` 为 `.env`，填写已注册、已备案的实际域名：

```dotenv
APP_DOMAIN=your-domain.cn
```

Compose 会将 `APP_ORIGIN` 设为该域名的 HTTPS 地址。它同时用于校验写入请求来源和设置安全 Cookie。不要填写其他站点地址。域名解析和端口可用后，Caddy 自动申请及续期证书：https://caddyserver.com/docs/automatic-https 。

## 启动和更新

将审阅后的项目版本放到服务器目录后，在项目根目录运行：

```sh
docker compose up -d --build
docker compose ps
docker compose logs --tail=60 app caddy
```

数据库保存在命名卷 `biochem_data`，容器重新构建不会删除该卷。不要用 `docker compose down -v` 更新应用，该命令会删除数据卷。日常更新先备份，再更新代码，最后重新运行 `docker compose up -d --build`。

本机没有 Docker，因此当前未执行镜像构建与 Compose 启动；这两项由服务器验收确认。

## 亲手验收

每一步记录操作时间、预期结果和实际结果。使用测试账号，不录入真实的其他用户数据。

1. 打开 HTTPS 域名，以游客身份开始答题，提交一题。
2. 注册测试账号，确认游客进度已带入且页面显示云端同步成功。
3. 刷新并进入闯关，确认题号、已提交状态及资源不变，无法重复领模块奖励。
4. 清除此网站浏览器数据，重新打开并登录同一账号，确认进度恢复。
5. 使用另一浏览器登录，检查自由模式收藏、错题和当前练习是否恢复。
6. 注册第二个测试账号，确认不能看到第一个账号的存档。
7. 两个浏览器登录同一账号，分别产生新进度，确认冲突提示出现且选择前不覆盖云端。
8. 执行 `docker compose restart app`，再次登录确认数据仍在。
9. 执行下面的备份，在独立测试库中检查备份能否读取；通过后再邀请他人试玩。

## 备份

SQLite 的在线备份接口用于生成一致快照，不直接复制正在写入的 WAL 数据库文件。

```sh
docker compose exec -T app node server/backup.mjs /data/backups
```

备份仍在服务器的数据卷中。还应通过受控通道将备份复制到服务器之外，并保留最近可用版本；不要将含用户信息的数据库或备份提交到 GitHub。恢复前先停应用、保留当前数据库，使用已验证备份替换并重新启动。正式操作前先在独立测试目录演练。

## 开发测试

安装开发依赖后运行：

```sh
pnpm install --frozen-lockfile
node --test server/server.test.mjs
node scripts/build_public.mjs
node --test server/page.test.mjs
node scripts/check_progress.cjs
```

`server.test.mjs` 验证用户隔离、密码与令牌存储、登录过期、重复注册、限流、来源校验、存档冲突、账号切换和重启持久性。`page.test.mjs` 在 DOM 模拟环境执行真实页面脚本，覆盖提交状态恢复、收藏、清除浏览器数据后的重新登录与冲突选择。它不能验证 CSS 视觉布局或真实浏览器兼容性。

## 部署记录

| 项目 | 当前状态 |
| --- | --- |
| 本机接口与模拟页面测试 | 已通过，详见测试输出 |
| 真实浏览器验收 | 待完成，Codex 内置浏览器工具本次连续超时 |
| 域名购买与实名认证 | 待项目作者操作 |
| ICP 备案 | 待项目作者操作 |
| 服务器镜像构建、DNS、HTTPS | 待完成 |
| 数据库备份与恢复演练 | 本机备份检查后，仍需服务器实测 |
| 对外开放 | 尚未上线 |

每次正式部署记录日期、Git 提交版本、配置变更和实际验收结果，保留失败与恢复过程的操作记录。

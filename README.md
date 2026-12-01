# dsh-ima-checkin — ima 每日签到领算力

DeepSeek Harness 插件：**ima（ima.qq.com）每日签到自动领取算力**，带左侧栏入口面板。

## 安装方法

1. 打开 DeepSeek Harness 的「插件」页面，点击「添加插件」。
2. 填入本仓库地址：`https://github.com/Miaojinzhe/dsh-ima-checkin`
3. 安装完成后在插件列表中启用，重启或刷新后左侧栏出现「ima 签到」入口。

> 也可在任意支持 DSH 插件的会话中让智能体执行：`plugin_manager install_bundle`，target 填本地仓库目录。

## 功能

- 左侧栏「ima 签到」图标 → 打开面板；所有会话全局可用。
- 后台每天在设定时间（默认 09:00）自动签到，领取每日 50 算力；满 7 天的周奖励自动领取。
- 幂等：重复签到返回「今日已签」不报错；token 到期自动续期，必要时回退读取 IMA 桌面客户端凭据。
- 面板可开关自动签到、改签到时间、手动「立即签到」、查看今日/本周进度与最近记录。
- 凭据只写 DSH 凭据库（`IMA_X_IMA_COOKIE` / `IMA_X_IMA_BKN` / `IMA_X_IMA_TOKEN_EXPIRES_AT`），不落在插件目录；绝不在响应里回传完整 cookie。

## 首次使用

1. 安装并启用本插件后，点左侧栏的「ima 签到」星形图标。
2. 在「凭据」区粘贴从已登录 ima.qq.com 复制的完整 `x-ima-cookie`（含 `IMA-TOKEN`），点「保存并验证」；也可点「从 IMA 桌面客户端同步」自动读取本机已登录凭据。
3. 在「自动签到」区确认开关已开、签到时间合适；可点「立即签到」马上试一次。

## 上游接口（2026-11-06 真机实测）

- 查状态：`POST https://ima.qq.com/cgi-bin/daily_login_activity/get_activity_info`
- 签到：`POST https://ima.qq.com/cgi-bin/daily_login_activity/check_in`，body `{"type":1}`（每日）/ `{"type":2}`（满签奖励）
- 幂等：`code 1002` = 今天已签；`code 1004` = 满签奖励未解锁，静默跳过。

## 限制

- 单账号模型；活动至 2026-12-31（以 ima 官方为准）。
- 仅调用官方页面同款接口，每天 1 次（满签日 2 次），不伪造设备指纹、不绕过风控。
- 不查询算力余额、不做其它活动类型（邀请/浏览器任务等）。

MIT.

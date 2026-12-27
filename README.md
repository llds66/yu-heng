<p align="center">
  <img src="https://imgbed.lldsss.com/file/yu-heng/1796267229028_yu-heng.png" width="112" alt="app icon">
</p>

<h1 align="center">Yuheng</h1>

<p align="center">
  <strong>一款轻量的 Codex 额度监控工具，常驻 Windows 系统托盘。</strong><br>
基于 <a href="https://nsh.dev/">Native Shell</a> 构建。
</p>

<p align="center">
  <a href="#功能">功能</a> · <a href="#截图">截图</a> · <a href="https://github.com/llds66/yu-heng/releases">Windows安装</a>
</p>

> Yuheng 需要访问 ChatGPT 接口获取 Codex 额度信息。如果当前网络无法直连相关接口，请配置代理或开启代理软件的 TUN 模式。见 <a href="#网络代理问题">网络代理问题</a>


## 截图

<p align="center">
  <img src="https://imgbed.lldsss.com/file/yu-heng/1796468320540_preview0.png" alt="截图">
</p>

| 线性 | 分段 |
| :---: | :---: |
| ![线性](https://imgbed.lldsss.com/file/yu-heng/1796468314596_preview1.png) | ![分段](https://imgbed.lldsss.com/file/yu-heng/1796468474726_Codex__Window__2026-12-05_07.00_PM.png) |

| 环形 | 刻度 |
| :---: | :---: |
| ![环形](https://imgbed.lldsss.com/file/yu-heng/1796468547545_Codex__Window__2026-12-05_07.01_PM.png) | ![刻度](https://imgbed.lldsss.com/file/yu-heng/1796468556220_Codex__Window__2026-12-05_07.02_PM.png) |

## 功能

- 动态托盘图标、浮窗图表两种方式查看额度
- 四种额度展示样式
- 明亮、深色与跟随系统主题
- 账号信息模糊
- Windows 开机自启
- 系统托盘运行
- 自动更新

## 额度获取方式

Yuheng 读取本机 Codex 登录凭证（默认位于 `~/.codex/auth.json`），请求 ChatGPT 额度接口，展示 5 小时和 7 天的额度及重置时间。


## 网络代理问题

Yuheng 获取 Codex 额度需要请求 ChatGPT 接口。目前应用的网络代理适配问题尚未解决，原生网络请求可能无法使用系统代理。如果无法直连相关接口，可能需要开启代理软件的 TUN 模式，但不保证能够解决所有网络问题。

## 相关链接

发布版本使用 `YY.MDD.MICRO`，例如 `26.1227.1`，Tag 为 `v26.1227.1`。日期按 Asia/Shanghai 确定：年份两位（2010–2099）、月份不补零、日期两位；当日序号从 1 开始递增，跨日和跨年重置。草稿占用版本号，内部构建不占号；历史版本保留。

[**LINUX DO 社区**](https://linux.do) (真诚 、友善 、团结 、专业)

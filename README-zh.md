# Activity Check-in Reminder

[English](README-en.md) | 中文

一个用于保存活动页面并提醒按时打卡的浏览器扩展。项目基于 Chrome Extension Manifest V3，可在 Chrome、Edge 等 Chromium 浏览器中通过“加载已解压的扩展程序”安装。

## 功能特性

- 收藏当前活动页面，记录标题、链接和提醒时间。
- 按天重复提醒，支持设置重复日期。
- 支持浏览器通知和页面内提醒。
- 可标记今日已打卡或跳过。
- 支持导入、导出提醒数据。

## 项目结构

```text
activity-checkin-reminder/
├── manifest.json      # 扩展清单
├── background.js      # 后台提醒、通知和数据处理
├── content.js         # 页面内提醒脚本
├── popup.html         # 弹窗页面结构
├── popup.css          # 弹窗样式
├── popup.js           # 弹窗交互逻辑
└── icons/             # 扩展图标资源
```

## 安装使用

1. 打开 Chrome 或 Edge 的扩展管理页面。
2. 开启“开发者模式”。
3. 点击“加载已解压的扩展程序”。
4. 选择本项目目录。
5. 在需要打卡的活动页面点击扩展图标，添加提醒。

## 开发说明

本项目当前没有构建流程，修改源码后在扩展管理页面点击“重新加载”即可生效。

常用文件：

- `manifest.json`：声明权限、后台脚本、弹窗入口和内容脚本。
- `background.js`：负责提醒调度、通知、存储和消息处理。
- `popup.*`：负责扩展弹窗页面展示与交互。
- `content.js`：负责在网页内显示提醒。

## 发布版本

可在 GitHub Releases 页面下载打包后的源码压缩包。下载 ZIP 后解压，并在浏览器扩展管理页面选择解压后的目录加载即可。

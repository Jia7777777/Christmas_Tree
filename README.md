# Noël · 星光圣诞树

一棵可以用手势控制的冰蓝色粒子圣诞树。螺旋光带和淡紫色心形树顶取自[参考视频](./tree.mp4)的造型，张开手掌时，同一组粒子会展开成一颗带光环的星球。

## 本地运行

本地运行需要 Node.js。字体、音乐和手势识别模型已随项目提供，可离线使用。

**Windows** 用户可以双击 [启动圣诞树.cmd](./启动圣诞树.cmd)，脚本会启动本地服务并打开浏览器。

也可以在项目根目录运行：

```sh
node noel/serve.mjs
```

打开终端显示的地址，默认为 <http://127.0.0.1:4173>。体验结束后，在终端按 `Ctrl+C` 停止服务。

## 部署到 GitHub Pages

GitHub Actions 会把 `noel/dist` 发布到 GitHub Pages。网站文件已齐备，部署无需安装依赖或运行构建。

1. 在 GitHub 新建一个空仓库。GitHub Free 可用公开仓库部署。
2. 在本项目根目录运行以下命令，将 `YOUR-USERNAME` 和 `YOUR-REPO` 换成你的 GitHub 用户名和仓库名。

   ```sh
   git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO.git
   git push -u origin main
   ```

3. 在 GitHub 仓库打开 **Settings → Pages**，将 **Build and deployment → Source** 设为 **GitHub Actions**。
4. 打开 **Actions → Deploy to GitHub Pages**。如果页面还没有成功的部署，点 **Run workflow**，选择 `main` 并运行。完成后可以在 **Settings → Pages** 打开站点，地址通常为 `https://YOUR-USERNAME.github.io/YOUR-REPO/`。

以后推送到 `main` 会自动更新网站。体验手势时，请使用 HTTPS 地址并允许浏览器访问摄像头。

## 使用设置

点击页面左下角的「设置」打开弹窗。场景、手势和音乐的更改会立即生效。点右上角的关闭按钮、点弹窗外的背景或按 `Esc` 都可以返回场景。

### 手势与场景

在「场景切换」中选择「圣诞树」或「星球」即可手动切换。想用手势时，打开「手势控制」并允许浏览器使用摄像头。右上角显示绿点「手已入镜」时，可以直接握拳或张掌。显示琥珀色点「未检测到手」时，将一只手完整放入镜头。

| 操作 | 效果 |
| --- | --- |
| 握拳 | 粒子聚成圣诞树 |
| 张开手掌 | 粒子展开成带光环的星球 |
| 水平拖动场景 | 旋转当前造型 |

手势模型在浏览器的后台线程中运行。检测到手时最多每秒处理 30 帧，每次只取最新画面。清晰的手势可在一帧内触发切换，模糊的手势会再确认一帧。粒子变形约需 0.22 秒。切到其他标签页会暂停识别，切回来会自动恢复。

关闭设置弹窗后仍可用手势切换。在设置中关掉「手势控制」会释放摄像头并结束识别线程。若浏览器未弹出授权提示，请确认页面是通过上面的本地服务或 HTTPS 打开的，并检查浏览器为该站点设置的摄像头权限。

### 背景音乐

在设置的「背景音乐」中，点击曲目右侧的播放键即可收听内置的「冬夜八音盒」，再点一次即可暂停。也可以点击「选择本地音乐」，选取本机的 MP3、WAV 或其他浏览器支持的音频。所选曲目在本机循环播放，关闭弹窗后仍会继续。点击「恢复内置音乐」或刷新页面即可换回默认曲目。

要为项目更换默认曲目，可替换 [music-box.wav](./noel/dist/music-box.wav)，并在 [index.html](./noel/dist/index.html) 的 `#track-name` 中更新歌名。如果使用其他文件名，同时修改 `#audio` 的 `src`。

## 实现位置

- [scene.js](./noel/dist/scene.js) 生成树形、星球和粒子过渡动画。
- [gesture-worker.js](./noel/dist/gesture-worker.js) 加载本地手势模型并识别摄像头帧。
- [app.js](./noel/dist/app.js) 调度摄像头取帧、确认手势切换，并控制音乐播放。
- [style.css](./noel/dist/style.css) 定义页面样式和移动端布局。

# 江城搭子竖屏演示视频

## 交付

目录：`output/playwright/documentary/`（完整本机路径 `D:/CodexProjects/jiangcheng-dazi/output/playwright/documentary/`）。

- `江城搭子-竖屏纪录片演示.mp4`：9:16，1080×1920，25fps，H.264/AAC，约87秒。
- `视频封面.png`、`江城搭子-中文字幕.srt`、`江城搭子-纪录片旁白.mp3`：封面、独立字幕、独立人声。
- `旁白文稿.txt`、`timeline.json`：旁白文本与分镜时间。
- `成片抽帧总览.jpg`、`验收结果.json`：视觉检查和媒体信息。

视频、中间录屏、音频和抽帧保存在 D 盘，沿用 `output/` 的 Git 忽略规则。

本机预览：运行 `node scripts/video/preview.mjs` 后访问 `http://127.0.0.1:4390/`，点击播放并开启声音；页面提供下载按钮。预览服务支持按字节范围读取，拖动播放无需先下载整个文件。

## 内容与声音

实际操作顺序：首页 → 武汉城市主题 → 两天、带爸妈、少走路 → 补充住江汉路 → 生成行程 → 只将第二天下午改为室内 → 撤销并下载 → 学习者社区参访清单 → SPU、大赛与资料出处 → 回到首页。

每段使用真实浏览器操作。将390×600的实际手机页面放入同源iframe，由浏览器缩放2.4倍后，以936×1440录制，再放入1080×1920画框。这样让文字按录屏尺寸栅格化，避免高设备像素比录制出现灰色留边。字幕位于画面下方，不覆盖输入和行程。片尾明确标注当前为资料交互原型、在线模型尚未接入。

旁白：Edge TTS中文男声 `zh-CN-YunyangNeural`，语速-8%，音高-4Hz；合成人声已在片内注明。

配乐：按用户要求使用《航拍中国》原声专辑中的《Intro》，作曲王备，专辑《央视纪录片〈航拍中国〉（2017）OST》，曲目ID `457492084`。取自网易云音乐官方可播放音源，来源页面为 `https://music.163.com/song?id=457492084`，音源与元数据保留在本地输出目录。这里仅记录作品和来源，不声明音乐授权。

混音：先统一人声和音乐响度，原曲淡入淡出；有人声时自动降低音乐，最后限制峰值。独立旁白文件不含背景音乐。

## 再次制作

在项目根目录运行，先保持 `npm start` 提供本机4317端口服务：

```powershell
python -X utf8 scripts/video/vertical_demo.py prepare
python -X utf8 scripts/video/vertical_demo.py rehearse
python -X utf8 scripts/video/vertical_demo.py capture
python -X utf8 scripts/video/vertical_demo.py render
python -X utf8 scripts/video/vertical_demo.py verify
```

运行环境：Node与已安装的playwright-cli；D盘Python及edge-tts、Pillow；`D:/CodexTools/video-python`中的imageio-ffmpeg。脚本中的ffprobe路径来自本机已有Remotion依赖。`prepare`需要联网生成旁白；`render`要求原曲已放入输出目录，不会静默换成其他音乐。

录制和彩排分别使用独立的`vertical-film`与`vertical-rehearsal`会话；仅清理这些会话的演示状态，不清除用户已有浏览器会话。

## 成片验收

实际成片86.621秒，1080×1920，25fps，H.264/AAC，10,923,006字节；完整视频解码通过。检查全部9段抽帧，页面按录制尺寸铺满内框，灰色空白问题已修正。浏览器在3、20、40、58、75、84秒均可定位播放；媒体请求支持206分段响应。音频平均电平-20.2dB、峰值-0.6dB，未发生峰值削波。页面与交互验证结果沿用本次录制彩排和项目原有检查。

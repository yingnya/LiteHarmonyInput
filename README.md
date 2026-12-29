# 轻鸿蒙输入法 · LiteHarmonyInput

面向 HarmonyOS Lite Wearable（轻量级智能穿戴，API 6）的离线九键输入框架，包含适配 HUAWEI WATCH GT 3 的 JS FA 演示「量子输入法」和独立的输入引擎。可在接入框架的应用内输入拼音、数字、英文字母和符号。LiteHarmonyInput 是本项目的自选名称。平台称谓参见[华为穿戴设备应用开发概览](https://developer.huawei.com/consumer/cn/multidevice/wearables/)。

默认收录 **6,510 个不同汉字、407 个音节、50 个词组**。覆盖《通用规范汉字表》一、二级全部 6,500 字，另保留旧版收录的 10 个表外字。无需联网、外置字体、存储权限或第三方运行库。

## 在线演示

**[在浏览器打开量子输入法](https://yingnya.github.io/LiteHarmonyInput/)** · [下载发布版](https://github.com/yingnya/LiteHarmonyInput/releases/latest)

演示直接复用手表端键盘逻辑和布局。打开后可点九键试打，或按电脑数字键、退格键和左右方向键。可切换 416 和 466 像素圆屏预览。离线时下载发行页的 `LiteHarmonyInput-demo.html`，或者在工程根目录运行 `python3 tools/preview.py preview.html`。

手表界面使用 HML、CSS 和原生动态文字，沿用 GT 3 旧版固件的默认字号。浏览器与手表的实际字形和触控表现可能有差异。

点表盘左上方的「切换」，直接选择 **中文拼音、数字、英文或符号**。点「返回」保持当前模式。选另一种模式会清掉尚未上屏的拼音或字母组，已输入的正文保留。中文有同码候选时，用「换拼」切换读音。

| 想输入 | 操作 |
| --- | --- |
| 你好 | 中文模式按 64426，点「你好」或「首选」 |
| 中国 | 中文模式按 94664486，点「中国」 |
| 米 | 中文模式按 64，点「换拼」从 ni 切到 mi，再点「米」 |
| 女、绿 | 分别按 68、58，必要时切到 nv、lv。ü 用 v |
| 不在词库里的组合 | 切到首音节选字，剩余数字继续参与匹配 |
| 0–9 | 点「切换」后选「数字」，再点对应数字 |
| 英文字母 | 点 2–9 展开一组字母，然后逐个选取。点「Aa」切大写，点「ABC」切小写，无需匹配英文单词 |
| 标点与特殊符号 | 符号模式直接点九宫格，左右箭头换页。中文空闲时也可从候选栏快速选标点 |
| 空格 | 中文空闲时以及英文、符号模式可点下方「空格」 |

中文每个拼音字母按一次，忽略声调。退格先删拼音编码或清掉尚未选择的英文字母组，再删正文。输入过程中最多保留 20 位拼音编码，演示正文上限为 128 个 UTF-16 码元。点「完成」查看全文，也可右滑清除待选、查看全文或返回。结果页可继续编辑或退出。演示不持久化输入。

## 嵌入已有应用

将 [common/t9](entry/src/main/js/default/common/t9) 整个目录复制到宿主的 `entry/src/main/js/default/common/` 下，保留 NOTICE.txt。引擎不依赖应用生命周期。每个编辑框各建一个会话，避免把候选状态共享给其他输入框。

```js
import T9 from '../../common/t9/T9.js';

var editor = T9.create('', 128);
editor.press('6');
var state = editor.press('4');   // state.spelling 为 ni
state = editor.press(0);         // 选第一个候选，state.text 为“你”
```

`editor.state()` 读取当前状态。每次 `press` 返回新的显示状态。字符串键和数字索引含义不同。

| 参数 | 作用 |
| --- | --- |
| `'mode'` | 循环切换模式 |
| `'pinyin'`、`'numeric'`、`'english'`、`'symbol'` | 直接切换到指定模式。中文待选编码需先选字或取消 |
| `'2'` 至 `'9'` | 按模式追加拼音码、输入数字、展开英文字母或插入符号 |
| `'1'` | 中文清码或进入数字模式。数字模式输入 1，英文切换大小写，符号模式选第一个符号 |
| `'0'` | 按模式选中文首项、输入数字 0 或输入空格 |
| 数字 `0` 至 `3` | 直接选择当前页对应候选，从零计数。符号模式可用数字索引 `0` 至 `8` |
| `'prevGroup'`、`'nextGroup'` | 中文模式切换拼音或词组 |
| `'prev'`、`'next'` | 循环切换汉字、标点或符号页 |
| `'back'`、`'cancel'` | 退格或取消待选 |

`text` 是已提交正文，`code` 是待选拼音编码或字母键，`mode` 和 `uppercase` 描述输入模式及英文大小写。`numeric` 也可用于判定数字模式。`consumed` 是中文选择后将消耗的位数，`spelling`、`phrase`、`candidates` 提供候选信息。`group/groups`、`page/pages` 提供从零开始的索引和总数。`message` 提示长度限制或待选内容。

要复用整页，复制 [pages/index](entry/src/main/js/default/pages/index)，按宿主路由注册，并将 `onSubmit(value)` 改为把 value 传回业务页。把 `swipe` 和 `leave` 中的独立应用退出逻辑改为宿主的返回逻辑。有多个编辑框的页面可只用上述引擎，将显示状态绑定到自己的 HML。静态导入可能使不同页面各打包一份字库，建议多个业务页共用一个键盘页。

## 项目结构

| 路径 | 用途 |
| --- | --- |
| `entry/src/main/js/default/common/t9/` | 独立 T9 引擎、生成的字库和第三方声明 |
| `entry/src/main/js/default/pages/index/` | 量子输入法手表演示 |
| `data/` | 拼音原始分组、常用字和短语 |
| `tools/` | 离线字库生成器、浏览器演示生成器 |
| `tests/` | 字词覆盖、布局及 Lite 快照测试 |

## 构建和验证

演示包名 `com.quantstrato.t9`，版本 0.3.1。使用旧版 HarmonyOS JS SDK 2.2.0.3、Gradle 7.3、JDK 17、Node 14 和华为插件 3.1.2.0。打开本目录，在本机配置 SDK 路径。可直接编译已生成的默认字库。发布页提供手表演示工程源码及独立 HTML 预览。GT 3 真机安装需要另行构建并签名，详见下方步骤。

```sh
gradle clean :entry:assembleDebug --no-daemon
```

请检查 `assets/js/default/app.bc` 和 `pages/index/index.bc` 均非空。脚本打包成功后仍可能发生快照转换失败。沿用旧版 SDK 的签包流程，先签内层 BIN，再封装并签外层 HAP。调试 Profile 需登记目标手表，通过华为手机上的运动健康和应用调测助手安装签名后的 HAP。参见[华为轻量级智能穿戴调试指南](https://developer.huawei.com/consumer/cn/doc/lite-wearable-guides/lite-wearable-bpta-guide/)。实际签名包大小与真机兼容性待测，详见[测试报告](TEST-REPORT.md)。

## 修改字库

使用 Python 3.9+ 标准库和带完整 ICU 的 Node 14+。以下命令从项目根目录运行。

```sh
python3 tools/generate.py
python3 tools/generate.py --check
node tests/run.cjs
python3 tests/layout.py
python3 tools/preview.py preview.html
```

默认取 `phrases.txt` 的前三行，共 50 个高频词组。内存经过验证的宿主可运行 `python3 tools/generate.py --expanded` 和 `node tests/run.cjs --expanded`，启用全部 270 组。桌面 48 KiB JerryScript 基线的完整交互测试在 270 组配置下耗尽堆内存。去掉参数重新生成即可恢复默认配置。

- `data/base.txt` 按 GB 2312 一、二级 6,763 个汉字的首读音分组，仅用于电脑端构建。可下载 [pinyin.txt v0.15.0](https://raw.githubusercontent.com/mozillazg/pinyin-data/v0.15.0/pinyin.txt)，运行 `python3 tools/generate.py --source pinyin.txt --check` 校验原文件、基础表及生成物。
- `data/standard.txt` 按原序收录《通用规范汉字表》0001–6500 号。
- `data/standard-readings.txt` 补充其中 190 个 GB 2312 未收汉字的读音。
- `data/common.txt` 保留旧版补充字，确保更新后原有单字仍可选。
- `data/priority.txt` 一行一个音节及其优先候选，行顺序决定同码音节的先后。多音字可出现在多行。手工补充的口语读法包括“嗯”的 en。
- `data/phrases.txt` 用空格分隔词组，每个词 2–5 字。多音词用 `重庆/chong.qing` 这样指定音节。脚本检查每个字是否有对应读音。
- 运行时二分定位前两位数字对应的块，只截取命中行。单数字音节归入 00 块。按整码、未完成音节补全和较短的可消费前缀取候选。保留手工置顶字，其他字按码点排序并以差值存储，翻页时只解码可见候选。整个索引随键盘页静态打包，不会在启动时创建数千个单字对象。

## 数据与许可

项目代码按 [MIT 许可证](LICENSE) 发布。拼音读音取自 mozillazg 的 pinyin-data v0.15.0，保留上游 MIT 许可和署名。生成器对读音做了去调、筛选、补充和排序，署名也包含在字库资源与浏览器演示中。[拼音数据来源](https://github.com/mozillazg/pinyin-data/tree/v0.15.0) · [第三方许可](licenses/pinyin-data.txt)

常用字覆盖以《通用规范汉字表》一、二级为准。项目另整理了部分多音字和词组。欢迎通过 Issues 报告读音、候选顺序或设备兼容问题，附上设备型号、输入数字和预期候选。[字表来源](https://zh.wikisource.org/zh-hans/通用规范汉字表)

# 迹线 RIDELINE

把一年的骑行记录叠在一张地图上。拖入带 GPS 的 FIT 文件或 ZIP，按骑行时间计算均速，查看途经的城市和国家，导出封面、竖屏短片和骑行明细。

**[在线使用 RIDELINE](https://ux-zuoyin.github.io/rideline/)** · [下载最新版本](https://github.com/ux-zuoyin/rideline/releases/latest) · [本地开发](#本地开发) · [数据与隐私](#数据与隐私)

| 想做什么 | 选择哪个文件 | 使用方法 |
| --- | --- | --- |
| 在电脑上直接使用 | `RIDELINE-v1.0.0.html` | 下载后用浏览器打开，建议使用支持 WebCodecs 的 Chrome 或 Edge |
| 部署到静态网站 | `RIDELINE-v1.0.0-web.zip` | 解压后把包含 `index.html` 的全部文件放在同一目录，使用 HTTPS 访问 |
| 修改应用 | 源码 ZIP 或 Git 仓库 | 按下方步骤安装依赖、测试并构建 |

FIT 在浏览器内处理。默认开启在线底图，地图服务会收到所选区域的图块请求。需要断网使用时，可在「地图样式」关闭在线底图。内置底图覆盖沪苏和莱茵河上游示例区域。

<p align="center">
  <img src="docs/preview.png" width="390" alt="由 130 条欧洲模拟骑行生成的 3 比 4 海报，展示五国、27 座城市及骑行统计">
</p>

## 本地开发

使用 Node.js 20 或更新版本和 npm。下面的本地预览命令还需要 Python 3。

```sh
git clone https://github.com/ux-zuoyin/rideline.git
cd rideline
npm ci
npm test
npm run build
npm start
```

打开 [本地预览](http://127.0.0.1:8000/)。静态站点的全部文件都在 `dist/` 中。运行 `npm run offline` 可重新构建并在项目根目录生成自带字体、音乐、示例和区域底图的 `RIDELINE.html`。

- `src/fit.mjs` 解析 FIT 和 ZIP，计算骑行时间。
- `src/regions.mjs`、`src/world.mjs` 和 `src/film-plan.mjs` 负责地名识别与分组。
- `src/carto.js` 和 `src/coverage.mjs` 负责加载底图和检查地图覆盖范围。
- `src/film-draw.js`、`src/film-encode.js` 负责视频画面和编码。
- `src/yangtze.bin` 和 `src/rhine.bin` 包含区域底图。构建时会复制到 `dist/`。

`npm test` 覆盖 FIT 校验、移动时间、ZIP 限制、千条骑行分组、跨国识别、封面与镜头底图完整性和加载失败重试。可用 `node src/test.mjs /path/to/rides.zip` 额外检查本机归档。建议把个人文件放在仓库外。

## GitHub Pages 部署

[在线版](https://ux-zuoyin.github.io/rideline/) 从 `gh-pages` 分支根目录发布。`main` 分支保存源码。更新线上版本时，先在 `main` 运行 `npm ci`、`npm test` 和 `npm run build`，再将 `dist/` 的构建产物同步到 `gh-pages` 根目录，保留 `.nojekyll`。推送 `gh-pages` 后，GitHub Pages 会发布新版本。

## 切换示例
默认显示 130 条欧洲模拟骑行，按本地地理数据估算涉及 5 个国家、27 座城市。点击概览中的「欧洲五国 · 示例」切换到8 条沪苏示例。导入自己的 FIT 文件时，示例会自动退出。轨迹、时间、爬升和速度仅供演示，不能作为实际运动记录或导航依据。

骑行列表可以筛选全部、同城、跨城或跨国，也可用筛选按钮查找城市和国家。筛选同步影响地图、分析、CSV、海报和成片。分析页可展开「途经国家与城市」查看清单。

## 封面导出
支持 3:4、9:16、1:1。预览和下载共用一张宽 2160 像素的画布。页面按整张封面的范围检查底图，包括标题和数据下方。五国与沪苏示例的完整区域已内置。超出内置底图时按封面范围请求在线数据，缺块会重试，必要时整幅切换到另一层完整底图。仍不完整时会提示重试，下载按钮保持禁用。切换比例或显示数据会重新计算地图范围。

## 成片预览和下载
点击地图底部的「预览成片」，或在「导出地图」中点「预览并导出视频」，浏览器在本机生成一份 9:16、12 秒的 MP4。播放和下载共用同一文件。关闭预览后，在选中记录与样式未改变时可以继续使用缓存。切换选中记录会清除缓存。片头由近景拉至全图，中段最多六组，片尾列出识别到的城市、里程、骑行时间和均速。点击章节可跳转，播放器可控制声音与进度。

视频使用 WebCodecs 和 H.264 编码，优先 1080 × 1920、60 帧，必要时降至 30 帧或 720 × 1280。若浏览器不支持请更换支持 H.264 编码的浏览器。生成时建议将页面保持在前台。音频使用内置的 12 秒竞速配乐。若浏览器限制自动播放，点击播放或取消静音即可。导出地图中的 PNG 封面设置只影响静态图。

## 城市与片区
在「数据分析」查看各组骑行次数、里程、骑行时间和均速。骑行明细、导出的 CSV 与成片共用分组规则，按当前选中的记录重新归组。单独定位一条路线时，成片仅包含该次骑行。

- 浏览器对 GPS 轨迹按等距离采样，估算所经城市和主要区县。优先判断跨国，其余骑行再判断跨城或同城。跨国记录按经过的国家组合分组，往返同组。只选跨城时，如果可用段数充足，分别为各国的跨城骑行分配章节。每次骑行只计一次，短暂越界可能忽略。
- 同城超过 40 次骑行，且存在多个有足够记录的区县时，按主要片区拆分。较少骑行的区县并入附近片区，单一片区不强行分段。
- 在 12 秒成片中最多安排 6 组。涉及多个国家且城市过多时，优先按国家汇总当地骑行。单一国家的城市过多时优先保留常骑城市，其他城市优先就近并入同省的组。没有匹配到行政区时使用附近地名或按位置归组。
- 地名和分组均为估计，尤其是行政边缘、GPS 中断及数据未覆盖的地区。区县数据在浏览器本地处理，仅用于归组，不用于展示行政边界。数据来源为 [DataV.GeoAtlas](https://datav.aliyun.com/portal/school/atlas/area_selector)，经由 [china-geojson-offline](https://github.com/xiedajian/china-geojson-offline) 简化处理。

## 数据与隐私
FIT 和 ZIP 在页面内存中处理，刷新或关闭后不保留。支持单个或多个 FIT 文件和内含 FIT 的 ZIP。每批输入上限 256 MB，每个 ZIP 限 2,000 条 FIT，解压后 FIT 合计不超过 256 MB。仅绘制包含有效 GPS 坐标的骑行活动。均速使用总里程除以总移动时间。优先读取 FIT 中的 total_moving_time，缺失时按 GPS 估算，无法估算时取 total_timer_time。分析页列出每条记录的时间依据。地名为附近地名推测，日期以设备时区显示。

默认自动联网加载 OpenFreeMap。可从「地图样式」切换在线底图，浏览器会记住开关设置。断网时仍可使用内置沪苏和莱茵河上游区域底图。联网模式会向图块服务器请求当前区域的图块，FIT 原始文件和轨迹点不会发送到服务器。分享导出的图片和 CSV 前请检查是否包含个人信息。

## 地图来源
地理数据 © OpenStreetMap contributors，遵循 ODbL，详见 https://www.openstreetmap.org/copyright 。内置的 yangtze.bin 和 rhine.bin 为按公开区域提取的地图数据，以 gzip 压缩 JSON 存储，包含 OpenFreeMap 的 OpenMapTiles 地图几何和地名，保留 ODbL。地图与字体等第三方许可见 dist/NOTICE.txt。

境外归组使用 [Natural Earth](https://www.naturalearthdata.com/) 的 Admin 0 Countries 和 Populated Places（1:10m，公共领域），并补充示例区域地名。国家和地区通过简化边界估算。城市按同一国家和地区内的附近城市估算，并非全球市界判定。地名稀少的地区可能只识别到国家或地区，短暂越界或 GPS 漂移可能影响归组。模拟路线及底图含 © OpenStreetMap contributors 数据，依照 [ODbL](https://www.openstreetmap.org/copyright) 许可使用。

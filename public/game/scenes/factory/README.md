# 工厂地图贴图交付与替换规格

所有部件均支持独立贴图替换。将导出的素材放入本目录（`public/game/scenes/factory/`），并在 `src/game/factory-art.ts` 的 `FACTORY_ART` 中将对应槽位设为 `"/game/scenes/factory/文件名.png"` 即可生效。

未配置或未加载成功的槽位会自动回退到内置的伪 3D 预渲染程序材质，不会出现空白。所有贴图仅替换视觉表现，不影响物理碰撞、按钮判定或鼓点节奏。

## 推荐视觉风格

- 真实预渲染 3D / 塞班拼贴荒诞质感：强单点透视、景深虚化、厚重金属倒角、做旧划痕、油渍与真实接触投影（Contact Shadow）。
- 统一单点透视消失点：以 390 × 844 画面为参考，消失点位于画面中轴 `(195, 360)` 附近。

## 贴图槽位清单（4× 高清参考尺寸）

| 槽位 (`FACTORY_ART`) | 文件名 | 建议尺寸 | 透明通道 | 说明 |
| --- | --- | --- | --- | --- |
| `wall` | `wall.png` | 1560 × 2584 | 不透明 | 厂房背景墙与顶棚纵深（不含传送带、液压机、发射器、球、按钮） |
| `floor` | `floor.png` | 1560 × 794 | 不透明 | 前景工业混凝土地面（顶边对应地面线 `floorY`） |
| `conveyor` | `conveyor.png` | 1560 × 320 | 透明 PNG | 左右传送带机架、滚轮与支撑腿 |
| `conveyorBelt` | `conveyor-belt.png` | 512 × 96 | 透明 PNG | 可横向无缝平铺的橡胶履带纹理，随鼓点跳动滚动 |
| `anvil` | `anvil.png` | 460 × 520 | 透明 PNG | 中央液压机铁砧底座与承重台 |
| `pressShaft` | `press-shaft.png` | 220 × 1200 | 透明 PNG | 液压机垂直活塞柱（从顶棚垂下，随压头升降拉伸） |
| `pressHead` | `press-head.png` | 460 × 260 | 透明 PNG | 液压机重型压头 |
| `launcherLeft` | `launcher-left.png` | 380 × 320 | 透明 PNG | 左上角喷火装填/发射器炮筒（朝向右下） |
| `launcherRight` | `launcher-right.png` | 380 × 320 | 透明 PNG | 右上角喷火发射器（留空时自动水平镜像复用左侧贴图） |
| `mechRed` | `mech-red.png` | 256 × 256 | 透明 PNG | 红色机械篮球（正圆居中，程序负责旋转与压扁变形） |
| `mechYellow` | `mech-yellow.png` | 256 × 256 | 透明 PNG | 黄色机械篮球 |
| `mechBlue` | `mech-blue.png` | 256 × 256 | 透明 PNG | 蓝色机械篮球（分裂两瓣时程序自动复用缩放） |
| `mine` | `mine.png` | 192 × 192 | 透明 PNG | 红色机械球投放的悬浮地雷 |
| `buttonPanel` | `button-panel.png` | 1160 × 280 | 透明 PNG | 地面三键黄黑工业底座 |
| `buttonRed` | `button-red.png` | 320 × 200 | 透明 PNG | 红色立体按键（按下时程序自动下移并压暗高光） |
| `buttonYellow` | `button-yellow.png` | 320 × 200 | 透明 PNG | 黄色立体按键 |
| `buttonBlue` | `button-blue.png` | 320 × 200 | 透明 PNG | 蓝色立体按键 |

## 图层顺序（从后向前）

1. 远景厂房背景墙 (`wall`) + 景深蒸汽雾效
2. 前景混凝土地面 (`floor`) + 接触阴影
3. 左右喷火发射器 (`launcherLeft` / `launcherRight`) + 动态火焰喷射
4. 3D 传送带 (`conveyor` + `conveyorBelt`) 与中央铁砧 (`anvil`)
5. 流水线/压碎中的机械篮球 (`mech*`)
6. 液压机顶杆与压头 (`pressShaft` + `pressHead`)
7. 游戏倒计时条、篮筐与玩家篮球
8. 场上活跃/昏厥的机械篮球、悬浮地雷 (`mine`)、红色激光与金属火花
9. 前景地面三键控制台 (`buttonPanel` + `buttonRed/Yellow/Blue`) + 复古景深暗角

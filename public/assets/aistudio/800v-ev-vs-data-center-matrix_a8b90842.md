# EV 800V 充電 vs AI Data Center 800VDC｜一頁中英矩陣

**EV 800 V Charging vs AI Data Center 800 VDC — One-Page Bilingual Matrix**

800V 專案 800V Project｜查核日期 Checked: 2026-12-16

> **結論：同電壓等級、不同系統本質** — DC 800V 受控配電母線（distribution bus）vs EV 800V 隨 SOC 變動的儲能＋驅動母線（battery/propulsion bus）；元件共用、整機少互換，橋樑為充電樁功率模組 ↔ Power Shelf。
>
> **Bottom line: same voltage class, different system nature.** Regulated distribution bus vs SOC-swinging battery/propulsion bus. Components converge; finished modules rarely interchange.

**標示圖例 Legend：** 公開規格/資料 Public specs/data [S1–S4]｜工程判斷/參考 Engineering judgement / reference｜待確認・不可承諾 To confirm — do not promise

## 1｜異同矩陣 Similarities & differences

**相同點 Shared：** 升壓降流、降 I²R 與銅用量；1,200V SiC 主流；絕緣／爬電／局部放電／DC 電弧課題相同；走向液冷；OCP 明言 ±400V 借 EV 供應鏈 [S3]。

*Lower current, I²R and copper; 1,200 V SiC mainstream; same insulation/creepage/partial-discharge/DC-arc issues; liquid cooling; OCP leverages the EV supply chain.*

| 面向 Dimension | AI Data Center 800VDC | EV 800V 充電／平台 Charging / platform |
|---|---|---|
| 電壓定義 Voltage | 受控母線：NVIDIA 0–800V 兩線 [S1]；OCP ±400V 差動 800V、±0.5% [S2] — *Regulated bus: NVIDIA 0–800 V two-wire; OCP ±400 V = 800 V diff., ±0.5%* | 「800V 等級」非定值，隨 SOC 約 600–920V（依車型，參考） — *800 V class, not fixed: ~600–920 V swinging with SOC, by model* |
| 功率與時間 Power & time | 單櫃 600kW–1MW+、24/7 連續；2027 Kyber 起 1MW 級 [S1][S2] — *600 kW–1 MW+ per rack, 24/7; 1 MW-class from 2027 Kyber* | 快充峰值 ~350kW 十餘分鐘（10–80% 約 18 分 [S4]）；OBC 11–22kW — *~350 kW peak for minutes (10–80% ≈18 min); OBC 11–22 kW* |
| 能量流向 Energy flow | 單向為主：電網→整流／SST→800V→機櫃 DC/DC→GPU — *Mostly one-way: grid → rectifier/SST → 800 V → rack DC/DC → GPU* | 雙向：充電／驅動／回生／V2L·V2G；快充樁直供電池 — *Bidirectional: charge/drive/regen/V2L·V2G; charger feeds pack* |
| 轉換鏈 Conversion | MVAC→SST／整流→800V→12V 或 48–54V→~1V VRM — *MVAC → SST/rectifier → 800 V → 12 V or 48–54 V → ~1 V VRM* | 樁 AC→DC→電池→逆變器→馬達；另 800→12V、OBC AC→800V — *Charger AC→DC → pack → inverter → motor; +800→12 V, OBC* |
| 儲能角色 Storage | BBU／電容櫃：秒級 hold-up、瞬態削峰（175–180% TDP [S2]） — *BBU/caps: seconds of hold-up, transient shaving (175–180% TDP)* | 主電池約 70–110kWh（參考）為能量核心，BMS 主導 — *~70–110 kWh pack is the energy core; BMS-led* |
| 接地／隔離 Grounding | 中點接地（高阻／直接）＋PE，綁建築接地 [S2] — *Midpoint ground (HRG/solid) + PE, tied to building earth* | 高壓浮接車身；IMD 絕緣監測＋HVIL 互鎖 — *HV floating vs body; IMD insulation monitoring + HVIL* |
| 環境／認證 Env. & cert. | 溫控機房、熱插拔、N+N 冗餘；OCP／NEC／UL — *Conditioned hall, hot-swap, N+N; OCP/NEC/UL regime* | 振動／碰撞、−40°C、IP67；AEC-Q100、ISO 26262／6469、IEC 61851、CCS·GB/T·NACS — *Vibration/crash, −40 °C, IP67; AEC-Q100, ISO 26262/6469, IEC 61851* |

## 2｜共用零組件與模組 Shared components & modules

*工程判斷 Engineering judgement*

### 高度共用 Highly shared（平台可轉移，料號通常不同）

| 類別 Category | 共用項目 Shared items |
|---|---|
| 功率級 Power stage | 1,200V SiC MOSFET／Diode、隔離 Gate Driver、DC-link 薄膜電容、高壓 MLCC、Y 電容 |
| 磁性 Magnetics | PFC 電感、LLC 平面變壓器、EMI 共模扼流圈、電流互感器（工藝共用） |
| 保護配電 Protection / distribution | 熔絲、接觸器／固態斷路器、預充、Busbar、連接器、感測、絕緣監測、放電迴路 |
| 熱／控制 Cooling & control | 液冷冷板、TIM、DSP／MCU、隔離通訊 |

*Power stage, magnetics, protection/distribution, cooling & control platforms transfer; part numbers usually differ.*

### 模組橋樑 Module bridge

**EV 充電樁功率模組**（30–60kW，PFC＋LLC 並聯）↔ **Power Shelf**（PSU 25–30kW [S2]、熱插拔並聯）；拓撲／磁性／SiC／液冷同源，差在認證／冗餘／維護。

*Charger module (~30–60 kW) ↔ power shelf (~25–30 kW PSU). Same DNA; cert./service differ.*

### 不共用 Not shared

- GPU 多相 VRM 電感 ≠ 牽引馬達／三相逆變器
- 電池芯／BMS ≠ BBU
- 充電槍座＋ISO 15118 ≠ 機櫃盲插連接器

*GPU VRM ≠ traction inverter; cells/BMS ≠ BBU; inlet + ISO 15118 ≠ blind-mate connectors.*

## 3｜對 Arlitech  Implications for Arlitech

### 切入點：磁性與保護 Magnetics & protection

不在整機：共模扼流圈、PFC 電感、LLC 平面變壓器、電流感測磁件，同一平台賣兩個市場。

*Not finished systems: chokes, PFC inductors, LLC planar transformers, sensing magnetics — one platform, two markets.*

### ±400V 對供應鏈更友善 Supply-chain friendly

耐壓只需 400V 等級＋差動 800V，可借 EV 400V 成熟料件 [S3]；0–800V 需全元件 800V 耐壓、重認證成本高。

*±400 V leverages mature EV 400 V-class parts; 0–800 V forces full 800 V ratings, costly requalification.*



---

## 來源 Sources

查核 Checked: 2026-12-16

- **[S1]** NVIDIA Developer Blog, “NVIDIA 800 VDC Architecture…” — https://developer.nvidia.com/blog/nvidia-800-v-hvdc-architecture-will-power-the-next-Generation-of-ai-factories
- **[S2]** OCP, *Mt. Diablo Disaggregated Power Rack Specification* v1.0.0 — https://www.opencompute.org/wp-content/uploads/2026/10/OCP-Specification-Mt.-Diablo-Disaggregated-Power-Rack-Specification-v1.0.0.pdf
- **[S3]** OCP, “Realizing the Open Data Center Ecosystem Vision” — https://www.opencompute.org/news/realizing-the-open-data-center-ecosystem-vision/
- **[S4]** Hyundai E-GMP 800V／350kW 公開資料 — https://www.hyundai.news/eu/articles/press-releases/how-hyundais-e-mp-reinvents-ev-customers-journeys.html

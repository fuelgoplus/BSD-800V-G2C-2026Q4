/* ===== 800V HVDC Bilingual Switcher (Traditional Chinese default / English) ===== */
(function(){
  'use strict';

  const CJK_RE = /[\u4e00-\u9fff\u3400-\u4dbf]/;
  const SKIP_TAGS = new Set(['SCRIPT','STYLE','NOSCRIPT','TEXTAREA','CODE','PRE']);

  const origText = new WeakMap();
  const origAttrs = new WeakMap();
  const origHtmlMap = new Map();

  let currentLang = 'zh';
  let isApplying = false;
  let curStationIdx = 0;
  let curVladIdx = 5;
  let observer = null;

  const TITLE_ZH = document.title;
  const TITLE_EN = '800V HVDC Complete Guide · Grid-to-GPU Supply Chain';

  /* ===== 1. Hand-crafted English data for interactive widgets ===== */
  const PLAB_EN = [
    {
      k: '1 | Grid Entry: 13.8–34.5kV AC',
      w: 'Data centers draw medium-voltage AC from the utility grid. The true bottleneck is <b>Time-to-Power</b>: 300MW+ campuses face 3–7 year grid interconnection queues, and large power transformers have 24–48 month lead times.',
      c: '800V does not directly alter this layer, but it propels <b>on-site power</b> into the mainstream: fuel cells bypass the grid and can deliver power within 90 days.',
      tw: ['Fortune Electric 1519 (Transformers)','CHEM 1513 (GIS Switchgear)','Kaori 8996 (Fuel Cell Heat Exchangers)','AcBel 6282 (Fuel Cell Power)'],
      intl: ['Eaton (Power Equipment)','GE Vernova (Gas Turbines)','Bloom Energy (Fuel Cells)']
    },
    {
      k: '2 | Transformers: MV Step-Down to 480V Class',
      w: 'Electromagnetic transformers step medium voltage down to 480V three-phase AC, feeding UPS and switchgear.',
      c: '800V rolls out in 4 phases (see Station 3 table): conventional transformers remain essential through Phases 1–3 (2026–2029) and are only replaced by SSTs in Phase 4 (2029+). With a ~30% global transformer deficit, lead time equals pricing power.',
      tw: ['Fortune Electric 1519 (Large Transformers)','Shihlin Electric 1503 (Transformers / Switchgear)','Allis Electric 1514 (Transformers / Switchgear)','CHEM 1513 (GIS)'],
      intl: ['Eaton','Siemens Energy','Hitachi Energy (Transformers & Switchgear)']
    },
    {
      k: '3 | Rectifier / SST: AC to 800V DC',
      w: 'Phase 1 uses MW-class rectifiers (AC→DC) to convert 480V AC to 800V DC. The endgame is the <b>Solid-State Transformer (SST)</b>, taking 13.8–35kV MV directly to 800V DC—replacing LV transformers and UPS, while AC switchgear gives way to DC busways.',
      c: 'A brand-new product category. SST cuts footprint by 63% with 97.5–98.5% efficiency, but had zero UL data-center certifications before May 2026 and NEC 2029 only begins partial coverage—first deployments in 2028, broader adoption after 2029.',
      tw: ['Delta Electronics 2308 (SST sampled to top-4 CSPs)'],
      intl: ['Eaton','DG Matrix','Amperesand','Heron Power (SST)','Vertiv','Schneider','ABB (Rectifiers / Distribution)']
    },
    {
      k: '4 | DC Busway: Delivering 800V to Every Row',
      w: '800V DC travels along overhead liquid-cooled busways / copper busbars to each server row.',
      c: 'DC lacks a zero-crossing point, so arcs do not self-extinguish and mechanical breakers react too slowly. Microsecond-class SSCBs, e-Fuses, HV fuses, and magnetic-blowout contactors form a brand-new market; busbars above 4,000A require liquid cooling.',
      tw: ['BizLink 3665 (Busway / Power Whip)','Song Chuan 7788 (DC Contactors)','Eris Tech 3675 (TVS Protection Diodes)'],
      intl: ['ABB','Eaton (Solid-State Breakers)','Littelfuse (Fuses)','Amphenol (Connectors)']
    },
    {
      k: '5 | Power Sidecar: Power Shelf + BBU + Supercap',
      w: 'Power moves out of the GPU rack into a standalone 660kW Power Sidecar (6×110kW shelves) paired with 16kW BBU modules and supercapacitor shelves, serving 1–4 compute racks.',
      c: 'Per-rack power value jumps from $36K to $400K; BBUs shift from optional to mandatory (>85% penetration by 2027); supercapacitors absorb 300–500kW millisecond-scale GPU load spikes.',
      tw: ['Delta Electronics 2308 (Power Rack / PSU)','Lite-On 2301 (Power Rack / PSU)','AcBel 6282 (Power Rack / PSU)','Simplo 3211 (BBU)','AES-KY 6781 (BBU)','STL Tech 4931 (BBU)','Goldstone 8042 (Capacitors)'],
      intl: ['Vertiv','Flex','Schneider (Power Rack Systems)']
    },
    {
      k: '6 | 800V → 50V: Rack-Entry Step-Down',
      w: '800V entering the GPU rack first steps down to 50V via an 800V-to-50V DC/DC Power Shelf, preserving the existing 54V IBC/VRM board ecosystem—the transitional Vera Rubin architecture.',
      c: 'Kyber pushes 800V straight onto compute trays with one 64:1 LLC converter per GPU (800V directly to 12V): IBC value per rack climbs from $2,200 to >$30,000 (BNP).',
      tw: ['Delta Electronics 2308 (800V→50V Power Shelf)','Lite-On 2301 (Power Shelf)'],
      intl: ['Flex','Vertiv','Megmeet (Power Shelf)','Infineon','TI','onsemi','STMicro (Power Semis)','Navitas (GaN)']
    },
    {
      k: '7 | On-Board Power: IBC → VRM → Inductors',
      w: '50V/12V steps down through IBCs and multi-phase VRMs to the ~0.8V, multi-thousand-amp rail required by GPUs.',
      c: 'DrMOS count rises from 20 to 50 per GPU (ROHM); TLVR / coupled inductor ASPs increase +50–200%. Core DrMOS remains dominated by US/European IDMs.',
      tw: ['Shinyu 7912 (Inductors)','Cyntec (Inductors)','Panjit 2481 (MOSFETs)','APEC 8261 (MOSFETs)','Silergy 6415 (Power ICs)'],
      intl: ['Infineon','MPS','TI (DrMOS / PMIC)','Vicor','EPC (On-Board Power)']
    },
    {
      k: '8 | GPU, Rack Integration & Testing: End of the Line',
      w: 'ODMs integrate power racks, GPU racks, and liquid cooling into turnkey systems and run full burn-in tests before shipment. End-to-end efficiency has two baselines: SemiAnalysis (54V 82% → 800V 86.5% → SST 87.4%) vs. CTBC (87.6% → 92%+). Do not mix methodologies.',
      c: 'NVIDIA claims up to 5% energy savings and 45% copper reduction; +1% efficiency at a 1GW campus saves ~$13M/yr. Rubin Ultra reaches 4–5kW per GPU and Feynman exceeds 5kW—power density keeps climbing.',
      tw: ['Hon Hai 2317 (Rack Integration)','Quanta 2382 (Rack Integration)','Wiwynn 6669 (Rack Integration)','Chroma 2360 (Power Testing)','TSMC 2330 (Foundry)','ASE 3711 (Packaging)'],
      intl: ['NVIDIA (GPU)','Celestica (Rack Integration)']
    }
  ];

  const VLAD_EN = [
    '<b>H100 Rack (~40kW)</b>: Power consists of just a handful of PSUs at $2,000–$4,000 per rack. 54V is more than enough.',
    '<b>GB200 NVL72 (120–132kW)</b>: Power Shelf + BBU become standard; 36–48 × 5.5kW PSUs put rack PSU content at $29K–$40K (Cathay: $36K/rack). Delta holds 55–65% PSU share.',
    '<b>GB300 (140–180kW)</b>: PSUs upgrade to 8/8.5kW across four 33kW shelves; some deployments adopt Power Racks; BBU reaches $15K–$16K per rack.',
    '<b>Vera Rubin NVL72 (200–220kW)</b>: Three 110kW Power Shelves (18.3kW PSUs); still predominantly 54V, with ±400V / 800V as an option (initial HV penetration 20–25%). MS estimates $76K vs. Bernstein $150K; power rises from 1.0% to 1.6% of rack BOM.',
    '<b>Vera Rubin CPX (380kW, 2027)</b>: Under Cathay’s methodology, the first "Standalone Power Rack + 400VAC/800VDC" generation at $398,160/rack—a 5x jump in power value.',
    '<b>Rubin Ultra / Kyber (600kW–1MW)</b>: 800V Power Rack exceeds $400K (Fubon), $580K–$680K (Hua Nan), or $644K (Yuanta, Lite-On lens); Bernstein blended rack power content reaches $242K in 2028E (+186%). BBU $33K, IBC $2.2K → >$30K, VRM $6K → >$40K per rack (BNP).'
  ];

  const VLAD_LABS_EN = ['$2–4K', '$36K', '$58–69K', '$76–150K', '$398K', '$400–640K'];

  /* ===== 2. Exact Selector-Based Fluent HTML Overrides (Hero, Backbone, Key Sections) ===== */
  const EXACT_BLOCKS = [
    ['header.mast .row .no', 'BSD Research Note · 2026Q4'],
    ['header.mast h1', '<span class="lt">800V HVDC</span> Complete Guide<br>Follow the Power:<br>8 Stations from Grid to GPU &amp; Taiwan Supply Chain'],
    ['header.mast .standfirst', 'As AI racks surge from 120kW toward 1MW, data-center power architecture is being rebuilt from scratch. An end-to-end technical &amp; supply-chain guide from utility grid to silicon.'],
    ['header.mast .byline', '<span><b>Note</b>&nbsp;&nbsp;Technical &amp; supply-chain research note — not investment advice</span>'],
    ['#plab .lab-h b', '<img src="/assets/aistudio/Arlitech_460x98_Transparent_33c14dfc.png" alt="Arlitech" class="plab-title-logo">Follow the Power: 8 Stations from Grid to GPU'],
    ['#plab .lab-sub', 'Click "Next →" or tap any station on the diagram. Red pulses trace live current flow; each station shows what the layer does, who builds it, and what 800V changes.'],
    ['#amp .lede', 'Raising voltage is never the goal in itself—<b>cutting current is</b>. Every engineering choice in 800V architecture follows from that single equation.'],
    ['#amp .ampbox:nth-of-type(1) p', 'To transmit the same <b>100kW</b>: 54V requires roughly <b>1,852 amps</b>, while 800V needs just <b>125 amps</b> (assuming the same conductor and resistance). The next section, <a href="#why">"Why 800V"</a>, scales this up to a 600kW rack (11,111A → 750A). Amperage dictates how thick busbars must be, how expensive connectors become, and how large fuses must be—the exact origin of "Current ÷15 · Heat Loss ÷219".'],
    ['#amp .ampbox:nth-of-type(2) p', '<b>Single-GPU current draw has already surpassed 1,000 amps</b>, pushing legacy PCBs and ABF substrates toward physical limits. The new bottleneck is <b>power distribution and circuit protection</b>, not raw conversion efficiency—which is why protection at <a href="#L4">Station 4</a> is going fully solid-state.'],
    ['#amp .ampbox:nth-of-type(3) p', '<b>On Sep 9, 2026, Infineon and SolarEdge expanded their partnership to co-develop solid-state circuit breakers (SSCBs) for 800V DC data centers.</b> Across the entire "800V drives semiconductors" thesis, the most concrete commercial milestone so far is happening in protection—not conversion.'],
    ['#amp .ampbox:nth-of-type(4) p', 'Murata is embedding capacitors inside substrates (<b>iPaS</b>) so power enters <b>vertically from beneath the silicon</b>, targeting 2027 mass production. <b>Vertical power delivery (shorter path) and higher voltage (lower current) are parallel tracks</b>, not either-or—another path along <a href="#L7">Station 7</a>’s horizontal-to-vertical shift.'],
    ['#why .why', '<span class="big">As GPU racks climb from GB200’s 120kW toward Kyber’s 1MW, keeping voltage flat makes current explode until "busbars are thicker than a person and power shelves swallow the entire rack." Multiply voltage by 15x, and current drops 15x while copper heat loss plunges 219x.</span>Power P = Voltage V × Current I. For the same 600kW rack, <b>54V requires 11,111A whereas 800V needs just 750A</b>; conductor I²R loss scales with current squared, so ~14.8x lower current cuts heat loss by ~219x.<br>Per NVIDIA: for the same wire gauge, 800V DC transmits <b>+157% more power</b> than 415V AC, saves <b>45% copper</b>, and lifts end-to-end efficiency by up to <b>+5 percentage points</b>. Staying at 54V on a 1MW rack would eat <b>64U just for power shelves</b>—more than an entire rack.'],
    ['#vlab .lab-h b', 'Interactive Simulator: What Happens as Rack Voltage Rises?'],
    ['#vlab .lab-sub', 'Pick a rack power tier (GB200 → Kyber) and drag the voltage slider. Busbar thickness, current, and line loss recalculate live—explaining why NVIDIA is jumping from 54V to 800V.'],
    ['#why .figleg', 'Legend (hover terms for definitions): UPS = Uninterruptible Power Supply (double-converts AC→DC→AC); PDU = Power Distribution Unit; IBC/VRM = two-stage on-board step-down; 64:1 LLC = single-stage 800V-to-12V converter; Sidecar = standalone power rack; BBU = rack-level Battery Backup Unit.'],
    ['#why > p.lede:nth-of-type(1)', 'Think of data-center power as one kilowatt-hour’s journey from the grid to the GPU. It hits three checkpoints: <b>Gate 1 at the campus edge (getting grid power), Gate 2 in the power room (AC-to-DC &amp; UPS), and Gate 3 inside the rack (delivering current to every GPU)</b>. 800V mainly transforms Gates 2 and 3, while Gate 1 remains the longest real-world wait.'],
    ['#why .grid .card:nth-of-type(1) p', 'AI campuses above 300MW wait <b>3–7 years</b> for grid interconnection; large transformers and switchgear carry <b>24–48 month</b> lead times (60+ months for custom units). The US data-center backlog sits at 307GW—15 years of buildout at 2025’s pace.'],
    ['#why .grid .card:nth-of-type(1) .kd', 'Solutions: <b>On-site power</b> (fuel cells online in 90 days vs. 2–5 yrs for the grid; Oracle × Bloom up to 2.8GW), microgrids, BESS. <b>Taiwan:</b> Fortune Electric 1519, CHEM 1513, Kaori 8996, AcBel 6282, Anbao 7792'],
    ['#why .grid .card:nth-of-type(2) p', 'Legacy chain: MV → transformer → 480V AC → UPS → PDU → in-rack PSU rectification—<b>losing 1–3% at every hop</b>. 800V centralizes rectification in Gray Space, replaces UPS with rack-level BBUs, and culminates in SSTs converting MV directly into 800V DC.'],
    ['#why .grid .card:nth-of-type(2) .kd', 'Value shift: Centralized UPS (~$1.2M/MW) exits while <b>Power Sidecars enter (~$500K/MW, ~10x legacy AC gear)</b>; 2030 SST TAM estimated at $13B–$32B depending on scope. <b>Taiwan:</b> Delta Electronics 2308 (SST sampled to top-4 CSPs)'],
    ['#why .grid .card:nth-of-type(3) p', 'Inside the rack, 800V steps down to 50V/12V before on-board VRMs deliver ~0.8V at <b>thousands of amps</b> to each GPU. Rubin Ultra routes 800V onto compute trays with one 64:1 LLC (800V→12V) per GPU: <b>+1% efficiency, −26% board area</b>.'],
    ['#why .grid .card:nth-of-type(3) .kd', 'DrMOS rises from 20 to <b>50 per GPU</b> (ROHM); per-rack Power IC content jumps from $15K to <b>$115K</b> (onsemi). <b>US/EU IDMs dominate core DrMOS &amp; SiC</b>; Taiwan plays in inductors, LV/MV MOSFETs, capacitors, and connectors.'],
    ['#why > p.lede:nth-of-type(2)', 'Safety codes are the least-discussed constraint. <b>US electrical codes have not yet codified 800V DC, so operators will not deploy it at scale—that is the true hard gate on timing.</b> Details: IEEE 1584 excludes DC arc flash, NFPA 70E lacks 600–1,000VDC PPE tables, and UL 857 14th Ed. (2025) only just lifted busway limits from 600V to 1,000VDC.'],
    ['#L1 .lbox.what', '<i>What This Layer Does</i>Data centers first pull medium-voltage AC (13.8–34.5kV) from the utility grid; without power at the fence, extra GPUs sit idle. The real bottleneck here is <b>Time-to-Power</b>: how long it takes from application to energization.'],
    ['#L1 .lbox.change', '<i>What 800V Changes</i>800V does not directly redesign utility substations, but it elevates <b>on-site generation</b> into the mainstream: <b>SOFC fuel cells</b> burn natural gas to output native DC power in as little as 90 days—even feeding 800V buses directly, upgrading fuel cells from "Bridge Power" to "Primary Power".'],
    ['#L2 .lbox.what', '<i>What This Layer Does</i>Electromagnetic transformers step medium-voltage AC down to <b>480V three-phase AC</b>, feeding UPS systems and switchgear panels. This is heavy-electrical territory (Fortune Electric, CHEM, Shihlin Electric), built on proven hardware.'],
    ['#L2 .lbox.change', '<i>What 800V Changes</i>NVIDIA &amp; SemiAnalysis split 800V migration into <b>four phases</b> (see Station 3 table): conventional transformers remain essential across Phases 1–3 (2026–2029) and only begin giving way to <b>Solid-State Transformers (SSTs)</b> in Phase 4 (2029+). Today’s pricing power comes from 2.5-year lead times and a ~30% global supply deficit.'],
    ['#L3 .lbox.what', '<i>What This Layer Does</i>AC must be converted into 800V DC before moving downstream—the job of <b>rectifiers</b>. Phases 1–3 use MW-class rectifiers (480V/415V AC → 800V DC). The endgame is the <b>SST</b>, converting 13.8–35kV MV directly to 800V DC and collapsing LV transformers, rectifiers, and UPS into one unit while DC busways replace AC switchgear.'],
    ['#L3 .lbox.change', '<i>What 800V Changes</i><b>A brand-new product category for Taiwan suppliers.</b> Upside: eliminates UPS double-conversion losses (2–5% per stage). Hurdle: 3–6MW SSTs must run 24/7 at &gt;99% efficiency—no one has achieved this at scale yet; zero data-center SSTs held UL certification before May 2026, and NEC 2029 only begins partial coverage (full maturity likely 2032–2035).'],
    ['#L3 .phz .lede', 'Whenever stations reference "Phase 1" or "Phase 4," they refer to this roadmap. Key takeaway: <b>conventional transformers stay through Phases 1–3 and only yield to SSTs in Phase 4</b>; in Phase 3, Power Sidecars shrink from "rectifier + battery" into "battery-only racks."'],
    ['#L4 .lbox.what', '<i>What This Layer Does</i>800V DC runs along overhead <b>Busways</b> (or liquid-cooled copper busbars) to every server row, then drops via <b>Power Whips</b> or DC cross cables into Power Racks and GPU racks.'],
    ['#L4 .lbox.change', '<i>What 800V Changes</i>AC crosses zero volts 100–120 times per second, allowing arcs to self-extinguish. DC has no zero-crossing—once an arc strikes, it keeps burning and mechanical breakers react too slowly. Microsecond-class <b>SSCBs</b>, e-Fuses, HV fuses, and magnetic-blowout contactors become brand-new markets; busbars above 4,000A require liquid cooling. Note: Phase 1 (2026) still uses AC Power Whips + DC cross cables; true 800V busways ramp at the Row Power Center stage (earliest 3Q27 per NVIDIA whitepaper).'],
    ['#L5 .lbox.what', '<i>What This Layer Does</i>In the 800V era, power moves out of the IT rack into a standalone 660kW <b>Power Rack (Sidecar)</b>: six 110kW Power Shelves (six 18.3kW PSUs each) plus <b>BBU</b> battery shelves and supercapacitor modules feeding 1–4 adjacent compute racks.'],
    ['#L5 .lbox.change', '<i>What 800V Changes</i>Centralized UPS disappears → BBUs attach directly to the 800V bus, flipping from optional to <b>mandatory</b>; supercapacitors absorb millisecond GPU spikes; individual PSUs scale from 5.5kW to 25kW, lifting snap-in capacitors from 5 to 20–25 per unit. Most sell-side analysts view full-rack systems as margin-dilutive vs. components (Delta cites ~35% as reasonable), whereas Yuanta (9/30) estimates up to 50% GM—both views coexist.'],
    ['#L6 .lbox.what', '<i>What This Layer Does</i>After entering the GPU rack, 800V first steps down via an 800V→50V <b>DC-DC</b> Power Shelf so existing 54V board-level IBC/VRM designs remain reusable—the Vera Rubin transition. In Kyber racks, 800V reaches the compute tray directly with one 64:1 LLC converter per GPU (800V ÷ 64 ≈ 12V in a single stage).'],
    ['#L6 .lbox.change', '<i>What 800V Changes</i>Power semiconductors split by voltage tier: <b>Si</b> owns the sub-12V final stage; <b>GaN</b> owns the 48–650V middle tier and sees the fastest Sidecar volume lift; <b>SiC</b> owns 800V+ and SSTs, ramping sharply once SSTs scale (2029+). US/EU IDMs dominate HV SiC and DrMOS, while Taiwan leads in LV/MV MOSFETs, diodes, and peripherals.'],
    ['#L7 .lbox.what', '<i>What This Layer Does</i>50V/12V steps down via <b>IBCs</b> (Intermediate Bus Converters) and multi-phase <b>VRMs</b> into ~0.8V at thousands of amps for the GPU. Vera Rubin surrounds two GPUs with 150+ PMICs in horizontal power delivery; the next generation shifts to Vertical Power Delivery (<b>VPD</b>), placing power stages directly beneath the GPU package.'],
    ['#L7 .lbox.change', '<i>What 800V Changes</i>The battleground is power density: <b>DrMOS</b> count rises from 20 to 50 per GPU; TLVR / coupled inductor ASPs jump +50–200%. VPD rolls out first on AWS Trainium3 and AMD MI450, then NVIDIA Rubin Ultra (JPM 9/30), forced vertically as HBM4 fills the package perimeter. Taiwan’s edge lies in inductors, LV/MV MOSFETs, and PMICs.'],
    ['#L8 .lbox.what', '<i>What This Layer Does</i><b>ODM</b> integrators (Hon Hai, Quanta, Wistron, Wiwynn) assemble power racks, GPU racks, and liquid cooling into turnkey L11 systems and validate them on test benches before shipping. End-to-end efficiency has two distinct baselines: <b>SemiAnalysis</b> (54V 82% → Phase 2 86.5% → Phase 4 SST 87.4%) vs. <b>CTBC</b> (87.6% → 92%+). ⚠ Do not mix baselines.'],
    ['#L8 .lbox.change', '<i>What 800V Changes</i>Every +1% efficiency gain on a 1GW campus saves ~$13M/yr in electricity. Silicon power keeps rising: Rubin Ultra hits 4–5kW per GPU and Feynman exceeds 5kW. Test equipment scales too: where one tester handled 1–2 × 33kW shelves, 110kW/800V shelves may require dedicated testers—doubling equipment demand.'],
    ['#stocks .callout', '<span class="cl-k">Delta Electronics’ Unique Position</span><b>Delta Electronics is the only supplier listed across all NVIDIA categories—PDB, In-Row Power, CDU, DC/DC Shelf, 110kW Shelf, Liquid-Cooled Busbar, Cold Plate, and Manifold.</b> Only three Taiwan stocks appear on NVIDIA’s official 800VDC partner list: Delta, Lite-On, and BizLink (plus Richtek). Morgan Stanley’s MGX reference list adds Hon Hai, Lotes, JPC, and Longwell (reference listing ≠ confirmed design win); all other Taiwan names are second-order beneficiaries.'],
    ['#stocks .bsumempty p', 'Not a single company among the 165 falls into Verdict A. Taiwan stocks with verified 800V products, timelines, and customers (Delta, Lite-On, Simplo, Song Chuan, Holy Stone, BizLink, Aces, Kaori, Chroma) all trade near the top of their historical P/E ranges or close to broker targets; meanwhile, cheaper valuations belong to firms without meaningful 800V revenue yet (still shipping 48V/54V gear).'],
    ['#risk .lede', 'The 800V narrative sounds seamless—which makes examining every bear case and bottleneck even more essential.'],
    ['#risk .grid .card:nth-of-type(1) p', 'NEC 2029 only begins covering 800VDC (full maturity likely 2032–2035); IEEE 1584 omits DC arc flash; NFPA 70E lacks 600–1,000VDC PPE ratings; zero data-center SSTs held UL certification prior to May 2026.'],
    ['#risk .grid .card:nth-of-type(1) .kd', 'DC has no zero-crossing so arcs never self-extinguish—a single serious 800V arc-flash incident could push industry timelines back another cycle.'],
    ['#risk .grid .card:nth-of-type(2) p', '800VDC/±400VDC Power Racks contribute <1% of Delta’s 2026 revenue; NVIDIA 2H26 800V rack shipments are projected at <500 units. Delta trades at 60x TTM P/E (90th percentile over 5 years, ~30x 2027E)—leaving asymmetric downside if timelines slip or CSP CapEx cools.'],
    ['#risk .grid .card:nth-of-type(2) .kd', 'Goldman Sachs’s June NT$4,500 target (cut to NT$4,120 in late July, still highest of 16 brokers) assumed mass Kyber ramp in 1H27 and 45.1% GM—whereas management itself calls 35% reasonable.'],
    ['#risk .grid .card:nth-of-type(3) p', 'Early 800V Power Racks are offered only as an "option" for Vera Rubin buyers. Optional attach rates are unpredictable and easily deferred; NVIDIA itself frames 800V as a coexisting option, not a forced replacement.'],
    ['#risk .grid .card:nth-of-type(3) .kd', 'NVIDIA already reversed course once (pausing board-level 800V in Apr 2026)—leaving chip and module vendors who sank NRE into board-level 800V with real write-offs.'],
    ['#risk .grid .card:nth-of-type(4) p', 'Delta must simultaneously maintain three architectures—800V HVDC, ±400V HVDC, and 50V—straining margins and capital allocation for smaller peers (AcBel, Chicony Power). Full-rack systems also carry lower margins than discrete components.'],
    ['#risk .grid .card:nth-of-type(4) .kd', 'If Morgan Stanley’s note that "+400V development has been redirected to 800V" proves true, the ±400V transition could be shorter than expected—creating risk for ±400V-focused bets too.'],
    ['#risk .grid .card:nth-of-type(5) p', 'Large power transformers take 2.5 years (4–5 years for 345–765kV); TrendForce warns infrastructure delays "may actually postpone advanced power architecture adoption." Add NERC Level-3 alerts, ERCOT NOGRR282 modeling mandates, and state-level moratorium proposals on 50MW+ data centers.'],
    ['#risk .grid .card:nth-of-type(5) .kd', 'Grid-side winners (Fortune Electric, CHEM, Eaton) and 800V winners run on two completely different clocks.'],
    ['#risk .grid .card:nth-of-type(6) p', 'NVIDIA and top-4 CSPs are pulling power-and-thermal integration in-house, while multi-sourcing weakens reference-design lock-in. Sidecar competition is fierce (Vertiv, Flex, Schneider all vie for share); Delta’s edge is time-bound, shifting post-2027 toward SST and electro-thermal integration.'],
    ['#risk .grid .card:nth-of-type(6) .kd', 'Execution risk already surfaced once: in Sep 2026, a third-party capacitor batch issue sent Delta shares down >7% in a day (Hua Nan 9/29: recalled &amp; supplier-insured; Yuanta 9/30: 1–2 month supply impact, full recovery by Nov 2026).'],
    ['#L4-prot .lede', 'In an 800V HVDC architecture, Station 4 serves as the critical bridge safely transporting high-voltage DC from the Gray-Space power room into the White-Space compute rows and Power Sidecars. Its physical work is fundamentally a dynamic control process of <b>trading higher voltage for lower current and efficiency headroom while completely rebuilding arc quenching and fault isolation</b>, carried out by <b>6 core device categories</b> handling high-current trunk delivery, microsecond fault interruption, arc-free physical isolation, and anti-shock interlocking.'],
    ['#L4-prot .l4-mech .ampbox:nth-of-type(1) .at', 'High-Voltage Current Suppression (<i>P</i> = <i>V</i> × <i>I</i> &amp; <i>P</i><sub>loss</sub> = <i>I</i>²<i>R</i>)'],
    ['#L4-prot .l4-mech .ampbox:nth-of-type(1) p', 'At 600kW–1MW per rack, legacy 54V delivery demands <b>11,111A</b>—creating prohibitive conductor heat and busbars too thick to fit inside racks. Moving Station 4 trunks to 800V DC <b>slashes current 15× to 750A</b>, cuts conductor <i>I</i>²<i>R</i> resistive heat loss by <b>219×</b>, lifts power capacity per cross-section by 150%, and saves roughly 45% in copper.'],
    ['#L4-prot .l4-mech .ampbox:nth-of-type(2) .at', 'No Zero-Crossing Arc-Quenching Challenge'],
    ['#L4-prot .l4-mech .ampbox:nth-of-type(2) p', 'AC crosses zero 100–120 times per second, allowing arcs to self-extinguish; 800V DC has <b>no natural zero-crossing</b>. During a short circuit or live-unplug arc, arc energy and sustain length grow exponentially until contacts melt. Legacy mechanical breakers reacting in tens of milliseconds burn up, requiring <b>microsecond solid-state switches and magnetic-blowout quenching</b>.'],
    ['#L4-prot .l4-mech .ampbox:nth-of-type(3) .at', 'Floating-Ground Symmetrical Defense'],
    ['#L4-prot .l4-mech .ampbox:nth-of-type(3) p', '800V systems adopt symmetrical floating-ground topologies (e.g., ±400V or isolated-from-earth). Any pole-to-ground fault requires symmetrical circuit breakers and fuses on both positive and negative poles to block bidirectional fault loops—<b>directly doubling protection component counts</b>.'],
    ['#L4-prot .l4-mech .ampbox:nth-of-type(4) .at', 'Inrush Limiting &amp; Unplug De-Energization'],
    ['#L4-prot .l4-mech .ampbox:nth-of-type(4) p', 'Power Sidecars house massive bulk capacitor banks (<b>1,200 J</b> per PSU module) and batteries. Uncharged capacitors look like a dead short at 800V plug-in, requiring <b>microsecond soft-start current limiting</b>; upon extraction, <b>active discharge and HVIL de-energization</b> prevent fatal electrical shock.'],
    ['#L4-prot .l4-devs .card:nth-of-type(1) h4', '1. Overhead Busway &amp; Liquid-Cooled Busbars'],
    ['#L4-prot .l4-devs .card:nth-of-type(1) .tagline', 'Overhead Busway &amp; Liquid-Cooled Busbars · High-Current Trunk Delivery'],
    ['#L4-prot .l4-devs .card:nth-of-type(1) p', '<b>Role:</b> Carries thousands of amps from Gray-Space rectifiers overhead along IT rows and feeds Power Sidecars via tap-off boxes.<br><b>Specs:</b> Air-cooled busbars hit thermal limits above 4,000A, driving adoption of <b>liquid-cooled busbars with integrated cooling channels and thick epoxy insulation</b> (ORv3 HPR liquid-cooled busbar rated up to 15,625A / 750kW).'],
    ['#L4-prot .l4-devs .card:nth-of-type(1) .kd', '<b>Key Vendors:</b> BizLink (acquired Interplex for liquid-cooled busbar capability), Amphenol, Molex, Vertiv (Starline).'],
    ['#L4-prot .l4-devs .card:nth-of-type(2) h4', '2. Solid-State Circuit Breakers (SSCB)'],
    ['#L4-prot .l4-devs .card:nth-of-type(2) .tagline', 'Solid-State Circuit Breakers · Microsecond Arc-Free Trip'],
    ['#L4-prot .l4-devs .card:nth-of-type(2) p', '<b>Role:</b> First active line of defense on trunks and branches; interrupts severe shorts in <b>microseconds (μs)</b>—1,000× faster than mechanical breakers—with zero arcing.<br><b>Architecture:</b> Paralleled 1,200V+ SiC MOSFETs + high-CMTI isolated gate drivers + MCU, paired with high-energy MOVs and RC snubber film capacitors absorbing bus parasitic inductive flyback (½<i>LI</i>²).'],
    ['#L4-prot .l4-devs .card:nth-of-type(2) .kd', '<b>Products &amp; Vendors:</b> ABB <i>SACE Infinitus</i> (world’s first IEC 60947-2 certified DC SSCB), Infineon + SolarEdge 800V AIDC SSCB platform.'],
    ['#L4-prot .l4-devs .card:nth-of-type(3) h4', '3. Magnetic-Blowout HVDC Contactors'],
    ['#L4-prot .l4-devs .card:nth-of-type(3) .tagline', 'Magnetic-Blowout HVDC Contactors · Arc-Free Physical Isolation'],
    ['#L4-prot .l4-devs .card:nth-of-type(3) p', '<b>Role:</b> Placed at Sidecar main inlets and BBU / supercapacitor switching nodes to guarantee <b>100% physical galvanic air-gap disconnect</b> during maintenance or fault isolation.<br><b>Architecture:</b> Permanent magnets flank the main contacts, using <b>Lorentz force</b> to stretch DC arcs into ceramic arc chutes inside a pressurized H₂/N₂ hermetic ceramic chamber with anti-weld AgSnO₂ or W-Cu contacts.'],
    ['#L4-prot .l4-devs .card:nth-of-type(3) .kd', '<b>Products &amp; Vendors:</b> Song Chuan (7788, $20–$30 ASP per unit—breakout Taiwan leader), TE Connectivity (<i>KILOVAC</i> series), ABB.'],
    ['#L4-prot .l4-devs .card:nth-of-type(4) h4', '4. HVDC High-Speed Fuses (600A–1,000A)'],
    ['#L4-prot .l4-devs .card:nth-of-type(4) .tagline', 'HVDC High-Speed Fuses · Safety-Mandated Final Physical Barrier'],
    ['#L4-prot .l4-devs .card:nth-of-type(4) p', '<b>Role:</b> Code-mandated last line of physical safety; delivers final sacrificial open-circuit isolation if an active SSCB fails shorted.<br><b>Architecture:</b> Purely passive; floating-ground 800V rules require <b>symmetrical +/- deployment (2× count)</b>. Precision notched high-purity silver-alloy elements packed in high-purity silica sand melt into glassy slag to quench high-energy arcs in milliseconds.'],
    ['#L4-prot .l4-devs .card:nth-of-type(4) .kd', '<b>Products &amp; Vendors:</b> Eaton (<i>Bussmann</i> 600A–1,000A main-bus), Littelfuse (150A–225A module-level), Mersen, Sinofuse.'],
    ['#L4-prot .l4-devs .card:nth-of-type(5) h4', '5. e-Fuse &amp; Isolated Hot-Swap Controller'],
    ['#L4-prot .l4-devs .card:nth-of-type(5) .tagline', 'e-Fuse &amp; Isolated Hot-Swap Controller · Inrush Limiting &amp; Active Discharge'],
    ['#L4-prot .l4-devs .card:nth-of-type(5) p', '<b>Role:</b> Manages inrush limiting, branch short-circuit protection, and active discharge upon unplugging across 800V Power Shelf module inlets.<br><b>Architecture:</b> Senses current via external shunt resistors to drive HV MOSFETs through controlled soft-start; upon extraction, a dedicated DISC pin drives an external resistor network to <b>discharge residual capacitor voltage within 1 second</b>.'],
    ['#L4-prot .l4-devs .card:nth-of-type(5) .kd', '<b>Products &amp; Vendors:</b> Texas Instruments TI (<i>LMI800PS</i>, 5 kVrms isolation &amp; PMBus telemetry, shrinks PDB area 60%), Prosper (7712, Hot-Swap MOS).'],
    ['#L4-prot .l4-devs .card:nth-of-type(6) h4', '6. HVIL Anti-Arcing Interconnect &amp; Power Whip'],
    ['#L4-prot .l4-devs .card:nth-of-type(6) .tagline', 'HVIL Interconnect &amp; Cables · Anti-Live-Unplug &amp; High-Current Drop'],
    ['#L4-prot .l4-devs .card:nth-of-type(6) p', '<b>Role:</b> Drops high current from overhead busways to Sidecar inlets while preventing catastrophic arc flash if a technician unplugs under load.<br><b>Architecture:</b> <b>HVIL Early-Break / Late-Make pins</b>—long power pins + short interlock signal pins open the loop first on extraction and <b>signal upstream breakers to de-energize in milliseconds</b>; Power Whips scale from 60A to 100A–140A (up to 32 per Rubin Ultra rack).'],
    ['#L4-prot .l4-devs .card:nth-of-type(6) .kd', '<b>Key Vendors:</b> BizLink (3665), TE Connectivity, Longwell (6290), Aces (3526, BLADE Type connectors).'],
    ['#L4-prot .l4-hl .ampbox:nth-of-type(1) .at', 'Active-Side Silicon Vertical Integration'],
    ['#L4-prot .l4-hl .ampbox:nth-of-type(1) ul', '<li><b>ABB and Infineon / SolarEdge</b> SSCB platforms pair Infineon CoolSiC™ power switches with TI high-speed isolated gate drivers.</li><li><b>Texas Instruments (TI)</b> integrates hot-swap, e-Fuse, 5 kVrms isolation, and active discharge into the single-chip <b>LMI800PS</b>, enabling Taiwan power-switch suppliers (such as <b>Prosper 7712</b>) to plug directly into its control architecture.</li>'],
    ['#L4-prot .l4-hl .ampbox:nth-of-type(2) .at', 'Passive-Side High-ASP Specialty Materials'],
    ['#L4-prot .l4-hl .ampbox:nth-of-type(2) ul', '<li><b>Eaton</b> leads 600A–1,000A main-bus fuses while <b>Littelfuse</b> anchors 150A–225A module-level fuses—both relying on high-purity arc-quenching silica sand and precision silver-alloy fusible elements.</li><li><b>Song Chuan (7788)</b> combines hermetic gas-filled ceramic chambers with magnetic-blowout arc quenching, lifting contactor ASP to <b>$20–$30</b> and establishing a high-barrier Taiwan moat under 800V.</li>'],
    ['#L4-prot .protbl thead', '<tr><th>#</th><th>Protection Device</th><th>Consolidated Supplier &amp; Product / Series</th><th>Active Components &amp; Suppliers</th><th>Passive Components, Materials &amp; Suppliers</th></tr>'],
    ['#L4-prot .protbl tbody', '<tr><td>1</td><td><b>Solid-State Circuit Breakers</b><br>SSCB</td><td><ul class="prot-list"><li><b>ABB — SACE Infinitus</b> (World’s first IEC 60947-2 certified 800V DC SSCB)</li><li><b>Infineon + SolarEdge — 800V AIDC SSCB Co-development Platform</b> (Data-center HVDC breaker platform)</li></ul></td><td><ul class="prot-list"><li><b>Infineon:</b> CoolSiC™ 1,200V+ SiC MOSFETs (HV main switch), EiceDRIVER™ (isolated high-speed gate driver IC)</li><li><b>Wolfspeed:</b> 1,200V+ SiC power modules</li><li><b>Texas Instruments (TI):</b> UCC217xx (high-CMTI isolated gate driver), C2000™ / MSPM0 MCU (microsecond fault detection)</li></ul></td><td><ul class="prot-list"><li><b>Littelfuse / TDK:</b> High-Energy MOVs (clamp inductive flyback energy)</li><li><b>KEMET (Yageo) / Murata:</b> High-Voltage Snubber Film / C0G MLCCs</li><li><b>Vishay / Yageo:</b> WSKP / WSL series (milliohm precision current-sense resistors)</li></ul></td></tr><tr><td>2</td><td><b>Electronic Fuses</b><br>e-Fuse</td><td><ul class="prot-list"><li><b>Texas Instruments (TI) — LMI800PS</b> (Industry’s first 800V isolated protection controller IC; 5 kVrms isolation, PMBus telemetry, &lt;1μs trip &amp; active discharge)</li><li><b>Prosper (7712) — High-Voltage Hot-Swap MOSFET Series</b> (Motherboard &amp; rack-inlet protection switches)</li><li><b>Infineon / onsemi — OptiMOS™ / e-Fuse Power Protection Solutions</b></li></ul></td><td><ul class="prot-list"><li><b>Texas Instruments (TI):</b> LMI800PS controller IC (integrated charge pump, inrush limiting, DISC active discharge pin)</li><li><b>Prosper (7712) / Infineon / onsemi:</b> High-Voltage Power MOSFETs / SiC FETs (main pass switches)</li></ul></td><td><ul class="prot-list"><li><b>Yageo / Vishay:</b> Current Sensing Shunt Resistors (current-limit threshold &amp; monitoring)</li><li><b>Murata / TDK / Yageo:</b> High-Voltage Decoupling MLCCs (noise-immune HV decoupling)</li></ul></td></tr><tr><td>3</td><td><b>HVDC High-Speed Fuses</b><span class="pnote">Pure passive barrier; symmetrical +/- deployment doubles count</span></td><td><ul class="prot-list"><li><b>Eaton — Bussmann 600A–1,000A Main-Bus Fuses</b> (800V main busbar high-speed fuses)</li><li><b>Littelfuse — 150A–225A Module-Level Fuses</b> (Power Shelf module output high-speed fuses)</li><li><b>Mersen — Protistor® 800VDC Semiconductor Fuse Links</b> (Ultra-rapid semiconductor fuses)</li><li><b>Sinofuse — 800V DC High-Speed Fuse Series</b></li></ul></td><td>(No active components — purely passive sacrificial protection element mandated as the final physical safety barrier)</td><td><ul class="prot-list"><li><b>Eaton / Littelfuse / Mersen:</b> Precision Silver/Alloy Fusible Elements</li><li><b>Arc-Quenching Silica Sand</b> (high-purity SiO₂ arc-quenching medium)</li><li><b>Steatite / Cordierite Ceramic Body</b> (high thermal-shock ceramic tube)</li><li><b>Silver-Plated Copper Blades</b> (heavy-gauge silver-plated copper terminals)</li></ul></td></tr><tr><td>4</td><td><b>Magnetic-Blowout HVDC Contactors</b></td><td><ul class="prot-list"><li><b>Song Chuan (7788) — 800V / ±400V Hermetic Gas-Filled Ceramic DC Contactor Series</b> ($20–$30 ASP, 20× legacy relays)</li><li><b>TE Connectivity — KILOVAC High-Voltage DC Contactors (EV Series)</b></li><li><b>ABB — High-Voltage DC Air/Gas Contactors</b></li></ul></td><td><ul class="prot-list"><li><b>Texas Instruments (TI) / onsemi:</b> Coil Economizer Driver ICs (high pull-in current switching to low holding current)</li><li><b>Eris Tech (3675 / Diodes):</b> Flyback Diodes / Fast TVS (coil inductive kickback protection)</li></ul></td><td><ul class="prot-list"><li><b>Song Chuan / TE Connectivity:</b> Permanent Magnets for Magnetic Blowout (Lorentz-force arc elongation), Ceramic Arc Chutes</li><li><b>Hermetic Ceramic Chamber filled with H₂/N₂</b> (pressurized hydrogen/nitrogen arc-quenching chamber)</li><li><b>AgSnO₂ / W-Cu Contacts</b> (anti-weld silver-tin-oxide / tungsten-copper main contacts)</li></ul></td></tr><tr><td>5</td><td><b>Transient Voltage Suppressors (TVS) &amp; SPD</b></td><td><ul class="prot-list"><li><b>Eris Tech (3675 / Diodes) — 8kW High-Power TVS Series</b> (800V–1,200V controlled avalanche protection diodes)</li><li><b>Littelfuse — High-Power TVS &amp; SPD Module Series (AK Series)</b></li><li><b>Eaton — Surge Protection Devices (SPD)</b></li></ul></td><td><ul class="prot-list"><li><b>Eris Tech (3675 / Diodes):</b> 800V–1,200V Avalanche Breakdown TVS Diodes (picosecond clamping)</li><li><b>Littelfuse:</b> High-Voltage Clamping Diodes</li></ul></td><td><ul class="prot-list"><li><b>Littelfuse / TDK:</b> High-Voltage GDT (Gas Discharge Tubes, shunting high-energy surge currents alongside TVS)</li><li><b>KEMET / TDK:</b> High-Voltage Snubber Film Capacitors</li></ul></td></tr><tr><td>6</td><td><b>HVIL Anti-Arcing Interconnect Devices</b></td><td><ul class="prot-list"><li><b>BizLink (3665) — HVIL Anti-Arcing Busway / Rack Connectors</b> (early-break / late-make connectors &amp; harnesses)</li><li><b>TE Connectivity — HVIL High-Voltage Interlock Connectors</b></li><li><b>Amphenol — RadSok® High-Voltage Busway Interconnects</b></li><li><b>Longwell (6290) — 100A Power Whip Cable Assemblies</b></li><li><b>Aces (3526) — BLADE Type 125A–140A Terminal Connectors</b></li></ul></td><td><ul class="prot-list"><li><b>Texas Instruments (TI) / ADI:</b> Loop-Sense Comparators &amp; Digital Isolators (millisecond de-energization signaling prior to main contact separation)</li></ul></td><td><ul class="prot-list"><li><b>BizLink / TE / Amphenol:</b> Early-Break / Late-Make Pins (mechanical short/long pin sequencing)</li><li><b>Aces (3526):</b> BLADE Type copper-alloy contact terminals</li><li><b>TDK / Tai-Tech (3357):</b> High-Current Ferrite Beads (suppressing plug/unplug transient EMI)</li></ul></td></tr>'],
    ['#L4-prot .l4-sum', '<span class="cl-k">Station 4 Summary</span>Station 4 acts as both the <b>"low-current, low-loss artery" and "safety firewall"</b> bridging Gray-Space power rooms into White-Space IT rows. Its physics suppress massive rack currents down to the 750A class at 800V to slash heat dissipation, while its hardware forms a defense-in-depth chain: <b>microsecond SSCB interruption → arc-free magnetic-blowout contactor isolation → final HV high-speed fuse barrier → HVIL early-break anti-live-unplug interlock</b>.'],
    ['#L5-deep .lede', 'Station 5 — the <b>800V Power Sidecar (Power Shelf + BBU + Supercapacitors)</b> — is the pivotal hub of <b>physical space decoupling</b> and the <b>sharpest per-rack value jump</b> in the transition from 54V/48V to 800V HVDC. Below we walk step by step from <b>physical working mechanisms → 4 core subsystems → active &amp; passive component upgrades → consolidated device/supplier/component matrix → industry value migration</b>.'],
    ['#L5-deep .l5-mech .ampbox:nth-of-type(1) .at', 'Spatial Decoupling (Separating Power from Compute Space)'],
    ['#L5-deep .l5-mech .ampbox:nth-of-type(1) p', 'At 1MW per rack, legacy 54V power shelves alone consume <b>64U of rack height</b> (exceeding standard 42U/48U frames) while pushing >10,000A through massive busbars. Station 5 physically <b>moves power out of the GPU rack</b> into a standalone <b>660kW–1MW Power Sidecar</b> feeding 1–4 adjacent compute racks, freeing IT rack space strictly for silicon.'],
    ['#L5-deep .l5-mech .ampbox:nth-of-type(2) .at', 'MW-Class High-Voltage AC/DC Rectification'],
    ['#L5-deep .l5-mech .ampbox:nth-of-type(2) p', 'Takes 480V/415V three-phase facility AC and rectifies it directly via centralized Power Shelves onto an <b>800V DC (or bipolar ±400V DC)</b> busbar. Individual PSU modules scale from legacy 3.3kW/5.5kW up to <b>18.3kW and even 25kW–30kW</b> at <b>97.5%–98.5%</b> conversion efficiency.'],
    ['#L5-deep .l5-mech .ampbox:nth-of-type(3) .at', 'Multi-Timescale Storage &amp; Transient Decoupling'],
    ['#L5-deep .l5-mech .ampbox:nth-of-type(3) p', '<b>Millisecond (1 ms transient):</b> LLM GPU workloads can spike 300kW–500kW instantaneously (extreme d<i>i</i>/d<i>t</i>); built-in <b>supercapacitors (CBU)</b> discharge within milliseconds to hold bus voltage and prevent brownouts.<br><b>Seconds-to-minutes (20 ms hold-up to backup):</b> Rack-level <b>BBU attaches directly to the 800V DC bus</b>, retiring bulky Gray-Space <b>centralized UPS</b> (eliminating 4–10% AC→DC→AC double-conversion loss) and making BBU standard equipment.'],
    ['#L5-deep .l5-mech .ampbox:nth-of-type(4) .at', 'Full Liquid Cooling for MW-Class Heat Flux'],
    ['#L5-deep .l5-mech .ampbox:nth-of-type(4) p', 'MW-class power density inside a single Sidecar pushes conventional air cooling past its thermal wall. Power Shelves, PSU modules, internal busbars, and output terminals all migrate to <b>full liquid-cooled cold plates and closed-loop circulation</b>.'],
    ['#L5-deep .l5-devs .card:nth-of-type(1) h4', '1. Centralized AC/DC Power Shelf &amp; High-Power PSUs'],
    ['#L5-deep .l5-devs .card:nth-of-type(1) .tagline', 'Power Shelf &amp; High-Power PSUs · Primary Rectification Core'],
    ['#L5-deep .l5-devs .card:nth-of-type(1) p', '<b>How It Works:</b> Typically stacks <b>six 110kW Power Shelves</b> (six 18.3kW PSU modules per shelf) to handle primary AC→800V DC rectification, N+1 parallel redundancy, and live hot-swap delivery.'],
    ['#L5-deep .l5-devs .card:nth-of-type(1) .kd', '<b>BOM Share &amp; Leaders:</b> Accounts for <b>57%</b> of an 880kW Sidecar BOM; led by Delta (2308), Lite-On (2301), Vertiv, and XPC Power.'],
    ['#L5-deep .l5-devs .card:nth-of-type(2) h4', '2. Rack-Level High-Voltage BBU Shelf'],
    ['#L5-deep .l5-devs .card:nth-of-type(2) .tagline', 'Rack BBU Shelf · Seamless Backup Replacing Gray-Space UPS'],
    ['#L5-deep .l5-devs .card:nth-of-type(2) p', '<b>How It Works:</b> High-voltage lithium battery packs wired directly onto the 800V / ±400V DC busbar to bridge grid outages seamlessly until backup generators synchronize.'],
    ['#L5-deep .l5-devs .card:nth-of-type(2) .kd', '<b>BOM Share &amp; Leaders:</b> <b>19%</b> of Sidecar BOM; Panasonic (~80% global share), Simplo (3211), AES-KY (6781), plus Delta/Lite-On integrated shelves.'],
    ['#L5-deep .l5-devs .card:nth-of-type(3) h4', '3. Capacitor Backup Shelf (CBU)'],
    ['#L5-deep .l5-devs .card:nth-of-type(3) .tagline', 'CBU / Supercapacitor Shelf · Millisecond Peak Shaving'],
    ['#L5-deep .l5-devs .card:nth-of-type(3) p', '<b>How It Works:</b> Series/parallel strings of ultra-high-power EDLC supercapacitor modules executing microsecond-to-millisecond charge/discharge cycles to flatten GPU step-load spikes.'],
    ['#L5-deep .l5-devs .card:nth-of-type(3) .kd', '<b>BOM Share &amp; Leaders:</b> <b>15%</b> of Sidecar BOM; Skeleton Technologies, DG Matrix, Delta, and Vertiv.'],
    ['#L5-deep .l5-devs .card:nth-of-type(4) h4', '4. Sidecar Internal PDU &amp; Rack Management Controller'],
    ['#L5-deep .l5-devs .card:nth-of-type(4) .tagline', 'Sidecar PDU &amp; RMC · Distribution, Protection &amp; Digital Telemetry'],
    ['#L5-deep .l5-devs .card:nth-of-type(4) p', '<b>How It Works:</b> Integrates vertical DC copper busbars, module output high-speed fuses, blind-mate hot-swap connectors, and an RMC supporting <b>PMBus / Redfish</b> telemetry for live voltage, current, and health monitoring.'],
    ['#L5-deep .l5-devs .card:nth-of-type(4) .kd', '<b>BOM Share &amp; Leaders:</b> <b>9%</b> including enclosures/harnesses; Littelfuse, Song Chuan (7788), Aces (3526), and CviLux (8103).'],
    ['#L5-deep .l5-comp .ampbox:nth-of-type(1) .at', 'Active Components — High-Voltage WBG (3rd Gen Semiconductor) &amp; Digital Control'],
    ['#L5-deep .l5-comp .ampbox:nth-of-type(1) ul', '<li><b>1,200V SiC MOSFETs:</b> Primary-side PFC switches inside 18.3kW–30kW PSUs; a single 1MW Power Rack requires roughly <b>408 1,200V SiC switches</b>, replacing legacy low-voltage Si MOSFETs.</li><li><b>Isolated High-Speed Gate Drivers:</b> High-CMTI isolated driver ICs delivering precise high-frequency switching control for SiC and HV silicon stages.</li><li><b>Digital Power DSP / Controllers:</b> TI C2000™ and Microchip dsPIC® handle interleaved multi-phase PFC, three-phase LLC resonant frequency modulation, and active current sharing.</li><li><b>BBU / CBU Bi-Directional &amp; Hot-Swap Switches:</b> Bi-directional DC-DC power switches for direct 800V bus attachment plus HV hot-swap MOSFETs at each battery drawer inlet (e.g., <b>Prosper 7712</b>).</li><li><b>High-Voltage BMS AFE ICs:</b> Precision cell-voltage and temperature monitoring providing overcharge, over-discharge, and thermal-runaway isolation (ADI, TI).</li>'],
    ['#L5-deep .l5-comp .ampbox:nth-of-type(2) .at', 'Passive Components &amp; Materials — Multiplied Content &amp; High Barriers'],
    ['#L5-deep .l5-comp .ampbox:nth-of-type(2) ul', '<li><b>Bulk Hold-Up Aluminum Electrolytic Capacitors:</b> 18kW+ PSUs need 20ms full-load hold-up (<b>1,200 J</b> per module), driving snap-in bulk capacitor count from 5 up to <b>20–25 per PSU</b> (leader: <b>Chinsan 8042</b>).</li><li><b>Class 1 (NP0/C0G) Resonant MLCCs:</b> Three-phase high-frequency LLC stages endure severe HV AC ripple with ultra-low ESR/ESL, lifting HV NP0 MLCC content by <b>3×</b> (leader: <b>Holy Stone 3026</b>).</li><li><b>Planar Magnetics &amp; PFC Chokes:</b> Ultra-thin PCB-embedded planar transformers mount directly onto cold plates while meeting 800V creepage requirements (Tai-Tech 3357, TDK).</li><li><b>EDLC Supercapacitor Cells:</b> Multi-thousand-farad ultra-low-ESR cells stacked to 800V to discharge hundreds of kW inside 1 ms.</li><li><b>Module-Level HVDC Fuses (150A–225A):</b> Placed on each PSU output, coordinating upstream with Station 4’s 600A–1,000A main-bus fuses as the mandatory physical backup (Littelfuse).</li><li><b>Blind-Mate High-Current Terminals:</b> Vertical rack busbar insertion demands <b>125A–140A</b> continuous per contact (e.g., <b>Aces 3526</b> BLADE Type rated to <b>4,200W</b> per point).</li>'],
    ['#L5-deep .l5-tbl thead', '<tr><th>#</th><th>Subsystem / Equipment</th><th>Consolidated Supplier &amp; Actual Product / Series</th><th>Active Components &amp; Key Suppliers</th><th>Passive Components, Materials &amp; Suppliers</th></tr>'],
    ['#L5-deep .l5-tbl tbody', '<tr><td>1</td><td><b>AC/DC Power Shelf &amp; PSU</b><span class="pnote">57% of 880kW Sidecar BOM (~$196K)</span></td><td><ul class="prot-list"><li><b>Delta (2308) —</b> <i>400V/800V Power Rack System, 18.3kW–30kW Liquid-Cooled PSU</i></li><li><b>Lite-On (2301) —</b> <i>660kW Full Liquid-Cooled Sidecar</i></li><li><b>Vertiv —</b> <i>PowerDirect 5000</i></li><li><b>XPC Power —</b> <i>AX8-110 800V Power Shelf</i></li><li><b>Note:</b> Delta 60–70% and Lite-On 15–20% shares are unverified estimates</li></ul></td><td><ul class="prot-list"><li><b>Infineon / Wolfspeed:</b> <i>1,200V SiC MOSFETs</i> (primary PFC; rack count unverified, original 408 pcs marked ❓)</li><li><b>TI / STMicro:</b> <i>Isolated Gate Drivers, C2000™ DSP</i></li><li><b>Microchip:</b> <i>dsPIC® Controllers</i></li></ul></td><td><ul class="prot-list"><li><b>Chinsan (8042) / Nichicon:</b> <i>Snap-In Aluminum Electrolytic Capacitors</i> (20–25/module, est.)</li><li><b>Holy Stone (3026) / Murata:</b> <i>NP0/C0G Resonant MLCCs</i> (~3× volume, est.)</li><li><b>Tai-Tech (3357) / TDK:</b> <i>PFC Inductors &amp; Planar (Matrix) Transformer Cores</i> (Tai-Tech in R&amp;D; no planar shipment evidence)</li></ul></td></tr><tr><td>2</td><td><b>Rack BBU Shelf</b><span class="pnote">19% of Sidecar BOM (~$66K)</span></td><td><ul class="prot-list"><li><b>Simplo (3211) / AES-KY (6781) —</b> <i>800V/±400V BBU Lithium Modules</i></li><li><b>Panasonic —</b> <i>BBU Cells &amp; Module Solutions</i> (original ~80% global share unsourced, marked ❓)</li><li><b>Delta / Lite-On —</b> <i>Integrated BBU Shelves</i></li></ul></td><td><ul class="prot-list"><li><b>ADI / TI:</b> <i>High-Voltage BMS AFE</i></li><li><b>Prosper (7712) / Nexperia, Infineon:</b> <i>Hot-Swap MOSFETs</i> on PSU/BBU <b>low-voltage side</b> (corrected from onsemi); BBU MOSFETs shipping, PSU targeting 1H next year</li></ul></td><td><ul class="prot-list"><li><b>Panasonic / AES-KY:</b> <i>High-Discharge-Rate Lithium Cells</i></li><li><b>Yageo / Vishay / Ralec (Kaimei):</b> <i>Current Sense (Shunt) Resistors</i></li><li><b>KEMET / TDK:</b> <i>HV Filter Electrolytic Capacitors &amp; Isolation Components</i></li></ul></td></tr><tr><td>3</td><td><b>CBU Shelf</b><span class="pnote">15% of Sidecar BOM (~$53K)</span></td><td><ul class="prot-list"><li><b>Skeleton Technologies / DG Matrix —</b> <i>800VDC Supercapacitor Shelves</i></li><li><b>Delta / Vertiv —</b> <i>Rack-Level CBU</i></li></ul></td><td><ul class="prot-list"><li><b>TI / onsemi:</b> <i>Active Balancing ICs</i></li><li><b>Infineon / Eris Tech (3675):</b> <i>Bi-Directional Switches (MOSFET) &amp; Protection Diodes</i> (Eris does not make driver ICs; MOSFET/diode/TVS only)</li></ul></td><td><ul class="prot-list"><li><b>Skeleton / Maxwell:</b> <i>EDLC Supercapacitor Cells</i> (Ultra-Low ESR)</li><li><b>Yageo:</b> <i>Balancing Resistors &amp; Surge Shunts</i></li></ul></td></tr><tr><td>4</td><td><b>Sidecar Distribution &amp; Protection</b><span class="pnote">9% of Sidecar BOM incl. harnesses</span></td><td><ul class="prot-list"><li><b>Eaton Bussmann —</b> <i>800VDC DC Fuses</i> (630–2,200A; 800V Data Center catalog)</li><li><b>Littelfuse —</b> <i>DCD 800VDC 1–630A Fuses</i> (covers 150–225A module tier); Sidecar lineup includes <i>DCNHS250</i> main &amp; <i>DCNHE20PF60</i> pre-charge contactors</li><li><b>Song Chuan (7788) —</b> <i>225A/900V Hermetic Ceramic DC Contactors</i> (small-volume shipping); unit price <b>20–30×</b> AC relays (street est., <b>not $20–$30 ASP</b>); <b>12–28 pcs/rack</b></li><li><b>Aces (3526) —</b> <i>BLADE Type 125–140A Blind-Mate Connectors</i></li><li><b>CviLux (8103) —</b> <i>PSU / BBU Fine-Pitch Board-to-Board Connectors</i></li></ul></td><td><ul class="prot-list"><li><b>TI / ADI:</b> <i>Isolated Comm Transceivers</i> (PMBus / Redfish)</li><li><b>Eris Tech (3675):</b> <i>800VDC TVS</i> (module internal &amp; control/comm circuits)</li><li><b>Littelfuse:</b> Sidecar <i>TVS &amp; MOV</i> (e.g., <i>V275LA40AP</i> for aux power input)</li></ul></td><td><ul class="prot-list"><li><b>Eaton / Littelfuse:</b> <i>Silver-Alloy Fusible Elements &amp; Silica Sand Quenching Media</i></li><li><b>Song Chuan:</b> <i>Permanent-Magnet Blowout, Ceramic Arc Chutes &amp; Hermetic Chamber</i></li><li><b>Aces / CviLux:</b> <i>High-Conductivity Copper-Alloy Terminals</i> (4,200W/point, ❓ unverified)</li></ul></td></tr>'],
    ['#L5-deep .l5-val .card:nth-of-type(1) h4', '1. 10× Per-Rack Value Jump (System-Level Pricing Power)'],
    ['#L5-deep .l5-val .card:nth-of-type(1) .tagline', 'GB200 $36K–$40K → 800V Sidecar $350K–$400K'],
    ['#L5-deep .l5-val .card:nth-of-type(1) p', 'In GB200 racks, distributed PSUs totaled roughly <b>$36K–$40K</b> per rack; standalone 800V Power Sidecars jump to <b>$350K–$400K (~10×)</b>.'],
    ['#L5-deep .l5-val .card:nth-of-type(1) .kd', '<b>Goldman Sachs 880kW Sidecar BOM ($344K total):</b> AC/DC Power Shelf <b>57% ($196K)</b>, BBU Shelf <b>19% ($66K)</b>, Supercapacitor CBU <b>15% ($53K)</b>, enclosure &amp; interconnects <b>9%</b>.'],
    ['#L5-deep .l5-val .card:nth-of-type(2) h4', '2. Legacy UPS Retires; BBU Becomes Mandatory Core'],
    ['#L5-deep .l5-val .card:nth-of-type(2) .tagline', 'Gray-Space Backup Value Migrates into White Space'],
    ['#L5-deep .l5-val .card:nth-of-type(2) p', 'Eliminating centralized Gray-Space UPS removes 4–10% AC→DC→AC conversion loss and shifts backup dollars directly into rack-side <b>800V BBU and CBU shelves</b>.'],
    ['#L5-deep .l5-val .card:nth-of-type(2) .kd', '<b>Penetration Inflection:</b> BBU transitions from optional add-on to HVDC necessity, projected to exceed <b>95% penetration</b>.'],
    ['#L5-deep .l5-val .card:nth-of-type(3) h4', '3. Taiwan System Leaders + Deep Component Leverage'],
    ['#L5-deep .l5-val .card:nth-of-type(3) .tagline', 'System Duopoly Leads; Specialty Passives &amp; Protection Multiply'],
    ['#L5-deep .l5-val .card:nth-of-type(3) p', 'Sidecar system shipments are led by <b>Delta (60–70% share)</b> and <b>Lite-On (15–20% share)</b>, pulling up Taiwan specialty passives, blind-mate connectors, and HV contactors.'],
    ['#L5-deep .l5-val .card:nth-of-type(3) .kd', '<b>Key Taiwan Component Winners:</b> <b>Chinsan (8042)</b> bulk caps 5→20–25/PSU; <b>Holy Stone (3026)</b> NP0 MLCCs 3×; <b>Aces (3526)</b> BLADE terminals across all 4 BBU leaders (Delta, Lite-On, Simplo, AES-KY); <b>Song Chuan (7788)</b> 12–36 HV contactors/rack at $20–$30 ASP.'],
    ['#L5-deep .l5-sum', '<span class="cl-k">Station 5 Summary</span>Through spatial decoupling, MW-class rectification, multi-timescale CBU/BBU storage, and full liquid cooling, Station 5 elevates server power from embedded components into a <b>$350K–$400K standalone system rack</b>. At the system tier <b>Delta and Lite-On</b> hold integration pricing power, while at the component tier <b>1,200V SiC, snap-in bulk capacitors (Chinsan), NP0 resonant MLCCs (Holy Stone), blind-mate terminals (Aces), and hermetic ceramic contactors (Song Chuan)</b> capture structural volume and ASP expansion.'],
    ['#L6-deep .lede', 'Following the engineering framework of Station 4 (DC busway &amp; protection) and Station 5 (Power Sidecar), Station 6 — <b>Rack-Entry Step-Down: DC-DC &amp; Power Semiconductors (800V → 50V / 12V)</b> — is the voltage watershed where high-voltage DC crosses from inter-rack trunks into IT compute trays, and the primary arena for the <b>SiC / GaN / Si material reshuffle and 7.6× Power IC value surge</b>.'],
    ['#L6-deep .l6-mech .ampbox:nth-of-type(1) .at', 'High Step-Down Ratio Soft-Switched LLC Resonance'],
    ['#L6-deep .l6-mech .ampbox:nth-of-type(1) p', 'While 800V slashes trunk <i>I</i>²<i>R</i> loss, GPU cores run below 1V—requiring step-down ratios up to <b>64:1 or 16:1</b> (800V to 12V/50V). Hard-switching bucks would thermally collapse at kW scale, making high-frequency soft-switched <b>LLC resonant topologies</b> (ZVS/ZCS) mandatory to sustain <b>&gt;98% efficiency</b> while shrinking magnetics.'],
    ['#L6-deep .l6-mech .ampbox:nth-of-type(2) .at', 'Transitional Phase (Vera Rubin, 2026–2027): Inlet Step-Down'],
    ['#L6-deep .l6-mech .ampbox:nth-of-type(2) p', '800V entering the IT rack first steps down via an <b>800V → 50V DC-DC Power Shelf</b> to a familiar 50V/54V intermediate bus before feeding compute trays—preserving the mature 54V motherboard IBC and VRM ecosystem to minimize adoption risk.'],
    ['#L6-deep .l6-mech .ampbox:nth-of-type(3) .at', 'Native Phase (Kyber, 2027+): Direct-to-Tray 64:1 Step-Down'],
    ['#L6-deep .l6-mech .ampbox:nth-of-type(3) p', '800V busbars run straight into the compute tray, placing a dedicated <b>64:1 LLC resonant converter</b> (800V ÷ 64 ≈ <b>12.5V</b>) beside every GPU—skipping the 50V/54V bus entirely to unlock <b>+1% system efficiency and −26% board area</b>.'],
    ['#L6-deep .l6-mech .ampbox:nth-of-type(4) .at', 'Galvanic Safety &amp; 1-Second Active Hot-Swap Discharge'],
    ['#L6-deep .l6-mech .ampbox:nth-of-type(4) p', 'Compute trays require live hot-swap serviceability: plugging into 800V causes destructive capacitor inrush while unplugging leaves lethal stored charge. Isolated hot-swap controllers (<b>&gt;5 kV<sub>rms</sub></b>) enforce millisecond soft-start and <b>mandatory active discharge within 1 second</b>.'],
    ['#L6-deep .l6-devs .card:nth-of-type(1) h4', '1. 800V → 50V DC-DC Power Shelf'],
    ['#L6-deep .l6-devs .card:nth-of-type(1) .tagline', 'Inlet Step-Down Shelf · Vera Rubin Transitional Rack Entry'],
    ['#L6-deep .l6-devs .card:nth-of-type(1) p', '<b>How It Works:</b> Mounted at the top or bottom of the compute rack, paralleled high-power DC-DC modules convert incoming 800V DC down to 50V/54V on vertical rack busbars for seamless compatibility with existing boards.'],
    ['#L6-deep .l6-devs .card:nth-of-type(1) .kd', '<b>Key Vendors:</b> Delta (2308), Lite-On (2301), Vicor (high-voltage BCM Bus Converter Modules).'],
    ['#L6-deep .l6-devs .card:nth-of-type(2) h4', '2. 64:1 LLC Resonant Converter Module'],
    ['#L6-deep .l6-devs .card:nth-of-type(2) .tagline', 'Direct-to-Tray 64:1 LLC · Kyber Ultra-High-Density Step-Down'],
    ['#L6-deep .l6-devs .card:nth-of-type(2) p', '<b>How It Works:</b> Ultra-thin modular package (~<b>8 mm</b> height) mounted directly under the GPU cold plate, pairing one converter per processor to step 800V directly to 12V at <b>&gt;2,300 W/in³</b> power density.'],
    ['#L6-deep .l6-devs .card:nth-of-type(2) .kd', '<b>Reference Designs:</b> NVIDIA Kyber 800V-to-12V LLC, Infineon matrix-transformer module, EPC + NVIDIA 8 mm GaN module, Microchip + Navitas 1MHz solution.'],
    ['#L6-deep .l6-devs .card:nth-of-type(3) h4', '3. Tray 800V PDB &amp; Hot-Swap Protection Board'],
    ['#L6-deep .l6-devs .card:nth-of-type(3) .tagline', 'Tray PDB &amp; Protection Board · Independent Tray-Level Barrier'],
    ['#L6-deep .l6-devs .card:nth-of-type(3) p', '<b>How It Works:</b> Positioned behind the compute tray’s blind-mate rail connector, integrating high-current contacts, HV e-Fuses, low-TCR shunts, and isolated controllers for independent inrush clamping, fault trip, and active discharge.'],
    ['#L6-deep .l6-devs .card:nth-of-type(3) .kd', '<b>Key Vendors:</b> TI <i>LMI800PS</i> (5 kV<sub>rms</sub> isolation + PMBus + DISC discharge), Prosper (7712), Niko-Sem (8261), Panjit (2481), Aces (3526).'],
    ['#L6-deep .l6-comp .ampbox:nth-of-type(1) .at', 'Active Components — The SiC / GaN / Si Material Reshuffle'],
    ['#L6-deep .l6-comp .ampbox:nth-of-type(1) ul', '<li><b>1,200V SiC MOSFETs:</b> Command primary-side full/half-bridge switches on the 800V DC input, withstanding bus transients with minimal conduction loss and rapid switching.</li><li><b>GaN FETs — High-Frequency LLC Protagonist:</b> Deliver zero reverse-recovery charge (<b><i>Q</i><sub>rr</sub> = 0</b>) and ultra-low parasitic capacitance across 64:1 LLC and synchronous rectification, pushing switching to <b>500 kHz–1 MHz+</b>, shrinking magnetics by <b>&gt;60%</b>, and hitting <b>2,300–2,600 W/in³</b> at <b>98.2%</b> efficiency.</li><li><b>Super-Junction Si MOSFETs:</b> Retreat to post-step-down 12V/50V intermediate distribution and auxiliary board switching.</li><li><b>Ultra-Fast Isolated Drivers &amp; Resonant Controllers:</b> MHz-capable resonant DSP/controllers paired with <b>&gt;100 kV/μs CMTI</b> isolated gate drivers maintaining strict high-to-low-voltage safety barriers.</li><li><b>Isolated Hot-Swap Controller (TI LMI800PS):</b> Combines 5 kV<sub>rms</sub> isolation and PMBus telemetry to drive external HV MOSFETs for inrush clamping and DISC active discharge.</li>'],
    ['#L6-deep .l6-comp .ampbox:nth-of-type(2) .at', 'Passive Components &amp; Materials — High-Frequency Planar Integration'],
    ['#L6-deep .l6-comp .ampbox:nth-of-type(2) ul', '<li><b>Planar / Matrix Transformers:</b> Replace wire-wound magnetics (crippled by skin effect and leakage inductance at MHz speeds) with PCB-embedded flat copper windings and low-loss ferrite cores only millimeters thick for direct cold-plate cooling (Tai-Tech 3357, TDK).</li><li><b>Class 1 (C0G/NP0) Resonant Capacitors (<i>C</i><sub>r</sub>):</b> Core LLC resonant tank components enduring 800V stress and MHz AC ripple—requiring zero-piezo, ultra-low ESR/ESL NP0 MLCCs or specialty film caps (Holy Stone 3026, Murata).</li><li><b>Secondary-Side Ultra-Low ESR Filter Arrays:</b> Output currents of hundreds to thousands of amps at 12V/50V demand dense banks of high-temp solid conductive polymer capacitors and MLCCs to suppress high-frequency ripple (Yageo 2327, KEMET).</li><li><b>Low-TCR Milliohm Current Shunts:</b> Precision alloy shunts sampling both HV input micro-currents and high-current outputs for accurate phase compensation and over-current protection (Vishay, Yageo).</li>'],
    ['#L6-deep .l6-tbl thead', '<tr><th>#</th><th>Equipment / Module</th><th>Consolidated Supplier &amp; Actual Product / Series</th><th>Active Components &amp; Key Suppliers</th><th>Passive Components, Materials &amp; Suppliers</th></tr>'],
    ['#L6-deep .l6-tbl tbody', '<tr><td>1</td><td><b>64:1 LLC Direct DC-DC Converter</b><span class="pnote">Kyber Native · 800V → 12V (8 mm ultra-thin)</span></td><td><ul class="prot-list"><li><b>NVIDIA —</b> <i>Kyber 800V-to-12V LLC Converter</i></li><li><b>Infineon —</b> <i>800V-to-12V Matrix-Transformer DC-DC Module</i></li><li><b>EPC + NVIDIA —</b> <i>800V-to-12.5V GaN Ultra-thin Module</i> (8 mm profile)</li><li><b>Microchip + Navitas —</b> <i>1MHz 800V-to-6V Direct Converter</i></li></ul></td><td><ul class="prot-list"><li><b>Infineon:</b> <i>CoolGaN™</i> switches, <i>CoolSiC™ 1,200V MOSFETs</i></li><li><b>Navitas:</b> <i>GaNFast™</i> power ICs</li><li><b>EPC:</b> <i>EPC GaN FETs</i> (primary &amp; secondary sync rect.)</li><li><b>Microchip / TI:</b> High-frequency digital power DSP controllers &amp; isolated gate drivers</li></ul></td><td><ul class="prot-list"><li><b>Tai-Tech (3357) / TDK:</b> High-frequency planar transformers &amp; low-loss ferrite cores</li><li><b>Holy Stone (3026) / Murata:</b> Class 1 (NP0/C0G) HV resonant MLCCs</li><li><b>Yageo (2327) / KEMET:</b> Secondary ultra-low ESR polymer &amp; MLCC filter arrays</li></ul></td></tr><tr><td>2</td><td><b>800V → 50V DC-DC Power Shelf</b><span class="pnote">Vera Rubin Transition · Preserves 54V Board Ecosystem</span></td><td><ul class="prot-list"><li><b>Delta (2308) —</b> <i>800V-to-50V / ±400V HVDC Power Shelf System</i></li><li><b>Lite-On (2301) —</b> <i>Vera Rubin Inlet DC Step-Down Modules</i></li><li><b>Vicor —</b> <i>High-Voltage BCM (Bus Converter Module) Series</i></li></ul></td><td><ul class="prot-list"><li><b>Infineon / onsemi:</b> 1,200V SiC switch modules &amp; mid-voltage GaN FETs</li><li><b>VIS (5347):</b> 8-inch GaN-on-Si foundry wafers</li><li><b>Richtek (MediaTek):</b> Digital power control ICs on NVIDIA’s official silicon list</li></ul></td><td><ul class="prot-list"><li><b>Chinsan (8042):</b> Input HV smoothing electrolytic capacitors</li><li><b>Cyntec (Delta Group):</b> High-power intermediate shielded inductors</li><li><b>Vishay / Yageo:</b> High-precision alloy current shunt resistors</li></ul></td></tr><tr><td>3</td><td><b>Tray-Level 800V Protection &amp; Hot-Swap</b><span class="pnote">5 kV<sub>rms</sub> Isolation · 1s Active Discharge</span></td><td><ul class="prot-list"><li><b>Texas Instruments (TI) —</b> <i>LMI800PS Isolated Hot-Swap Protection Controller</i></li><li><b>Prosper (7712) —</b> <i>High-Voltage Hot-Swap MOSFET Series</i></li><li><b>Niko-Sem (8261) / Panjit (2481) —</b> Mid/HV protection MOSFETs</li></ul></td><td><ul class="prot-list"><li><b>TI:</b> <i>LMI800PS</i> (5 kV<sub>rms</sub> safety isolation, inrush clamping &amp; DISC active discharge)</li><li><b>Prosper (7712):</b> Tray-inlet HV Hot-Swap power MOSFETs</li><li><b>Eris Tech (3675):</b> 800V–1,200V TVS transient suppression diodes</li></ul></td><td><ul class="prot-list"><li><b>Littelfuse / Eaton:</b> Tray-level high-speed DC fuses</li><li><b>Yageo / TDK:</b> Active discharge resistor networks (safe residual energy bleed)</li><li><b>Aces (3526):</b> BLADE Type high-current tray inlet terminals</li></ul></td></tr>'],
    ['#L6-deep .l6-val .card:nth-of-type(1) h4', '1. Per-Rack Power IC Value Surges 7.6×'],
    ['#L6-deep .l6-val .card:nth-of-type(1) .tagline', '54V $15K → 800V $115K per Rack (onsemi)'],
    ['#L6-deep .l6-val .card:nth-of-type(1) p', 'Under legacy 54V power, per-rack Power IC content averaged just <b>$15K</b>; 800V step-down adds high-ASP 1,200V SiC, MHz GaN FETs, isolated drivers, and hot-swap ICs, lifting content to <b>$115K (+7.6×)</b>.'],
    ['#L6-deep .l6-val .card:nth-of-type(1) .kd', '<b>Value Inflection:</b> 64:1 LLC modules multiply IBC-tier dollar value more than 10×, making Station 6 the fastest-growing semiconductor slice in the chain.'],
    ['#L6-deep .l6-val .card:nth-of-type(2) h4', '2. Strict SiC / GaN / Si Material Ladder'],
    ['#L6-deep .l6-val .card:nth-of-type(2) .tagline', 'Clear Voltage-Tier Division Across Three Generations'],
    ['#L6-deep .l6-val .card:nth-of-type(2) p', '<b>SiC</b> captures 800V DC primary HV switching; <b>GaN</b> leads 64:1 LLC and 800V→12V/50V high-frequency conversion (exceeding <b>2,300 W/in³</b>); <b>Si</b> retreats to sub-12V final step-down stages.'],
    ['#L6-deep .l6-val .card:nth-of-type(2) .kd', '<b>Density Dividend:</b> GaN’s zero reverse-recovery drives MHz switching, shrinking magnetics volume by over 60%.'],
    ['#L6-deep .l6-val .card:nth-of-type(3) h4', '3. Western IDMs Own Core Silicon; Taiwan Captures 5 Key Niches'],
    ['#L6-deep .l6-val .card:nth-of-type(3) .tagline', 'IDM Silicon Core · Taiwan Modules, Foundry, MOS, Epi &amp; Passives'],
    ['#L6-deep .l6-val .card:nth-of-type(3) p', '<b>Western IDM Dominance:</b> Infineon (AI power revenue jumping from €0.7B to <b>€2.5B</b>), TI, onsemi, Navitas, and EPC lead core HV SiC/GaN silicon and control ICs.'],
    ['#L6-deep .l6-val .card:nth-of-type(3) .kd', '<b>Taiwan’s 5 Strategic Positions:</b> ① Modules: <b>Delta (2308), Lite-On (2301)</b>; ② Foundry/IC: <b>VIS (5347)</b> GaN foundry, <b>Richtek</b> on NVIDIA’s silicon list; ③ Mid-V/Hot-Swap MOS: <b>Niko-Sem (8261), Panjit (2481), Prosper (7712)</b>; ④ Epi Wafers: <b>Episil-Precision (3016), Episil (3707)</b>; ⑤ HF Passives: <b>Holy Stone (3026)</b> NP0 caps, <b>Tai-Tech (3357)</b> planar magnetics.'],
    ['#L6-deep .l6-sum', '<span class="cl-k">Station 6 Summary</span>Station 6 bridges transitional 800V→50V Power Shelves (Vera Rubin) into native 64:1 direct-to-tray LLC converters (Kyber), locking in the <b>SiC primary × GaN resonant × Si sub-12V</b> semiconductor ladder and lifting per-rack Power IC content <b>7.6× to $115K</b>. While Western IDMs anchor core silicon pricing power, Taiwan’s supply chain captures high-value niches across <b>Power Shelf integration (Delta, Lite-On), GaN foundry &amp; control ICs (VIS, Richtek), hot-swap MOS &amp; epi wafers (Prosper, Panjit, Episil-Precision), and HF planar magnetics / NP0 MLCCs (Tai-Tech, Holy Stone)</b>.'],
    ['#L7-deep .lede', 'Having stepped down from the 13.8kV grid to an intermediate 12V or 50V bus, Station 7 — <b>On-Board Power (IBC · VRM · Inductors · Packaging / Vertical Power Delivery VPD)</b> — executes the <b>"final-mile micro-voltage conversion (12V/50V → 0.8V)"</b> right on the server motherboard. Here, high-voltage arc hazards disappear and the chain confronts its most extreme <b>multi-kiloamp current and <i>I</i>²<i>R</i> copper-loss wall</b>.'],
    ['#L7-deep .l7-mech .ampbox:nth-of-type(1) .at', 'Multi-kA Extreme Current &amp; d<i>i</i>/d<i>t</i> Transient Delivery'],
    ['#L7-deep .l7-mech .ampbox:nth-of-type(1) p', 'Single-GPU TDP now exceeds <b>2kW</b>, driving <b>1,000A–2,000A+</b> at sub-1V core voltages. LLM weight-matrix bursts trigger violent current steps (extreme d<i>i</i>/d<i>t</i>), forcing converters to deliver thousands of amps within microseconds to prevent fatal <b>Voltage Droop</b> crashes.'],
    ['#L7-deep .l7-mech .ampbox:nth-of-type(2) .at', 'Multiphase Interleaved Regulation'],
    ['#L7-deep .l7-mech .ampbox:nth-of-type(2) p', 'No single buck phase can handle multi-kA heat dissipation. <b>Multiphase digital VRMs</b> split total current evenly across <b>16 to 32+ interleaved power stages</b> and dynamically adjust active phase count (Phase Shedding) to preserve efficiency across load swings.'],
    ['#L7-deep .l7-mech .ampbox:nth-of-type(3) .at', 'Architecture Shift: Lateral Delivery → Vertical Power Delivery (VPD)'],
    ['#L7-deep .l7-mech .ampbox:nth-of-type(3) p', 'Under 1,000A+ loads, lateral PCB traces only centimeters long suffer prohibitive <i>I</i>²<i>R</i> losses while HBM stacks crowd out perimeter routing. Next-gen <b>VPD</b> embeds power stages and capacitors inside or directly beneath the GPU package, cutting physical path length by <b>&gt;90%</b>.'],
    ['#L7-deep .l7-devs .card:nth-of-type(1) h4', '1. Multiphase Digital PWM Controller'],
    ['#L7-deep .l7-devs .card:nth-of-type(1) .tagline', 'Multiphase Digital PWM Controller · On-Board Power Brain'],
    ['#L7-deep .l7-devs .card:nth-of-type(1) p', '<b>How It Works:</b> Continuously senses micro-volt core droop and orchestrates switching timing and phase shedding across 16–32+ power stages at microsecond speed.'],
    ['#L7-deep .l7-devs .card:nth-of-type(1) .kd', '<b>Key Vendors:</b> Monolithic Power Systems (MPS / MPWR, global AI server leader), Infineon, Renesas.'],
    ['#L7-deep .l7-devs .card:nth-of-type(2) h4', '2. Smart Power Stage (DrMOS)'],
    ['#L7-deep .l7-devs .card:nth-of-type(2) .tagline', 'Smart Power Stage · High-Current Array Flanking the GPU'],
    ['#L7-deep .l7-devs .card:nth-of-type(2) p', '<b>How It Works:</b> Co-packages gate driver IC with high-side/low-side MOSFETs; <b>20 → 50 DrMOS units</b> ring each GPU to execute final sub-1V step-down and multi-kA output.'],
    ['#L7-deep .l7-devs .card:nth-of-type(2) .kd', '<b>Key Vendors:</b> MPS, Infineon, ROHM, Renesas, TI, onsemi.'],
    ['#L7-deep .l7-devs .card:nth-of-type(3) h4', '3. Vertical Power Delivery (VPD) Modules &amp; Substrates'],
    ['#L7-deep .l7-devs .card:nth-of-type(3) .tagline', 'VPD Modules &amp; Embedded Substrate · 90% Shorter Path'],
    ['#L7-deep .l7-devs .card:nth-of-type(3) p', '<b>How It Works:</b> High-density micro power modules and embedded capacitors sit directly underneath or inside the processor substrate, feeding power vertically to bypass HBM congestion.'],
    ['#L7-deep .l7-devs .card:nth-of-type(3) .kd', '<b>Key Solutions:</b> Vicor (VICR, VPD pioneer), Murata (<i>iPaS</i> substrate-embedded capacitor technology, 2027 MP).'],
    ['#L7-deep .l7-comp .ampbox:nth-of-type(1) .at', 'Active Components — Doubled Counts &amp; Multi-Rail Control'],
    ['#L7-deep .l7-comp .ampbox:nth-of-type(1) ul', '<li><b>Low-Voltage High-Current DrMOS Expansion:</b> Rising rack power expands DrMOS count per GPU from <b>20 up to 50 units</b>.</li><li><b>Multi-Endpoint Independent Power Rails:</b> Architecture shifts from a single VRM to independent rails for <b>CPU, GPU, NPU, and HBM</b>, multiplying peripheral PMICs and protection chips.</li>'],
    ['#L7-deep .l7-comp .ampbox:nth-of-type(2) .at', 'Passive Components &amp; Materials — Transient Speed &amp; Volume Multipliers'],
    ['#L7-deep .l7-comp .ampbox:nth-of-type(2) ul', '<li><b>TLVR (Trans-Inductor Voltage Regulator):</b> Series-couples secondary windings across phases so all phases instantaneously surge together on a load step—the highest-ASP magnetic upgrade on AI motherboards (Tai-Tech 3357, Cyntec).</li><li><b>High-Density On-Board TVS Arrays:</b> Independent silicon power rails require dense transient suppression to protect expensive AI dies, multiplying TVS demand by <b>4–8× per server</b> (Eris Tech 3675).</li><li><b>Embedded Passive Substrates (iPaS) &amp; Massive MLCC Banks:</b> VPD leverages substrate-integrated capacitors (Murata <i>iPaS</i>), while smoothing multi-kA ripple consumes <b>hundreds of thousands of decoupling MLCCs per rack</b> (Yageo 2327).</li>'],
    ['#L7-deep .l7-tbl thead', '<tr><th>#</th><th>Equipment / Component</th><th>Consolidated Supplier &amp; Actual Product / Tech</th><th>Active Components &amp; Key Suppliers</th><th>Passive Components &amp; Key Suppliers</th></tr>'],
    ['#L7-deep .l7-tbl tbody', '<tr><td>1</td><td><b>Multiphase Digital Controller &amp; Power Stage</b><br>Controller &amp; DrMOS<span class="pnote">16–32+ interleaved phases · 50 DrMOS per GPU</span></td><td><ul class="prot-list"><li><b>MPS (US: MPWR) —</b> AI Server Power Management Solutions (Global share leader)</li><li><b>Infineon, Renesas —</b> Digital VRM Controllers &amp; High-Current DrMOS</li></ul></td><td><ul class="prot-list"><li><b>MPS (MPWR):</b> High-frequency digital multiphase controllers (Enterprise Data Q3 revenue <b>$506M, +164.6% YoY</b>)</li><li><b>ROHM / Infineon:</b> DrMOS modules (up to 50 pcs/GPU)</li></ul></td><td>(Precision feedback resistors &amp; high-frequency filter MLCCs paired with controllers)</td></tr><tr><td>2</td><td><b>Vertical Power Delivery Modules &amp; Substrates</b><br>VPD Modules<span class="pnote">Direct under-die vertical feed · 90% shorter path</span></td><td><ul class="prot-list"><li><b>Vicor (US: VICR) —</b> Vertical Power Delivery module pioneer</li><li><b>Murata —</b> <i>iPaS</i> substrate-integrated capacitor technology</li></ul></td><td><ul class="prot-list"><li><b>Vicor:</b> High-density packaged power conversion ICs</li></ul></td><td><ul class="prot-list"><li><b>Murata:</b> <i>iPaS</i> embedded substrate capacitors (vertical under-die power delivery; mass production slated for 2027)</li></ul></td></tr><tr><td>3</td><td><b>On-Board Transient Protection Arrays</b><br>On-board TVS Protection<span class="pnote">Independent rails drive 4–8× volume surge</span></td><td><ul class="prot-list"><li><b>Eris Tech (TW: 3675) —</b> High-grade TVS transient voltage suppressors</li></ul></td><td><ul class="prot-list"><li><b>Eris Tech (3675):</b> Multi-endpoint high-power TVS protection arrays (4–8× demand growth from independent CPU/GPU/HBM rails)</li></ul></td><td>(Companion clamping diodes &amp; decoupling networks)</td></tr><tr><td>4</td><td><b>High-Frequency Magnetics &amp; Capacitors</b><br>TLVR &amp; MLCCs<span class="pnote">Hundreds of thousands of decoupling MLCCs/rack</span></td><td><ul class="prot-list"><li><b>Tai-Tech (TW: 3357), Cyntec —</b> TLVR &amp; high-current power inductors</li><li><b>Yageo (TW: 2327) —</b> AI server-grade high-capacitance MLCCs</li></ul></td><td>(Purely passive component layer)</td><td><ul class="prot-list"><li><b>Tai-Tech / Cyntec:</b> TLVR coupled inductors (maximizing d<i>i</i>/d<i>t</i> transient response)</li><li><b>Yageo (2327):</b> Ultra-high-volume decoupling MLCC arrays</li></ul></td></tr>'],
    ['#L7-deep .l7-val .card:nth-of-type(1) h4', '1. Power IC Value Explodes to $115K/Rack'],
    ['#L7-deep .l7-val .card:nth-of-type(1) .tagline', '54V $15K → 800V $115K per Rack (+7.6×)'],
    ['#L7-deep .l7-val .card:nth-of-type(1) p', 'Controlling 1,000A+ sub-1V currents requires high-ASP multiphase controllers and DrMOS, lifting per-rack Power IC content <b>7.6× from $15K to $115K</b>.'],
    ['#L7-deep .l7-val .card:nth-of-type(1) .kd', '<b>Earnings Proof:</b> Leader MPS (MPWR) posted <b>$506M</b> in 3Q26 Enterprise Data revenue—up an astonishing <b>+164.6% YoY</b>.'],
    ['#L7-deep .l7-val .card:nth-of-type(2) h4', '2. Two Parallel Paths: Raise Voltage × Shorten Distance'],
    ['#L7-deep .l7-val .card:nth-of-type(2) .tagline', '800V Cuts Trunk Current · VPD Eliminates PCB Trace Loss'],
    ['#L7-deep .l7-val .card:nth-of-type(2) p', 'Stations 4–6 fight the current wall by <b>raising voltage to 800V</b>; Station 7 attacks it in parallel via <b>Vertical Power Delivery (VPD)</b>, embedding modules and Murata <i>iPaS</i> capacitors directly beneath the die.'],
    ['#L7-deep .l7-val .card:nth-of-type(2) .kd', '<b>Complementary Tracks:</b> 800V solves rack-scale distribution losses while VPD solves package-scale PCB copper loss and HBM routing congestion.'],
    ['#L7-deep .l7-val .card:nth-of-type(3) h4', '3. Taiwan Opportunity: Passive &amp; Protection Multipliers'],
    ['#L7-deep .l7-val .card:nth-of-type(3) .tagline', 'Western IDMs Hold Core ICs · Taiwan Rides Unit Multipliers'],
    ['#L7-deep .l7-val .card:nth-of-type(3) p', 'Core multiphase controllers and DrMOS remain concentrated among Western IDMs (MPS, Infineon, Vicor), while Taiwan suppliers capture powerful unit multipliers in <b>magnetics, MLCCs, and TVS</b>.'],
    ['#L7-deep .l7-val .card:nth-of-type(3) .kd', '<b>Top Taiwan Multiplier Winners:</b> <b>Tai-Tech (3357) / Cyntec</b> (TLVR ASP &amp; volume expansion), <b>Yageo (2327)</b> (hundreds of thousands of MLCCs/rack), <b>Eris Tech (3675)</b> (<b>4–8×</b> on-board TVS surge from independent rails).'],
    ['#L7-deep .l7-sum', '<span class="cl-k">Station 7 Summary</span>Station 7 confronts sub-1V multi-kA current and microsecond d<i>i</i>/d<i>t</i> spikes via a parallel <b>"shorten-the-path (VPD + iPaS)"</b> revolution complementing upstream 800V. While <b>MPS, Infineon, and Vicor</b> capture core controller and DrMOS value, proliferating independent power rails unlock strong structural volume multipliers for Taiwan’s <b>TLVR inductors (Tai-Tech, Cyntec), decoupling MLCCs (Yageo), and on-board TVS arrays (Eris Tech)</b>.'],
    ['footer', '800V HVDC Complete Guide · Grid-to-GPU Taiwan Supply Chain · INTERACTIVE RESEARCH NOTE · 2026.09']
  ];

  /* ===== 3. Exact Text-Node Map (Headings, Nav, SVGs, Tables, Buttons, Chrome) ===== */
  const EXACT_TEXT = {
    /* Header KPI band */
    '單櫃功率': 'Rack Power',
    'GB200 → Kyber／Feynman；': 'GB200 → Kyber / Feynman;',
    '54V 在約 200～250kW 就撞牆': '54V hits a wall around 200–250kW',
    '電流 ÷15': 'Current ÷15',
    '熱損 ÷219': 'Heat Loss ÷219',
    '54V→800V': '54V→800V',
    '電流降 15 倍、導體熱損降 219 倍；': 'Current drops 15x, I²R heat loss drops 219x;',
    '省銅 45%、效率最多 +5 個百分點': '45% less copper, up to +5pp efficiency',
    '萬美元': '0K USD',
    '單櫃電源價值': 'Power Value / Rack',
    'GB200 → Rubin Ultra 800V 電源櫃（>10 倍）': 'GB200 → Rubin Ultra 800V Power Rack (>10x)',
    '億美元': '00M USD',
    'AI 伺服器電源市場 2025→2026（約 +150%）；': 'AI server power market 2025→2026 (~+150%);',
    '台達市占 60～70%、光寶 15～20%': 'Delta 60–70% share, Lite-On 15–20%',
    '2026 第三季': '2026 Q3',
    '2027 下半年': '2H 2027',
    '±400V 量產 / 800V 放量 / Kyber（⚠ 大摩、統一稱可能延到 Feynman 世代）；': '±400V MP / 800V ramp / Kyber (⚠ MS & President note potential push to Feynman);',
    '台達 400V、800V 電源櫃 2026 Q3 已量產、預計 Q4 起小量出貨': 'Delta 400V & 800V racks entered MP in 3Q26, small shipments from 4Q26',
    '（富邦 9/30）': ' (Fubon 9/30)',
    'HVDC 占 FY26 營收 <1%、FY27 5～10%（華南 9/29 估 10～20%）': 'HVDC <1% of FY26 rev, 5–10% in FY27 (Hua Nan 9/29 est. 10–20%)',
    'BBU 在 AI 機櫃的滲透率（2027，花旗估；HVDC 必備件）；': 'AI rack BBU penetration (2027, Citi est.; mandatory for HVDC);',
    '高盛 9/24 估 NVIDIA 平台搭載率 Rubin 世代 55～65%、2030 年 95%': 'GS (9/24) est. NVIDIA attach rate 55–65% in Rubin, 95% by 2030',

    /* #plab SVG */
    '灰區 GRAY SPACE': 'GRAY SPACE',
    '電力機房＝放變壓器、UPS 這些設備': 'Power room: transformers, UPS & switchgear',
    '白區 WHITE SPACE': 'WHITE SPACE',
    '機櫃列＝放伺服器機櫃（GPU）的地方': 'IT rows: GPU server racks',
    '電網': 'Grid',
    '變壓器': 'Transformer',
    '中壓 → 低壓': 'MV → LV',
    '整流 / SST': 'Rectifier / SST',
    '直流匯流排': 'DC Busway',
    'Busway · 斷路保護': 'Busway · SSCB',
    '電源櫃 Sidecar': 'Power Sidecar',
    'Power Shelf＋BBU': 'Shelf + BBU',
    'DC-DC 降壓': 'DC-DC Step-Down',
    '板上電源': 'On-Board Power',
    'IBC · VRM · 電感': 'IBC · VRM · Ind.',
    '~0.8V · 數千安培': '~0.8V · Multi-kA',
    '下一站 →': 'Next →',

    /* Rail Navigation */
    '跟著電走': 'FOLLOW THE POWER',
    '電流才是瓶頸': 'Current Is the Bottleneck',
    '為什麼 800V': 'Why 800V',
    '電網・自備電力': 'Grid & On-Site Power',
    '變壓器・重電': 'Transformers & Heavy Elec.',
    '整流／SST': 'Rectifier / SST',
    '匯流排・保護・線束': 'Busway · Protection · Whip',
    'DC-DC・功率半導體': 'DC-DC & Power Semis',
    '晶片・整機・測試': 'GPU · Rack · Testing',
    '橫切主題': 'CROSS-CUTTING',
    '路線之爭': 'Tech Battles',
    '時程與延後': 'Timeline & Delays',
    '價值量': 'Value Migration',
    '台股總覽': 'Taiwan Stocks Overview',
    '券商看法': 'Broker Consensus',
    '風險・反方': 'Risks & Counterpoints',
    '主被動元件全景': 'Components Panorama',
    '保護元件總覽': 'Protection Parts',
    '磁性元件總覽': 'Magnetic Parts',
    '元件視角專題總覽：保護元件 × 磁性元件': 'Parts-Perspective Overview: Protection Parts × Magnetic Parts',
    '保護元件總覽（Protection Parts）': 'Protection Parts Overview',
    '磁性元件總覽（Magnetic Parts）': 'Magnetic Parts Overview',
    'G.1 保護元件全景：對應設備、供應商與查證型號': 'G.1 Protection Parts: Core Equipment, Suppliers & Verified Models',
    'G.2 磁性元件全景：對應設備、供應商與查證型號': 'G.2 Magnetic Parts: Core Equipment, Suppliers & Verified Models',
    'G.2 磁性元件全景：對應設備、供應商與查證狀態': 'G.2 Magnetic Parts: Core Equipment, Suppliers & Verification Status',
    '點擊檢視 G.1 保護元件總覽 ↓': 'View G.1 Protection Parts Overview ↓',
    '點擊檢視 G.2 磁性元件總覽 ↓': 'View G.2 Magnetic Parts Overview ↓',
    '保護元件類別與名稱': 'Protection Part Category & Name',
    '磁性元件類別與名稱': 'Magnetic Part Category & Name',
    '對應核心設備': 'Core Equipment',
    '主要供應商': 'Key Suppliers',
    '已查證商用型號／系列': 'Verified Commercial Model / Series',
    '已查證型號／系列與查證狀態': 'Verified Model / Series & Status',
    'TLVR 板端電感（3）': 'Board-Level TLVR Inductors (3)',
    '高壓變壓與濾波（3）': 'HV Transformers & Filtering (3)',
    '關鍵規格與保護角色': 'Key Specs & Protection Role',
    '關鍵規格與磁性角色': 'Key Specs & Magnetic Role',
    'AI vs EV 800V': 'AI vs. EV 800V',
    '一頁矩陣對照表': 'One-Page Matrix',
    'AI 800V vs. EV 800V：兆瓦級設施配電與千瓦級車載平台對照': 'AI 800V vs. EV 800V: MW-Class Facility Backbone vs. kW-Class Vehicle Bus',
    '一、精簡比較表：AI 資料中心 800 VDC vs. 電動車 800V 平台': '1. Side-by-Side Comparison: AI Data Center 800 VDC vs. EV 800V Platform',
    '二、生態系延伸與零組件切入意涵': '2. Ecosystem Transfer & Component Entry Implications',
    '三、一頁矩陣對照表：EV 800V 充電 vs. AI Data Center 800VDC': '3. One-Page Bilingual Matrix: EV 800V Charging vs. AI Data Center 800VDC',
    '切入點：磁性與保護': 'Entry Point: Magnetics & Protection',
    '±400V 對供應鏈更友善': '±400V Is More Supply-Chain Friendly',
    '充電樁功率模組 ↔ Power Shelf': 'EV Charger Power Module ↔ Power Shelf',
    '架構邊界與不可互換環節': 'Architectural Boundaries & Non-Shared Parts',
    'Key Takeaways：關鍵結論與零組件切入戰略': 'Key Takeaways: Executive Summary & Component Entry Strategy',
    '以下 5 個重點區塊預設收合，點擊標題即可展開檢視': 'All 5 takeaway blocks start collapsed — click any header to expand',
    '全部展開': 'Expand All',
    '全部收合': 'Collapse All',
    '一、哪些變？哪些不變？': '1. What Changes vs. What Stays',
    '二、短期放量（2026H2–2027）vs. 長期潛力（2028–2029+）': '2. Near-Term Ramp (2026H2–2027) vs. Long-Term Upside (2028–2029+)',
    '三、電子零組件廠商四大高勝率切入機會': '3. Four High-Conviction Component Entry Plays',
    '四、管理階層與產品部焦點 & Product Fit（A–E）': '4. Management & Product Playbook + Product Fit (A–E)',
    '正在改變（變）': 'Changing (Changes)',
    '跨路線剛需（不變）': 'Cross-Architecture Demand (Stays)',
    '市場主流節奏': 'Market Cadence',
    '動能最強品項': 'Strongest-Growth Parts',
    '驗證與投資警語': 'Validation & Investment Caveats',
    '適配度': 'Fit Tier',
    'Product Fit 定義': 'Product Fit Definition',
    '切入策略': 'Entry Strategy',
    '全部面向（7）': 'All Dimensions (7)',
    '系統與拓樸（3）': 'Architecture & Topology (3)',
    '設備與負載（2）': 'Equipment & Load (2)',
    '元件與認證（2）': 'Components & Standards (2)',
    '比較面向': 'Dimension',
    'AI 資料中心 800 VDC': 'AI Data Center 800 VDC',
    '電動車 800V 平台': 'EV 800V Platform',
    '角色與功率規模': 'Role & Power Scale',
    '電源與電壓拓樸': 'Source & Voltage Topology',
    '轉換鏈與半導體': 'Conversion Chain & Semis',
    '關鍵設備與儲能': 'Key Equipment & Storage',
    '負載與相容性': 'Load Profile & Compatibility',
    '被動與磁性元件': 'Passives & Magnetics',
    '認證與導入時程': 'Certification & Rollout',
    '成熟生態系直接移轉': 'Direct Transfer of Mature Ecosystem',
    'Arlitech 跨界切入點': 'Arlitech Crossover Entry Point',
    '6 大保護與互鎖裝置': '6 Protection & HVIL Devices',
    'Sidecar 元件與價值拆解': 'Sidecar Components & Value',
    'DC-DC 與功率半導體拆解': 'DC-DC & Power Semis Deep Dive',
    '板上電源與 VPD 拆解': 'On-Board Power & VPD Deep Dive',
    '名詞速查': 'Glossary',
    '公司篩選': 'COMPANY FILTER',
    '全部': 'All',
    '只看台股': 'Taiwan Only',
    '只看★重點': '★ Key Picks',

    /* All 16 Section H2s & Station 4–7 Deep-Dive H3s */
    '第 4 站深度拆解：物理「做工」機制與 6 大類保護／輸送裝置': 'Station 4 Deep Dive: Physical Mechanics & 6 Core Protection/Delivery Devices',
    '一、這階段的「做工」如何理解（四大物理運作機制）': '1. How Station 4 Does Its Work (Four Physical Mechanisms)',
    '二、哪些裝置設備擔負起工作（6 大類核心設備與分工）': '2. Core Equipment Categories & Division of Labor (6 Device Classes)',
    '三、整併後的核心技術亮點': '3. Key Consolidated Technical Highlights',
    '四、800V DC 第 4 站保護元件設備：供應商、實際產品與主／被動元件整併對照表': '4. Station 4 800V DC Protection Devices: Consolidated Supplier, Product & Component Matrix',
    '第 5 站深度拆解：物理做工、核心設備、主／被動元件與 10 倍價值躍升': 'Station 5 Deep Dive: Physical Mechanics, Subsystems, Components & 10× Value Jump',
    '一、這一階段的「做工」如何理解（四大物理運作機制）': '1. How Station 5 Does Its Work (Four Physical Mechanisms)',
    '二、哪些裝置設備擔負起工作（4 大核心次系統設備）': '2. Core Equipment Subsystems (4 Sidecar Building Blocks)',
    '3 個核心加 1 個選配次系統設備': '3 Core + 1 Optional Sidecar Subsystems',
    '三、主動與被動元件深度拆解及規格升級機會': '3. Active & Passive Component Breakdown & Upgrade Opportunities',
    '四、第 5 站電源櫃設備：供應商、實際產品與主／被動元件整併對照表': '4. Station 5 Power Sidecar: Consolidated Device, Supplier & Component Matrix',
    '五、產業升級本質與商業價值機會': '5. Industry Upgrade Essence & Commercial Value Opportunities',
    '第 6 站深度拆解：高降壓比拓撲、功率半導體材料階梯與 7.6 倍 IC 價值爆發': 'Station 6 Deep Dive: High Step-Down Topology, Material Ladder & 7.6× Power IC Surge',
    '一、這一階段的「做工」如何理解（四大物理與演進機制）': '1. How Station 6 Does Its Work (Four Physics & Evolution Mechanisms)',
    '二、哪些裝置設備擔負起工作（3 大核心降壓設備與模組）': '2. Core Equipment & Modules (3 Step-Down Building Blocks)',
    '三、主動與被動元件深度拆解及材料階梯': '3. Active & Passive Component Breakdown & Material Ladder',
    '四、第 6 站設備：供應商、實際產品與主／被動元件整併對照表': '4. Station 6 Step-Down Hardware: Consolidated Supplier, Product & Component Matrix',
    '五、產業升級本質與全球／台廠角色定位': '5. Industry Upgrade Essence & Global vs. Taiwan Positioning',
    '第 7 站深度拆解：千安培微電壓極限、垂直供電 VPD 與被動元件乘數效應': 'Station 7 Deep Dive: Multi-kA Sub-1V Limits, Vertical Power Delivery & Passive Multipliers',
    '一、這一階段的「做工」如何理解（三大極端物理與架構機制）': '1. How Station 7 Does Its Work (Three Extreme Physics & Architecture Mechanisms)',
    '二、哪些裝置設備擔負起工作（3 大核心板端供電模組）': '2. Core On-Board Power Modules (3 Building Blocks)',
    '三、主動與被動元件深度拆解及乘數升級機會': '3. Active & Passive Component Breakdown & Multiplier Opportunities',
    '四、第 7 站設備：供應商、實際產品與主／被動元件整併對照表': '4. Station 7 On-Board Power: Consolidated Supplier, Product & Component Matrix',
    '真正的瓶頸是電流，不是電壓': 'Current—Not Voltage—Is the Real Bottleneck',
    '為什麼 54V 撐不住，非得跳到 800V': 'Why 54V Breaks Down and 800V Becomes Inevitable',
    '電網接入與自備電力': 'Grid Interconnection & On-Site Power',
    '變壓器・重電・開關設備': 'Transformers, Heavy Electrical & Switchgear',
    '整流器／SST：交流變 800V 直流': 'Rectifiers & SST: AC to 800V DC',
    '直流匯流排・斷路保護・連接線束': 'DC Busways, Circuit Protection & Harnesses',
    '電源櫃 Sidecar：Power Shelf＋BBU＋超級電容': 'Power Sidecar: Power Shelf + BBU + Supercapacitors',
    '機櫃入口降壓：DC-DC 與功率半導體': 'Rack-Entry Step-Down: DC-DC & Power Semiconductors',
    '板上電源：IBC・VRM・電感・封裝': 'On-Board Power: IBC, VRM, Inductors & Packaging',
    'GPU、整機與測試': 'GPUs, Rack Integration & Power Testing',
    '路線之爭：五個還沒定案的技術選擇': 'Tech Battles: Five Unsettled Architecture Choices',
    '時程與「延後」爭議：2026、2027 還是 2028？': 'Timeline & "Delay" Debate: 2026, 2027, or 2028?',
    '價值量：錢從哪裡搬到哪裡': 'Value Migration: Where the Dollars Shift',
    '台股總覽：三條線、官方名單、買方判斷': 'Taiwan Supply Chain: 3 Tiers, Official List & Buy-Side View',
    '券商怎麼看：62 檔標的、每檔最新一份': 'Broker Consensus: 62 Stocks, Latest Report Each',
    '反方觀點與風險清單': 'Bear Case & Risk Checklist',
    '從電網到晶片：800V HVDC 主／被動元件、對應設備與供應商全景': 'Grid-to-Chip: 800V HVDC Active & Passive Components, Equipment & Suppliers Panorama',
    '研究主軸：由設備往下拆解電子元件': 'Research Methodology: Top-Down Component Breakdown from Equipment',
    '研究必須採取由上而下的方式，不可以先列出元件，再任意尋找可能的應用。': 'Research must follow a top-down approach—never list components first and search for hypothetical applications afterward.',
    '第一層：設備與系統': 'Layer 1: Equipment & Systems',
    '第 3～7 站的設備、子系統、功能、架構與主要供應商': 'Equipment, subsystems, functions, architectures, and major suppliers across Stations 3–7',
    '點擊展開第 3～7 站電力鏈路表 ▾': 'Click to expand Stations 3–7 power chain table ▾',
    '收合電力鏈路表 ▴': 'Collapse power chain table ▴',
    '第 3 站至第 7 站涵蓋了從機房端交流轉高壓直流，一路延伸至 GPU 核心板端微電壓轉換的關鍵電力鏈路：': 'Stations 3 to 7 cover the critical power chain from facility AC-to-HVDC conversion down to GPU board-level micro-voltage regulation:',
    '站別': 'Station',
    '名稱與環節': 'Stage & Name',
    '電壓轉換／配電任務': 'Voltage Conversion / Distribution Role',
    '涵蓋核心設備與技術關鍵字': 'Core Equipment & Technical Keywords',
    '第 3 站': 'Station 3',
    '第 4 站': 'Station 4',
    '第 5 站': 'Station 5',
    '第 6 站': 'Station 6',
    '第 7 站': 'Station 7',
    '整流器／SST': 'Rectifier / SST',
    '800V DC 配電': '800V DC Distribution',
    '獨立集中電源側櫃供電': 'Standalone Centralized Power Sidecar',
    '12V／50V → GPU 核心電壓': '12V/50V → GPU Core Voltage',
    '整流器、固態變壓器（SST）': 'Rectifier, Solid-State Transformer (SST)',
    '高壓直流母線槽（Busway）、直流保護系統': 'HVDC Busway, DC Protection Systems',
    '電源層架（Power Shelf）、電池備援單元（BBU）、超級電容（CBU）': 'Power Shelf, Battery Backup Unit (BBU), Capacitor Backup Unit (CBU)',
    '直流對直流降壓轉換設備': 'DC-DC Step-Down Conversion Equipment',
    '電壓調節模組（VRM）、DrMOS、TLVR、垂直供電（VPD）、功率電感（Power Inductor）': 'Voltage Regulator Module (VRM), DrMOS, TLVR, Vertical Power Delivery (VPD), Power Inductor',
    '第二層：主動與被動電子元件': 'Layer 2: Active & Passive Electronic Components',
    '逐項辨識設備內部的關鍵電子元件及其使用位置': 'Identify key internal electronic components item by item along with their placement',
    '第三層 A：保護元件': 'Layer 3A: Protection Components',
    'Fuse、TVS、MOV、Surge Protection、eFuse、Current Sensing、Overcurrent Protection 等。': 'Fuse, TVS, MOV, Surge Protection, eFuse, Current Sensing, Overcurrent Protection, etc.',
    '第三層 B：磁性元件': 'Layer 3B: Magnetic Components',
    'Power Inductor、TLVR、Coupled Inductor、Common-mode Choke、Differential-mode Choke、Planar Transformer 等。': 'Power Inductor, TLVR, Coupled Inductor, Common-mode Choke, Differential-mode Choke, Planar Transformer, etc.',
    '第四層：供應鏈與商業開發': 'Layer 4: Supply Chain & Business Development',
    '台灣供應商、商用型號、規格、量產驗證、供應鏈缺口與今展科技切入機會': 'Taiwan suppliers, commercial part numbers, specs, mass-production validation, supply gaps, and Arlitech entry opportunities',
    '一、800V HVDC 電力革命與零組件演進的物理邊界': '1. 800V HVDC Power Revolution & Physical Boundaries of Component Evolution',
    '二、全鏈路主／被動零組件、對應設備與查證商用產品主對照大表': '2. Full-Chain Active & Passive Components, Equipment & Verified Commercial Master Matrix',
    '三、主動元件（Active Components）半導體技術進程與規格查證': '3. Active Components: Semiconductor Roadmap & Verified Specs',
    '四、被動元件與特種材料（Passive Components）的工程角色與真實商業邊界': '4. Passive Components & Specialty Materials: Engineering Roles & Commercial Reality',
    '五、台灣關鍵電子零組件供應鏈營運與查證進展全景': '5. Taiwan Key Electronic Component Supply Chain: Verified Commercial Milestones',
    '屬性篩選': 'Type',
    '歸屬站別': 'Station',
    '全部（41）': 'All (41)',
    '主動元件 Active（18）': 'Active (18)',
    '被動元件 Passive（23）': 'Passive (23)',
    '全 8 站': 'All 8 Stations',
    '顯示 41 / 41 項': 'Showing 41 / 41 items',
    '重設篩選': 'Reset Filters',
    '零組件屬性': 'Type',
    '零組件類別與名稱': 'Component Category & Name',
    '對應核心裝置設備': 'Corresponding Equipment / Device',
    '工程角色與核心物理機制': 'Engineering Role & Core Physics',
    '主要供應商與已查證商用型號／系列': 'Key Suppliers & Verified Commercial Models',
    '主動元件': 'Active',
    '被動元件': 'Passive',
    '梯次導入節奏與 TCO 降本目標': 'Phased Rollout Cadence & TCO Target',
    '浮地安規對稱倍增（±400V / 800V）': 'Floating-Ground Symmetric Doubling (±400V / 800V)',
    '機櫃內材料階梯與垂直供電（VPD）': 'In-Rack Material Ladder & Vertical Power Delivery (VPD)',
    '寬能隙半導體（3rd Gen Semiconductor，SiC vs. GaN）與矽基材料的垂直分工': 'Vertical Division of WBG (3rd Gen Semiconductor: SiC vs. GaN) & Silicon',
    '保護與控制 IC 的「高壓隔離與單晶片整合」進展': 'HV Isolation & Single-Chip Integration in Protection & Control ICs',
    '① 滅弧、吸能與浮地對稱倍增材料': '① Arc-Quenching, Energy-Absorbing & Floating-Ground Materials',
    '② 儲能、維持時間與高頻諧振電容陣列': '② Energy Storage, Hold-Up Time & High-Frequency Resonant Capacitor Arrays',
    '③ 磁性元件高頻扁平化與抗瞬態 TLVR 電感': '③ High-Frequency Planar Magnetics & Anti-Transient TLVR Inductors',
    '系統整合與集中電源櫃領航': 'System Integration & Sidecar Power Rack Leaders',
    '重電與開關設備國際突破': 'Heavy Electrical & GIS International Breakthrough',
    '接觸器與高壓保護元件出貨驗證': 'HV Contactors & Surge Protection Validation',
    '特種被動元件與大電流互連放量': 'Specialty Passives & High-Current Interconnect Ramp',
    '兆瓦級測試設備與整機組裝樞紐': 'MW-Class Testing Equipment & L11 Integration Hubs',

    /* Section H3s */
    '新舊架構並排看：哪些方塊消失、哪些方塊新增': 'Old vs. New Architecture: What Disappears & What Emerges',
    '一度電到 GPU 要闖的三道關': 'Three Gates Every Watt Must Cross to Reach the GPU',
    '為什麼是 800V，不是 400V 也不是 1500V？': 'Why 800V—Not 400V and Not 1,500V?',
    '800V 分四個階段推，每一站什麼時候輪到？': '800V Rolls Out in Four Phases: When Does Each Station Move?',
    '機櫃功率與電源架構的世代階梯': 'Generational Ladder: Rack Power & Architecture',
    '看錯樓層：「800V 延後」其實是兩件事': 'Wrong Floor: The "800V Delay" Is Actually Two Separate Stories',
    '「延後」事件全紀錄：從 SemiAnalysis 一篇文章到公司口徑': 'Full "Delay" Chronology: From SemiAnalysis to Company Guidance',
    '單櫃電源價值階梯：從 H100 到 Rubin Ultra': 'Per-Rack Power Value Ladder: H100 to Rubin Ultra',
    '一座 1GW AI 資料中心的錢怎麼分': 'How CapEx Breaks Down Inside a 1GW AI Data Center',
    '六個市場規模數字': 'Six Key Market-Size Benchmarks',
    '三種時程情境，誰贏誰輸': 'Three Timeline Scenarios: Winners & Losers',
    'NVIDIA 800VDC 生態夥伴：誰在名單上': 'NVIDIA 800VDC Ecosystem Partners: Who Made the List',
    '買方判斷總表：165 家公司各一個結論': 'Buy-Side Verdict Summary: One Call on All 165 Companies',
    '總表以外：還沒成卡、但被點名的公司': 'Beyond the Main List: Watchlist Mentions',
    '誰被調升、誰被調降：目標價變化排行': 'Upgrades vs. Downgrades: Target Price Revisions',
    'Threads 上的觀點：券商少講、但值得記的': 'Field Notes from Threads: Technical Insights Rarely in Broker Notes',
    '本頁提到的機構是誰': 'Who Is Who: Research Houses & Institutions Cited',
    '資料來源（本報告閱讀清單）': 'Sources & Reading List',

    /* #amp boxes */
    '先看算式': 'Start with the Math',
    '瓶頸已經下沉到單顆晶片': 'The Bottleneck Has Reached the Single Chip',
    '第一個落地的不是轉換器，是斷路器': 'First Real-World Deployment: Breakers, Not Converters',
    '同一個問題有第二條解法': 'A Parallel Solution to the Same Problem',

    /* #vlab simulator UI & SVG */
    '機櫃功率': 'Rack Power',
    '匯流電壓': 'Bus Voltage',
    '快速跳到': 'Presets',
    '54V（今天）': '54V (Today)',
    '800V（NVIDIA）': '800V (NVIDIA)',
    '電源側': 'Power Source',
    'GPU 機櫃': 'GPU Rack',
    '銅排截面（相對 54V）': 'Busbar Area (vs. 54V)',
    '電流 I = P ÷ V；銅排截面 ∝ I；線損 ∝ I²R。拖動看變化。': 'Current I = P ÷ V · Busbar Area ∝ I · Line Loss ∝ I²R. Drag slider to explore.',
    '電流 I': 'Current I',
    'P ÷ V。安培數越大，銅排、連接器、熔絲全部跟著變粗變貴。': 'P ÷ V. Higher amperage makes busbars, connectors, and fuses thicker and costlier.',
    '同樣的電流密度下，截面積與電流成正比。': 'At constant current density, cross-sectional area scales directly with current.',
    '同一條銅排的線損（相對 54V）': 'Line Loss on Same Busbar (vs. 54V)',
    'I²R：電壓拉 N 倍，損耗剩 1/N²。': 'I²R: Raise voltage N×, and resistive loss drops to 1/N².',
    '電壓是 54V 的幾倍': 'Voltage Multiple vs. 54V',
    'NVIDIA 白皮書口徑：800V 相對 54V 端到端可省約 45% 銅、效率最多提升 5%——比純理論值保守，因為真實系統還有轉換級與布線長度。': 'NVIDIA whitepaper: 800V vs. 54V saves ~45% copper and boosts end-to-end efficiency by up to 5%—more conservative than pure theory due to conversion stages and cable runs.',

    /* #why KPIs & Old vs New SVG */
    '600kW 機櫃在 54V vs 800V 的電流': '600kW Rack Current: 54V vs. 800V',
    '依 P＝VI 實算；SemiAnalysis 轉述版寫 12,500A，那是 48V 口徑': 'Calculated via P = VI; SemiAnalysis cites 12,500A using a 48V baseline',
    '導體 I²R 熱損耗的降幅（電流降 15 倍的平方）': 'Conductor I²R heat loss reduction (15x lower current, squared)',
    '同樣粗的線，800V 直流比 415V 交流多送的功率（北美 480V、歐亞 415V，同一層）；': 'Extra power over the same wire gauge: 800V DC vs. 415V AC (480V US);',
    '省銅約 45%': '~45% copper savings',
    '電網到晶片的端到端效率': 'Grid-to-Chip End-to-End Efficiency',
    'SemiAnalysis 四階段口徑；1GW 園區可省約 69MW 持續用電': 'SemiAnalysis 4-phase baseline; saves ~69MW continuous power per 1GW campus',
    '若 MW 級機櫃沿用 54V，電源擱架會吃掉的機櫃空間': 'Rack space consumed by power shelves alone if a 1MW rack stays at 54V',
    '今天：交流架構（54V in-rack）': 'Today: AC Architecture (54V In-Rack)',
    '配電': 'Dist.',
    '機櫃內 PSU': 'In-Rack PSU',
    'AC→54V・佔 8～18U': 'AC→54V · 8–18U',
    '54V 銅排': '54V Busbar',
    '數千安培': 'Multi-kA',
    '紅色虛線＝800V 架構裡被拿掉或搬走的方塊。UPS 兩次轉換＋PSU 各掉 2～5%；端到端約 82%（另一口徑 87.6%）。': 'Red dashed = removed or relocated in 800V. UPS double-conversion + PSU each lose 2–5%; end-to-end ~82% (alt. baseline 87.6%).',
    '明天：800V HVDC（Kyber 世代）': 'Tomorrow: 800V HVDC (Kyber Era)',
    '電網／自備電': 'Grid / On-Site',
    'SST／變壓器＋整流': 'SST / Xfmr + Rect.',
    '一次變 800V DC': 'Direct to 800V DC',
    'SSCB 固態斷路': 'SSCB Breaker',
    '獨立電源櫃 Sidecar': 'Power Sidecar',
    'Shelf＋BBU＋超級電容': 'Shelf + BBU + SC',
    '2 線進櫃': '2-Wire In',
    '800→12V／每 GPU 一顆': '800→12V / GPU',
    '綠色＝新增或改造的方塊。UPS 消失 → 由機架級 BBU＋超級電容取代；PSU 搬出 GPU 機櫃；SST 是終極版（2029 後普及）。端到端 87.4%（另一口徑 92%+）。': 'Green = new or redesigned blocks. UPS removed → rack BBU + supercaps; PSUs move out of IT rack; SST is endgame (2029+). Efficiency 87.4% (alt. 92%+).',
    '過渡期（Vera Rubin，2026～27）：800V 先在機櫃入口用「800V→50V DC-DC Power Shelf」降回 54V，保留既有 IBC／VRM——54V 這一層並沒有立刻消失。': 'Transition (Vera Rubin, 2026–27): 800V steps down via 800V→50V DC-DC Power Shelf at rack entry, keeping existing 54V IBC/VRM intact.',
    'Morgan Stanley 分水嶺：<250kW 機櫃用 50V DC 即可、>250kW 才走 800V Sidecar；SST 單體 3～6MW。': 'Morgan Stanley threshold: <250kW racks stay on 50V DC; >250kW move to 800V Sidecar; SST units at 3–6MW.',

    /* #why Three Gates & BOM SVG */
    '第一關：Time-to-Power': 'Gate 1: Time-to-Power',
    '園區門口 · 電網接入': 'Campus Edge · Grid Interconnection',
    '第二關：AC → DC 與備援': 'Gate 2: AC → DC & Backup',
    '機房 · 整流／SST／UPS': 'Gray Space · Rectifier / SST / UPS',
    '第三關：機櫃內的最後一公尺': 'Gate 3: The Last Meter Inside the Rack',
    '機櫃 · Power Shelf → DC-DC → VRM → GPU': 'White Space · Power Shelf → DC-DC → VRM → GPU',
    '一座 800V 電源櫃裡，錢花在哪（GS 拆解 880kW 電源櫃 BOM）': 'Inside an 800V Power Rack: Where Every Dollar Goes (GS 880kW BOM Teardown)',
    '880kW HVDC 集中式電源櫃：BOM 總價值約 34.4 萬美元、每瓦 ASP 約 0.39 美元': '880kW HVDC Power Rack: ~$344K Total BOM · ~$0.39/W ASP',
    'GS 2026/06 拆解；備援 100%（傳統 40～60%）。長條寬度＝占比。': 'GS Jun 2026 teardown; 100% redundancy (vs. 40–60% traditional). Bar width = BOM share.',
    'AC/DC Power Shelf 57%（≈19.6 萬美元）': 'AC/DC Power Shelf 57% (~$196K)',
    'BBU Shelf 19%（6.6 萬）': 'BBU Shelf 19% ($66K)',
    '超級電容 15%・5.3 萬': 'Supercap 15% ($53K)',
    '其他 9%': 'Other 9%',
    '圖 1': 'Fig. 1',
    '800V 電源櫃 BOM 拆解——AC/DC Power Shelf 是最大塊，BBU 與超級電容合計逾三成': '800V Power Rack BOM Breakdown — AC/DC Power Shelf leads; BBU + Supercaps exceed 30%',

    /* Station sub-labels & cards */
    '先要有電，而且要快。': 'First, get power to the site—fast.',
    '接電 3～7 年': '3–7 Yr Grid Queue',
    '把電網的高壓降成機房能用的低壓；現在缺貨、交期最長。': 'Step utility high voltage down for the power room—tightest supply, longest lead times.',
    '缺口約 30%': '~30% Supply Deficit',
    '把交流變成 800V 直流；整個架構最關鍵的一級。': 'Convert AC to 800V DC—the pivotal stage of the entire architecture.',
    'SST 普及要等 2029': 'SST Mass Adoption 2029+',
    '電從機房送到每一列機櫃；直流的電弧不會自己熄，保護元件全部要重做。': 'Deliver 800V DC to every row; DC arcs never self-extinguish, so protection must be rebuilt.',
    '電弧不自熄': 'Non-Self-Extinguishing Arcs',
    '電源從 GPU 櫃搬出來、自己一櫃；台達、光寶做的就是這一塊。': 'Power moves out of the GPU rack into a standalone Sidecar—Delta and Lite-On’s core turf.',
    '單櫃 3.6 → 40 萬美元': '$36K → $400K / Rack',
    '800V 進機櫃先降到 50V；功率半導體從這裡開始換材料。': '800V enters the rack and steps down to 50V—where power semiconductor materials diverge.',
    'GaN 先、SiC 後': 'GaN First, SiC Later',
    '50V／12V 降成 GPU 要的 0.8V、數千安培；每顆 GPU 旁擠滿 DrMOS 與電感。': 'Step 50V/12V down to 0.8V at thousands of amps right beside the GPU silicon.',
    '這一站做什麼': 'What This Layer Does',
    '800V 改了什麼': 'What 800V Changes',
    '關鍵數字': 'Key Numbers',
    '誰在做': 'Key Players',
    '台廠': 'Taiwan',
    '國際': 'Global',
    '券商資料庫補充': 'Broker Research Updates',

    /* #routes tabs, KPIs, 3-route cards, 5-choice inspector & supply chain matrix */
    '① ±400V vs 800V': '① ±400V vs. 800V',
    '② 電源放櫃內 vs 獨立電源櫃': '② In-Rack vs. Standalone Sidecar',
    '③ 變壓器＋整流 vs SST': '③ Transformer + Rectifier vs. SST',
    '④ BBU vs 超級電容': '④ BBU vs. Supercapacitors',
    '⑤ Si vs GaN vs SiC': '⑤ Si vs. GaN vs. SiC',
    '±400V vs 800V': '±400V vs. 800V',
    '電源放櫃內 vs 獨立電源櫃': 'In-Rack vs. Standalone Sidecar',
    '變壓器＋整流 vs SST': 'Transformer + Rectifier vs. SST',
    'BBU vs 超級電容': 'BBU vs. Supercapacitors',
    'Si vs GaN vs SiC': 'Si vs. GaN vs. SiC',
    '2026 實際出貨主體': '2026 Actual Volume Leader',
    '±400V 對稱架構': '±400V Bipolar',
    '原生 800V 主力拐點': 'Native 800V Inflection',
    '單櫃電源產值躍升': 'Per-Rack Power Content Jump',
    '3.6 萬 → 40 萬美元': '$36K → $400K',
    '下一個關鍵觀察點': 'Next Key Catalyst',
    '先看三條路線：機櫃匯流排的三種截然不同解法': 'Three Distinct Bus Architectures: How Rack Power Splits',
    '路線 1': 'Route 1',
    '路線 2': 'Route 2',
    '路線 3': 'Route 3',
    '2026 實際出貨主力': '2026 Shipping Mainstay',
    '2027–2028 放量拐點': '2027–2028 Ramp Inflection',
    '不升壓硬扛方案': 'Low-Voltage Brute-Force Path',
    '±400V（正負對稱）': '±400V (Bipolar Symmetric)',
    '0–800V 單極': '0–800V Unipolar',
    '0V 中點（接地參考）': '0V Midpoint (Ground Ref)',
    '0V 回流母線': '0V Return Bus',
    '極間 800V': '800V Pole-to-Pole',
    '對地 400V': '400V to Ground',
    '對地 800V': '800V to Ground',
    '50V 粗導體匯流排': '50V Heavy-Gauge Busbar',
    '維持 50V': 'Stays at 50V',
    '48V 風扇 IC': '48V Fan IC',
    '主要推手': 'Key Backers',
    '優點與代價': 'Pros & Trade-Offs',
    '量產時程與台廠': 'Ramp Timeline & Taiwan Players',
    '技術規格與算力': 'Specs & Compute',
    '核心代價': 'Core Trade-Off',
    '量產時程與判讀警示': 'Timeline & Caveat',
    '注意': 'Note',
    '名詞釋義': 'Key Concept',
    '市場迷思': 'Market Myth',
    '五個還沒定案的技術選擇': 'Five Unsettled Technology Choices',
    '匯流排電壓': 'Bus Voltage',
    '機櫃拓撲': 'Rack Topology',
    '中壓前端': 'MV Front-End',
    '備援與瞬態': 'Backup & Transients',
    '功率半導體': 'Power Semis',
    '目前領先／演進共識': 'Current Leader / Consensus',
    '台廠站在哪一邊？五大戰場供應鏈總覽': 'Where Do Taiwan Suppliers Stand? Five-Battlefield Matrix',
    '全部戰場（5 項）': 'All Battlefields (5)',
    '電源櫃 / 連接 / 重電（①②③）': 'Sidecar / Interconnect / Heavy Power (①②③)',
    '儲能備援 BBU / CBU（④）': 'Backup Storage BBU / CBU (④)',
    '功率半導體 Si / GaN / SiC（⑤）': 'Power Semis Si / GaN / SiC (⑤)',
    '技術選擇': 'Tech Choice',
    '目前演進方向與量產節奏': 'Trajectory & Ramp Cadence',
    '台廠已卡位／受惠名單': 'Taiwan Positioned Beneficiaries',
    '結構限制與空白區': 'Structural Limits & Gaps',
    '0V（中點）': '0V (Midpoint)',
    '−400V　→ 3 線、極間 800V、對地 400V': '−400V → 3-wire, 800V pole-to-pole, 400V to ground',
    '0–800V 單極（NVIDIA）': '0–800V Unipolar (NVIDIA)',
    'NVIDIA・AWS 傾向；Kyber 標榜「Mt. Diablo 電氣相容」': 'Favored by NVIDIA & AWS; Kyber touts "Mt. Diablo electrical compatibility"',
    '0V　→ 2 線、對地 800V、未來可升 ±750V': '0V → 2-wire, 800V to ground, scalable to ±750V',
    '兩邊的匯流排「極間」都是 800V——差在對地電壓、線數與安規；元件耐壓需求 650V 級 vs 1,200V 級': 'Both buses deliver 800V pole-to-pole—differing in voltage-to-ground, wire count, safety codes & 650V vs. 1,200V device ratings',

    /* #valLab SVG */
    '對數尺度（每格差 10 倍）· 美元／櫃': 'Log Scale (10× per decade) · USD / Rack',
    '來源：富邦 2025/11、國泰 2026/06、MS、Bernstein、BNP、華南、元大': 'Sources: Fubon Nov 2025, Cathay Jun 2026, MS, Bernstein, BNP, Hua Nan, Yuanta',

    /* Common Table Headers & Supply Chain Accordion Chrome */
    '選項': 'Option',
    '600kW 機櫃電流': '600kW Rack Current',
    '零件要撐多少電壓': 'Device Voltage Rating',
    '安規': 'Safety Codes',
    '生態系可借': 'Reusable Ecosystem',
    '判斷': 'Verdict',
    '階段': 'Phase',
    '時間': 'Timeline',
    '灰區（電力機房）': 'Gray Space (Power Room)',
    '白區（機櫃列）': 'White Space (IT Rows)',
    '誰受影響': 'Key Impact',
    '情境': 'Scenario',
    '發生什麼': 'What Happens',
    '受惠': 'Winners',
    '受傷': 'Losers',
    '類別（官方分類）': 'Category (Official)',
    '公司': 'Company',
    '台系': 'Taiwan Players',
    '在哪一站': 'Station / Segment',
    '為什麼這樣判斷': 'Verdict Rationale',
    '在這條鏈的位置': 'Role in Chain',
    '最新券商看法': 'Latest Broker Call',
    '最新目標價': 'Latest Target Price',
    '新台幣元，美股標美元': 'TWD (USD for US stocks)',
    '這份報告怎麼說': 'Key Takeaways',
    '帳號': 'Account',
    '論點': 'Thesis',
    '受惠股': 'Beneficiaries',
    '可信度': 'Credibility',
    '供應鏈環節': 'Segment',
    '展開說明 ▾': 'More ▾',
    '收合 ▴': 'Less ▴',
    '更多 ▾': 'More ▾',
    '這一環的難：': 'Key Bottleneck: ',
    '檢視': 'View',
    '總覽表': 'Table',
    '卡片': 'Cards',
    '全部展開': 'Expand All',
    '在這一環的定位': 'Role in This Layer',
    '最新時程／重點': 'Latest Timeline / Highlights',
    '詳情 ▾': 'Details ▾',
    '＋詳情': '+ Details',
    '－收合': '− Collapse',
    '產品／技術': 'Product / Tech',
    '量化數字': 'Key Figures',
    '最新進展／時程': 'Latest Updates / Timeline',
    '買方觀點': 'Buy-Side View',
    '提示': 'Note',
    '台達電的位置': 'Delta Electronics’ Unique Position',
    '全部名詞 →': 'All Terms →',
    '前往名詞速查：di/dt': 'Jump to Glossary: di/dt',
    '電流變化率，是指電流隨時間變化的快慢，也就是電路中的電流在極短時間內「暴增」或「驟降」的速度，常見單位為安培每微秒（A/μs）或安培每奈秒（A/ns）。': 'Rate of current change over time—how fast circuit current surges or drops within an extremely short window, typically measured in A/μs or A/ns.',
    '為什麼 di/dt 很重要？': 'Why does di/dt matter?',
    '產生電壓突波（': 'Voltage spikes (',
    '）：': '): ',
    '電線或 PCB 走線上即使只有極微小的雜散電感（寄生電感），只要電流變化夠快，就會感應出巨大的電壓突波。例如，只要 1 nH（奈亨利）的電感搭配 12 A/ns 的電流變化，就會產生高達 12 V 的電壓突波。': 'Even tiny stray (parasitic) inductance in cables or PCB traces induces massive voltage spikes when current changes rapidly—e.g., just 1 nH with 12 A/ns produces a 12 V spike.',
    '電磁干擾（EMI）與電源雜訊：': 'EMI & power noise: ',
    '劇烈的電流變化會產生高頻磁場與切換雜訊，造成電磁干擾（EMI），也會在高速切換晶片或電源轉換器中引發電源軌彈跳（Power-rail bounce / Ground bounce）。': 'Sharp current transitions generate high-frequency magnetic fields and switching noise (EMI), triggering power-rail bounce and ground bounce in high-speed ICs and converters.',
    '元件應力與局部過熱（Hotspots）：': 'Device stress & localized hotspots: ',
    '在功率開關（如 MOSFET、IGBT）、繼電器或閘流體（SCR）中，如果 di/dt 超過元件的額定承受值，可能導致晶片內部來不及均勻導通而產生局部過熱、反向恢復應力（Reverse-recovery stress），甚至燒毀元件。': 'In power switches (MOSFETs, IGBTs), relays, or SCRs, exceeding rated di/dt prevents uniform die turn-on, causing localized hotspots, reverse-recovery stress, or catastrophic failure.',
    '工程師如何抑制過高的 di/dt？': 'How do engineers mitigate excessive di/dt?',
    '降低迴路電感：': 'Minimize loop inductance: ',
    '縮短高頻電流迴路路徑，並採用低電感 PCB 佈局或匯流排（Busbar）設計。': 'Shorten high-frequency current return paths using low-inductance PCB layouts or laminated busbars.',
    '適度放慢開關切換速度：': 'Moderate switching speed: ',
    '調整閘極驅動電阻（Gate resistor），或在必要時串聯小型電感、緩衝電路（Snubber），將 di/dt 限制在安全範圍內。': 'Tune the gate resistor—or add a small series inductor or snubber circuit when needed—to keep di/dt within safe device limits.',
    '在負載端就近配置去耦電容：': 'Place decoupling capacitors right at the load: ',
    '將去耦電容（Decoupling capacitor）盡量貼近高速切換晶片擺放，由電容在第一時間就近提供瞬間的大電流需求。': 'Position decoupling capacitors as close as possible to fast-switching silicon so they immediately supply transient current surges locally.',

    /* Buy-side Verdict Summary headings */
    'A｜題材純、股價還沒反映': 'A | Pure Play, Not Yet Priced In',
    'B｜題材是真的、股價已反映': 'B | Real Exposure, Priced In',
    'C｜題材占比小，看本業': 'C | Small HVDC Share, Core Business Drives Stock',
    'D｜不是核心族群': 'D | Non-Core / Unverified',
    'U｜未上市：當訊號看': 'U | Unlisted: Track as Signal',
    '判斷 A｜題材純、股價還沒反映：0 家': 'Verdict A | Pure Play, Not Yet Priced In: 0 Companies',
    '題材是真的、股價已反映': 'Real Exposure, Priced In',
    '題材占比小，看本業': 'Small HVDC Share, Core Business Drives Stock',
    '不是核心族群': 'Non-Core / Unverified',
    '未上市：當訊號看': 'Unlisted: Track as Signal',

    /* Chain segment titles */
    '電源系統整合：Power Rack／Sidecar／Power Shelf／PSU': 'Power System Integrators: Power Rack / Sidecar / Power Shelf / PSU',
    'BBU／超級電容／機架級儲能': 'BBU, Supercapacitors & Rack-Level Storage',
    '功率半導體與電源 IC：SiC／GaN／MOSFET／DrMOS／PMIC': 'Power Semiconductors & Power ICs: SiC / GaN / MOSFET / DrMOS / PMIC',
    '保護元件與直流斷路：SSCB／e-Fuse／熔絲／接觸器／TVS': 'DC Protection & Circuit Breakers: SSCB / e-Fuse / Fuses / Contactors / TVS',
    '電容與被動元件': 'Capacitors & Passive Components',
    '連接器／線束／Busbar／Power Whip': 'Connectors, Harnesses, Busbars & Power Whips',
    '磁性元件／電感／板載電源（IBC、VRM、VPD）': 'Magnetics, Inductors & On-Board Power (IBC, VRM, VPD)',
    'SST 固態變壓器／整流／灰區電力電子': 'Solid-State Transformers (SST), Rectifiers & Gray-Space Power Electronics',
    '變壓器／重電／配電（Grid → 變電）': 'Transformers, Heavy Electrical & Distribution (Grid → Substation)',
    '現場電源／燃料電池／Time-to-Power': 'On-Site Power, Fuel Cells & Time-to-Power',
    '液冷與機構（HVDC 相鄰）': 'Liquid Cooling & Mechanical (HVDC-Adjacent)',
    'ODM／機櫃整合與測試': 'ODM Rack Integration & Power Testing',

    /* Risk section card headers */
    '① 安規是硬約束，不是工程進度': '① Safety Codes Are a Hard Gate, Not Just Engineering',
    '② 2026 量體極小，估值已反映 2027～28': '② Tiny 2026 Volumes, Yet Valuations Already Price In 2027–28',
    '③「option 而非標配」的定價風險': '③ Pricing Risk of "Optional" Rather Than Standard Spec',
    '④ 雙標準並存拉長料號': '④ Dual Standards Fragment SKUs & Dilute Margins',
    '⑤ 真正的瓶頸可能是變壓器與併網': '⑤ The Real Bottleneck May Be Transformers & Grid Queues',
    '⑥ 客戶垂直整合與供應商分散': '⑥ Customer Vertical Integration & Multi-Sourcing',
    '選配可以被客戶延後': 'Options Can Be Deferred by Customers',
    '最大威脅是客戶，不是同業': 'Biggest Threat: Customers, Not Peers',

    /* BS drawer sub-headers */
    '題材純度': 'Theme Purity',
    '財報體檢': 'Financial Health Check',
    '股價已經反映什麼': "What's Priced In",
    '跟賣方不同的地方': 'Where We Differ from Sell-Side',
    '催化劑與時間': 'Catalysts & Timeline',
    '什麼情況會改判': 'What Would Change the Verdict',
    '要追的數字': 'Metrics to Track',
    '券商目標價': 'Broker Target Prices',
    '對台股的啟示': 'Implications for Taiwan Stocks',
    '我的判斷': 'Verdict',
    '未上市': 'Unlisted'
  };

  /* ===== 4. Comprehensive Domain Dictionary for Dense Data Tables, Broker Notes & BS Memos ===== */
  const DICT_PAIRS = [
    /* Multi-clause financial & research boilerplate */
    ['原始報告未能回查', 'original report unavailable for verification'],
    ['未核對原文', 'unverified against primary source'],
    ['第三方整理，未核對原文', 'third-party summary, unverified'],
    ['不是投資建議', 'not investment advice'],
    ['非投資建議', 'not investment advice'],
    ['這是研究觀點，不是買賣建議', 'Research view only—not a buy/sell recommendation'],
    ['沒有股票可買', 'not publicly traded'],
    ['沒有單獨揭露', 'not separately disclosed'],
    ['沒有單獨數字', 'no standalone figure'],
    ['沒有拆', 'not broken out'],
    ['沒有拆分', 'not broken out'],
    ['沒有給數字', 'no figure disclosed'],
    ['沒有揭露', 'not disclosed'],
    ['沒有量化', 'not quantified'],
    ['沒有量產時程與客戶', 'no mass-production timeline or named customers'],
    ['沒有量產日期與占比', 'no MP date or revenue share'],
    ['沒有產品營收', 'no product revenue yet'],
    ['查不到 800V 產品、送樣或客戶的一手紀錄', 'no primary record of 800V products, sampling, or customers'],
    ['查不到 800V 產品、送樣或客戶紀錄', 'no record of 800V products, sampling, or customers'],
    ['查不到 800V 產品或客戶紀錄', 'no record of 800V products or customers'],
    ['查不到客戶與出貨時程', 'no confirmed customers or shipment timeline'],
    ['查不到一手紀錄', 'no primary record found'],
    ['查不到紀錄', 'no record found'],
    ['查不到', 'no record of '],
    ['只出現在受惠名單', 'only listed on beneficiary screens'],
    ['不是對本業的評價', 'not a judgment on core business'],
    ['只說它不屬於 800V 族群', 'only indicates it is outside the 800V group'],
    ['股價已經反映什麼', "What's Priced In"],
    ['什麼情況會改判', 'What Would Change the Verdict'],
    ['跟賣方不同的地方', 'Where We Differ from Sell-Side'],
    ['對台股的啟示', 'Implications for Taiwan Stocks'],
    ['催化劑與時間', 'Catalysts & Timeline'],
    ['券商目標價', 'Broker Target Prices'],
    ['財報體檢', 'Financial Health Check'],
    ['題材純度', 'Theme Purity'],
    ['要追的數字', 'Metrics to Track'],
    ['週報或投組表', 'weekly note or portfolio table'],
    ['好消息多已在價格裡', 'much of the good news is already priced in'],
    ['參考名單不代表拿到專案', 'reference list does not guarantee design wins'],
    ['參考名單不代表已拿到專案', 'reference list does not guarantee design wins'],
    ['股價由本業決定', 'stock driven by core business'],
    ['股價看本業', 'driven by core business'],
    ['股價由別的事決定', 'driven by non-800V factors'],
    ['有產品、有時程、有客戶', 'has products, timeline, and customers'],
    ['本益比在區間高檔', 'P/E at top of historical range'],
    ['本益比都在自己區間的高檔', 'P/E at top of historical range'],
    ['股價已接近券商目標價', 'share price near broker target'],
    ['股價已反映', 'priced in'],
    ['股價還沒反映', 'not yet priced in'],
    ['題材是真的', 'real exposure'],
    ['題材純', 'pure play'],
    ['題材占比小', 'small theme share'],
    ['看本業', 'core business driven'],
    ['不在 800V 供電路徑上', 'not in the 800V power path'],
    ['跟 800V 是間接關係', 'indirectly linked to 800V'],
    ['跟 800V 直流是間接關係', 'indirectly linked to 800V DC'],
    ['跟 800V 沒有直接關係', 'no direct link to 800V'],
    ['與 800V 無關', 'unrelated to 800V'],

    /* Companies (Taiwan & Global) */
    ['台達電', 'Delta Electronics'], ['台達', 'Delta'],
    ['光寶科', 'Lite-On'], ['光寶', 'Lite-On'],
    ['貿聯-KY', 'BizLink'], ['貿聯', 'BizLink'],
    ['華城', 'Fortune Electric'], ['中興電', 'CHEM'], ['士電', 'Shihlin Electric'],
    ['亞力', 'Allis Electric'], ['東元', 'TECO'], ['大同', 'Tatung'],
    ['高力', 'Kaori'], ['康舒', 'AcBel'], ['安葆', 'Anbao'],
    ['順達', 'Simplo'], ['新盛力', 'STL Tech'], ['新普', 'Simplo Parent'],
    ['系統電', 'Sysgration'], ['旭隼', 'Voltronic'], ['群電', 'Chicony Power'], ['全漢', 'FSP'],
    ['松川精密', 'Song Chuan'], ['松川', 'Song Chuan'], ['德微', 'Eris Tech'], ['達爾', 'Diodes Inc.'],
    ['金山電', 'Goldstone'], ['禾伸堂', 'Holy Stone'], ['信昌電', 'Prosperity Dielectrics'],
    ['國巨', 'Yageo'], ['華新科', 'Walsin Tech'], ['立隆電', 'Lelon'], ['凱美', 'Kaimei'],
    ['鈺邦', 'APAQ'], ['華邦電', 'Winbond'], ['愛普', 'AP Memory'], ['力積電', 'PSMC'],
    ['強茂', 'Panjit'], ['富鼎', 'APEC'], ['台半', 'TSC'], ['矽力*-KY', 'Silergy'], ['矽力', 'Silergy'],
    ['嘉晶', 'Episil-Precision'], ['漢磊', 'Episil'], ['力智', 'uPI Semi'], ['廣閎科', 'Inergy'],
    ['順德', 'SDI'], ['同欣電', 'Tong Hsing'], ['偉詮電', 'Weltrend'], ['茂達', 'Anpec'],
    ['大中', 'Sinopower'], ['杰力', 'Excelliance MOS'], ['朋程', 'Actron'], ['尼克森', 'Niko-Sem'],
    ['致新', 'GMT'], ['茂矽', 'Mosel Vitelic'], ['博盛', 'Potens'],
    ['立錡', 'Richtek'], ['聯發科集團', 'MediaTek Group'], ['聯發科', 'MediaTek'],
    ['嘉澤', 'Lotes'], ['佳必琪', 'JPC'], ['良維', 'Longwell'], ['凡甲', 'Alltop'],
    ['宏致', 'Aces'], ['瀚荃', 'Cvilux'], ['信邦', 'Sinbon'], ['健和興', 'K.S. Terminals'],
    ['胡連', 'Hu Lane'], ['艾訊', 'Axiomtek'], ['健策', 'Jentech'], ['廌家', 'Chih-Chia'],
    ['新聿科', 'Shinyu'], ['乾坤', 'Cyntec'], ['恆勁', 'Subtron'],
    ['奇鋐', 'AVC'], ['雙鴻', 'Auras'], ['富世達', 'Fositek'], ['川湖', 'King Slide'], ['勤誠', 'Chenbro'],
    ['鴻海', 'Hon Hai (Foxconn)'], ['鴻騰精密', 'FIT Hon Teng'], ['鴻騰', 'FIT'],
    ['廣達', 'Quanta'], ['緯創', 'Wistron'], ['緯穎', 'Wiwynn'], ['仁寶', 'Compal'],
    ['致茂', 'Chroma'], ['台積電', 'TSMC'], ['日月光', 'ASE'],
    ['台電', 'Taipower'], ['村田', 'Murata'], ['武藏精密', 'Musashi Seimitsu'],
    ['意法半導體', 'STMicro'], ['瑞薩', 'Renesas'], ['三菱重工', 'MHI'], ['金田股份', 'Jintian Copper'],
    ['立訊', 'Luxshare'], ['麥格米特', 'Megmeet'],

    /* Brokers & Research Firms */
    ['摩根士丹利', 'Morgan Stanley'], ['大摩', 'Morgan Stanley'],
    ['摩根大通', 'J.P. Morgan'], ['小摩', 'J.P. Morgan'],
    ['高盛', 'Goldman Sachs'], ['花旗', 'Citi'], ['美銀', 'BofA'], ['瑞銀', 'UBS'],
    ['野村', 'Nomura'], ['麥格理', 'Macquarie'], ['匯豐', 'HSBC'],
    ['國泰證期', 'Cathay Sec.'], ['國泰', 'Cathay'],
    ['富邦', 'Fubon'], ['統一', 'President Sec.'], ['華南', 'Hua Nan'], ['凱基', 'KGI'],
    ['元大', 'Yuanta'], ['中信', 'CTBC'], ['群益', 'Capital Sec.'], ['永豐', 'SinoPac'],
    ['國票', 'IBF'], ['玉山', 'E.SUN'], ['兆豐', 'Mega'], ['元富', 'MasterLink'],
    ['第一金', 'First Sec.'], ['康和', 'Concord'], ['福邦', 'Grand Fortune'], ['宏遠', 'Hon Hai/Horizon Sec.'],
    ['台新', 'Taishin'], ['富果', 'Fugle'], ['鉅亨網', 'Anue'], ['鉅亨', 'Anue'],
    ['理財周刊', 'Money Weekly'], ['準繩財經', 'ZhunSheng'], ['蓋洛普', 'Gallup'],
    ['會議筆記', 'Channel Check Notes'], ['法說整理', 'Earnings Call Notes'], ['法說紀要', 'Earnings Call Notes'],
    ['法說摘要', 'Earnings Call Summary'], ['法說備忘錄', 'Earnings Call Memo'], ['法說', 'earnings call'],
    ['訪談紀要', 'mgmt interview'], ['訪談報告', 'interview note'], ['訪談', 'channel check'],
    ['供應鏈訪查', 'supply-chain check'], ['同業表', 'peer table'], ['個股報告', 'stock report'],
    ['台系投顧', 'Taiwan research'], ['社群整理', 'community summary'],

    /* Power / HVDC / Semiconductor Technical Terms */
    ['固態變壓器', 'Solid-State Transformer (SST)'],
    ['固態斷路器', 'Solid-State Circuit Breaker (SSCB)'],
    ['電磁式變壓器', 'electromagnetic transformer'],
    ['大型電力變壓器', 'large power transformer'],
    ['發電機升壓變壓器', 'generator step-up transformer'],
    ['升壓變壓器', 'step-up transformer'],
    ['電力級變壓器', 'power-class transformer'],
    ['配電變壓器', 'distribution transformer'],
    ['低壓變壓器', 'LV transformer'],
    ['傳統變壓器', 'conventional transformer'],
    ['變壓器', 'transformer'],
    ['不斷電系統', 'UPS'],
    ['直流母線槽', 'DC busway'],
    ['直流匯流排', 'DC busway'],
    ['母線槽', 'busway'],
    ['液冷銅排', 'liquid-cooled busbar'],
    ['機架母線銅排', 'rack busbar'],
    ['銅排', 'busbar'],
    ['匯流排', 'busbar'],
    ['母排', 'busbar'],
    ['交流配電盤', 'AC switchgear'],
    ['直流配電盤', 'DC switchgear'],
    ['配電盤', 'switchgear'],
    ['開關設備', 'switchgear'],
    ['高壓斷路器', 'HV circuit breaker'],
    ['機械斷路器', 'mechanical breaker'],
    ['斷路器', 'circuit breaker'],
    ['斷路保護', 'circuit protection'],
    ['磁吹接觸器', 'magnetic-blowout contactor'],
    ['直流接觸器', 'DC contactor'],
    ['接觸器', 'contactor'],
    ['高壓繼電器', 'HV relay'],
    ['繼電器', 'relay'],
    ['高壓熔絲', 'HV fuse'],
    ['高速熔斷器', 'high-speed fuse'],
    ['熔斷器', 'fuse'],
    ['熔絲', 'fuse'],
    ['電子保險絲', 'e-Fuse'],
    ['保護元件', 'protection components'],
    ['保護二極體', 'protection diode'],
    ['整流二極體', 'rectifier diode'],
    ['二極體', 'diode'],
    ['獨立電源櫃', 'standalone Power Rack'],
    ['集中式電源櫃', 'centralized Power Rack'],
    ['電源側櫃', 'Power Sidecar'],
    ['電源櫃', 'Power Rack'],
    ['電源層架', 'Power Shelf'],
    ['電源擱架', 'Power Shelf'],
    ['電源架', 'Power Shelf'],
    ['電源供應器', 'PSU'],
    ['電源系統整合', 'Power System Integration'],
    ['電源管理 IC', 'PMIC'],
    ['電源 IC', 'Power IC'],
    ['電源測試', 'power testing'],
    ['電源模組', 'power module'],
    ['板載電源', 'on-board power'],
    ['板上電源', 'on-board power'],
    ['垂直供電', 'vertical power delivery (VPD)'],
    ['供電架構', 'power architecture'],
    ['供電路徑', 'power path'],
    ['現場電源', 'on-site power'],
    ['自備電力', 'on-site power'],
    ['備用電力', 'backup power'],
    ['備用發電機', 'backup generator'],
    ['主力電源', 'primary power'],
    ['主力發電', 'primary power'],
    ['過渡電源', 'bridge power'],
    ['電池備援模組', 'BBU module'],
    ['電池備援', 'BBU'],
    ['高壓 BBU', 'HV BBU'],
    ['電池櫃', 'battery rack'],
    ['電芯', 'battery cell'],
    ['超級電容櫃', 'supercapacitor shelf'],
    ['混合式超級電容', 'hybrid supercapacitor'],
    ['超級電容', 'supercapacitor'],
    ['牛角電容', 'snap-in aluminum capacitor'],
    ['諧振電容', 'resonant capacitor'],
    ['固態電容', 'solid capacitor'],
    ['鋁電解電容', 'aluminum electrolytic capacitor'],
    ['薄膜電容', 'film capacitor'],
    ['鉭質電容', 'tantalum capacitor'],
    ['矽電容', 'silicon capacitor'],
    ['被動元件', 'passive components'],
    ['電容', 'capacitor'],
    ['耦合電感', 'coupled inductor'],
    ['功率電感', 'power inductor'],
    ['磁性元件', 'magnetics'],
    ['電感', 'inductor'],
    ['功率半導體', 'power semiconductors'],
    ['寬能隙半導體（3rd Gen Semiconductor）', 'WBG (3rd Gen Semiconductor)'],
    ['寬能隙（3rd Gen Semiconductor）', 'wide-bandgap (3rd Gen Semiconductor)'],
    ['寬能隙半導體', 'WBG semiconductors'],
    ['寬能隙', 'wide-bandgap'],
    ['碳化矽', 'SiC'],
    ['氮化鎵', 'GaN'],
    ['氮化矽基板', 'Si3N4 ceramic substrate'],
    ['陶瓷基板', 'ceramic substrate'],
    ['導線架', 'leadframe'],
    ['載板', 'IC substrate'],
    ['基板', 'substrate'],
    ['矽磊晶', 'Si epi-wafer'],
    ['鍺矽磊晶', 'SiGe epi-wafer'],
    ['磊晶', 'epi-wafer'],
    ['晶圓代工', 'foundry'],
    ['晶圓製造', 'foundry'],
    ['晶圓廠', 'fab'],
    ['封裝廠', 'OSAT'],
    ['封裝級', 'package-level'],
    ['封裝', 'packaging'],
    ['熱插拔控制器', 'hot-swap controller'],
    ['熱插拔元件', 'hot-swap components'],
    ['熱插拔', 'hot-swap'],
    ['板對板連接器', 'board-to-board connector'],
    ['高壓連接器', 'HV connector'],
    ['連接器', 'connector'],
    ['連接線束', 'harnesses & interconnects'],
    ['電源線', 'power cable'],
    ['線束', 'wire harness'],
    ['端子', 'terminal'],
    ['燃料電池', 'fuel cell'],
    ['燃氣渦輪', 'gas turbine'],
    ['燃氣機組', 'gas turbine'],
    ['天然氣管線', 'natural gas pipeline'],
    ['天然氣', 'natural gas'],
    ['熱反應盒', 'hotbox'],
    ['熱交換器', 'heat exchanger'],
    ['汽電共生', 'CHP'],
    ['微電網', 'microgrid'],
    ['表後儲能', 'behind-the-meter ESS'],
    ['表後', 'behind-the-meter'],
    ['儲能電池', 'ESS battery'],
    ['儲能', 'energy storage'],
    ['太陽能', 'solar'],
    ['光伏', 'solar PV'],
    ['液冷板', 'cold plate'],
    ['水冷板', 'cold plate'],
    ['全液冷', 'all-liquid-cooled'],
    ['全水冷', 'all-liquid-cooled'],
    ['液冷', 'liquid cooling'],
    ['散熱', 'thermal management'],
    ['快接頭', 'quick disconnect (UQD)'],
    ['滑軌', 'slide rail'],
    ['導軌', 'slide rail'],
    ['機殼', 'chassis'],
    ['機構件', 'mechanical parts'],
    ['機構', 'mechanical'],
    ['整櫃組裝', 'rack integration'],
    ['整櫃', 'full-rack'],
    ['運算櫃', 'compute rack'],
    ['運算托盤', 'compute tray'],
    ['機櫃列', 'rack row'],
    ['機櫃級', 'rack-level'],
    ['機櫃內', 'in-rack'],
    ['機櫃', 'rack'],
    ['托盤', 'tray'],
    ['主機板', 'motherboard'],
    ['主板', 'motherboard'],
    ['AI 伺服器', 'AI server'],
    ['伺服器', 'server'],
    ['AI 資料中心', 'AI data center'],
    ['資料中心', 'data center'],
    ['四大雲端業者', 'top-4 hyperscalers'],
    ['四大雲端', 'top-4 CSPs'],
    ['雲端業者', 'hyperscaler'],
    ['雲端客戶', 'cloud customer'],
    ['終端客戶', 'end customer'],
    ['中壓交流', 'MV AC'],
    ['三相交流', '3-phase AC'],
    ['高壓直流', 'HVDC'],
    ['原生 800V 直流', 'native 800V DC'],
    ['800V 直流', '800V DC'],
    ['交流電', 'AC'], ['直流電', 'DC'],
    ['交流', 'AC'], ['直流', 'DC'],
    ['中壓', 'MV'], ['高壓', 'HV'], ['低壓', 'LV'], ['中低壓', 'LV/MV'],
    ['對地電壓', 'voltage to ground'],
    ['對地', 'to ground'],
    ['極間', 'pole-to-pole'],
    ['單極', 'unipolar'],
    ['過零點', 'zero-crossing'],
    ['滅弧', 'arc quenching'],
    ['弧閃', 'arc-flash'],
    ['電弧', 'electric arc'],
    ['浮地', 'floating ground'],
    ['耐壓', 'voltage rating'],
    ['整流器', 'rectifier'],
    ['整流', 'rectification'],
    ['逆變器', 'inverter'],
    ['轉換器', 'converter'],
    ['降壓', 'step-down'],
    ['冗餘', 'redundancy'],
    ['備援', 'redundancy'],
    ['線規', 'wire gauge'],
    ['線徑', 'wire gauge'],
    ['線損', 'line loss'],
    ['導體熱損', 'conductor heat loss'],
    ['熱損耗', 'heat loss'],
    ['效率', 'efficiency'],
    ['功率密度', 'power density'],
    ['功率', 'power'],
    ['電流', 'current'],
    ['電壓', 'voltage'],
    ['安培', 'A'],
    ['抽載尖峰', 'load spike'],
    ['安規認證', 'safety certification'],
    ['安規', 'safety codes'],
    ['認證', 'qualification'],
    ['驗證平台', 'validation platform'],
    ['驗證', 'validation'],
    ['測試設備', 'test equipment'],
    ['測試', 'testing'],
    ['送樣', 'sampling'],
    ['試點', 'pilot'],
    ['試產線', 'pilot line'],
    ['小量出貨', 'initial shipments'],
    ['大量出貨', 'volume shipments'],
    ['開始出貨', 'begins shipping'],
    ['開始交貨', 'begins delivery'],
    ['出貨時程', 'shipment timeline'],
    ['出貨', 'shipments'],
    ['放量', 'volume ramp'],
    ['量產', 'mass production'],
    ['投產', 'production start'],
    ['擴產', 'capacity expansion'],
    ['產能滿載', 'full utilization'],
    ['產能', 'capacity'],
    ['稼動率', 'utilization'],
    ['良率', 'yield'],
    ['交期', 'lead time'],
    ['缺料', 'component shortage'],
    ['缺貨', 'shortage'],
    ['缺口', 'deficit'],
    ['瓶頸', 'bottleneck'],
    ['遞延', 'deferred'],
    ['延後', 'delayed'],
    ['暫緩', 'paused'],
    ['白皮書', 'whitepaper'],
    ['參考設計', 'reference design'],
    ['參考架構', 'reference architecture'],
    ['參考名單', 'reference list'],
    ['官方名單', 'official list'],
    ['受惠名單', 'beneficiary list'],
    ['受惠股', 'beneficiary'],
    ['受惠', 'benefits'],
    ['名單', 'list'],
    ['灰區', 'Gray Space'],
    ['白區', 'White Space'],
    ['重電', 'heavy electrical'],
    ['配電', 'power distribution'],
    ['併網', 'grid interconnection'],
    ['接電', 'grid connection'],
    ['用電', 'power demand'],
    ['電價', 'electricity tariff'],
    ['標案', 'tenders'],
    ['機電統包', 'MEP turnkey'],
    ['光通訊', 'optical comms'],
    ['光模組', 'optical transceiver'],
    ['電動車', 'EV'],
    ['車用', 'automotive'],
    ['工業用', 'industrial'],
    ['筆電電池', 'NB battery'],
    ['記憶體', 'memory'],
    ['面板', 'display'],
    ['風扇馬達控制 IC', 'fan motor driver IC'],
    ['風扇驅動 IC', 'fan driver IC'],
    ['風扇', 'fan'],
    ['晶片', 'chip'],
    ['零件', 'component'],
    ['零組件', 'components'],
    ['系統件', 'system components'],
    ['產品線', 'product line'],
    ['產品組合', 'portfolio'],
    ['產品', 'product'],
    ['方案', 'solution'],
    ['架構', 'architecture'],
    ['規格升級', 'spec upgrade'],
    ['規格', 'spec'],
    ['世代', 'gen'],
    ['路線圖', 'roadmap'],
    ['路線', 'track'],
    ['過渡期', 'transition'],
    ['終極版', 'endgame'],
    ['終態', 'endgame'],
    ['標配', 'standard'],
    ['選配', 'optional'],
    ['必備件', 'mandatory'],
    ['必備', 'mandatory'],
    ['合作意向書', 'MOU'],
    ['併購', 'acquisition'],
    ['收購', 'acquired'],
    ['併入', 'acquired'],
    ['分拆', 'spin-off'],
    ['獨立上市', 'IPO spin-off'],
    ['去中化轉單', 'China+1 order shift'],
    ['轉單', 'order shift'],
    ['在手訂單', 'order backlog'],
    ['在手', 'backlog'],
    ['訂單能見度', 'order visibility'],
    ['能見度', 'visibility'],
    ['新接單', 'new orders'],
    ['訂單', 'orders'],
    ['專案', 'projects'],
    ['客戶', 'customers'],
    ['供應商', 'suppliers'],
    ['供應鏈', 'supply chain'],
    ['主要供應商', 'primary supplier'],
    ['第二供應商', 'second source'],
    ['同業', 'peers'],
    ['龍頭', 'leader'],
    ['三強', 'top-3'],
    ['三雄', 'top-3'],
    ['雙寡頭', 'duopoly'],
    ['市占率', 'market share'],
    ['市占', 'share'],
    ['市佔', 'share'],
    ['份額', 'share'],
    ['滲透率', 'penetration'],
    ['搭載率', 'attach rate'],
    ['比重', 'share'],
    ['占比', 'share'],
    ['占營收', 'of revenue'],
    ['占總營收', 'of total revenue'],

    /* Financial & Valuation Terms */
    ['目標價中位數', 'median target price'],
    ['平均目標價', 'avg target price'],
    ['目標價', 'TP'],
    ['首次評等', 'initiated'],
    ['維持中立', 'Maintains Neutral'],
    ['評等', 'Rating'],
    ['強力買進', 'Strong Buy'],
    ['買進', 'Buy'],
    ['增加持股', 'Overweight'],
    ['優於大盤', 'Outperform'],
    ['區間操作', 'Trading Buy'],
    ['中立', 'Neutral'],
    ['持有', 'Hold'],
    ['劣於大盤', 'Underperform'],
    ['賣出', 'Sell'],
    ['未評等', 'NR'],
    ['維持', 'Maintained'],
    ['上調', 'raised'],
    ['調升', 'raised'],
    ['上修', 'revised up'],
    ['下調', 'cut'],
    ['調降', 'cut'],
    ['下修', 'revised down'],
    ['重挫', 'plunged'],
    ['回落', 'pulled back'],
    ['腰斬', 'halved'],
    ['翻倍', 'doubled'],
    ['預估本益比', 'fwd P/E'],
    ['本益比', 'P/E'],
    ['股價淨值比', 'P/B'],
    ['淨值比', 'P/B'],
    ['淨值', 'book value'],
    ['殖利率', 'dividend yield'],
    ['毛利率', 'GM'],
    ['營益率', 'OPM'],
    ['營業利益率', 'OPM'],
    ['營業利益', 'operating income'],
    ['營業虧損', 'operating loss'],
    ['淨利率', 'net margin'],
    ['稅前獲利', 'pre-tax profit'],
    ['業外', 'non-operating'],
    ['扣非淨利', 'non-GAAP net income'],
    ['歸母淨利', 'net income to parent'],
    ['淨利', 'net income'],
    ['淨損', 'net loss'],
    ['虧損', 'loss'],
    ['獲利', 'earnings'],
    ['每股盈餘', 'EPS'],
    ['自由現金流', 'FCF'],
    ['營業現金流', 'operating cash flow'],
    ['淨現金', 'net cash'],
    ['資本支出', 'CapEx'],
    ['企業價值', 'EV'],
    ['市值', 'market cap'],
    ['月營收', 'monthly rev'],
    ['合併營收', 'consolidated rev'],
    ['年營收', 'annual rev'],
    ['營收', 'rev'],
    ['財測', 'guidance'],
    ['財報', 'financials'],
    ['存貨天數', 'DIO'],
    ['存貨', 'inventory'],
    ['借款', 'debt'],
    ['漲價循環', 'pricing upcycle'],
    ['漲價', 'price hike'],
    ['定價權', 'pricing power'],
    ['單價', 'ASP'],
    ['內容價值', 'content value'],
    ['價值量', 'dollar content'],
    ['市場規模', 'TAM'],
    ['達成率', 'achievement rate'],
    ['低於預期', 'below expectations'],
    ['高於預期', 'above expectations'],
    ['優於預期', 'beat'],
    ['符合預期', 'in line'],
    ['創同期新高', 'record for period'],
    ['創單季新高', 'quarterly record'],
    ['創高', 'record high'],
    ['轉正', 'turned positive'],
    ['轉盈', 'turned profitable'],
    ['衰退', 'declined'],
    ['下滑', 'declined'],
    ['成長', 'growth'],
    ['收盤', 'close'],
    ['現價', 'current price'],
    ['股價', 'stock'],
    ['高點', 'high'],
    ['低點', 'low'],
    ['中位數', 'median'],
    ['百分位', 'pct'],
    ['高檔', 'high end'],
    ['低檔', 'low end'],
    ['區間', 'range'],
    ['中段', 'mid-range'],
    ['除權後', 'post-split'],
    ['有機成長', 'organic growth'],
    ['年增率', 'YoY growth'],
    ['年增', 'YoY +'],
    ['年減', 'YoY -'],
    ['季增', 'QoQ +'],
    ['季減', 'QoQ -'],
    ['累計漲', 'cumulative +'],
    ['累計虧損', 'accumulated loss'],
    ['累計', 'cumulative'],
    ['個百分點', ' pp'],
    ['管理層', 'management'],
    ['執行長', 'CEO'],
    ['賣方', 'sell-side'],
    ['買方', 'buy-side'],
    ['分析師', 'analysts'],
    ['券商', 'brokers'],
    ['新聞稿', 'press release'],
    ['媒體報導', 'media report'],
    ['報告', 'report'],
    ['來源', 'Source'],
    ['口徑', 'methodology'],
    ['推論', 'inferred'],
    ['自算', 'est.'],
    ['預估', 'est.'],
    ['估計值', 'estimate'],
    ['估', 'est. '],

    /* Time & Connectors */
    ['近五年第', '5Y '],
    ['近五年', '5Y'],
    ['上市以來第', 'since-IPO '],
    ['有資料以來的第', 'historical '],
    ['過去 12 個月', 'TTM'],
    ['近 12 個月', 'TTM'],
    ['近四季', 'TTM'],
    ['近 75 天', 'past 75d'],
    ['近 100 天', 'past 100d'],
    ['今年以來', 'YTD'],
    ['近一年', 'past 1Y'],
    ['一年前', '1Y ago'],
    ['前四季', 'prior 4Q'],
    ['前次', 'prior '],
    ['最近一季', 'latest quarter'],
    ['上半年', '1H'],
    ['下半年', '2H'],
    ['第一季', 'Q1'],
    ['第二季', 'Q2'],
    ['第三季', 'Q3'],
    ['第四季', 'Q4'],
    ['本年度', 'this FY'],
    ['上年度', 'prior FY'],
    ['年底', 'year-end'],
    ['今年', 'this year'],
    ['明年', 'next year'],
    ['今明兩年', 'this & next year'],
    ['去年', 'last year'],
    ['月底', 'month-end'],
    ['上旬公布', 'early-month release'],
    ['下旬', 'late '],
    ['每月', 'monthly'],
    ['每季', 'quarterly'],
    ['每年', 'annually'],
    ['台灣', 'Taiwan'], ['台股', 'TW stocks'], ['台系', 'Taiwanese'],
    ['美國', 'US'], ['美洲區', 'Americas'], ['北美', 'North America'],
    ['歐美', 'US/EU'], ['歐亞', 'EU/Asia'], ['歐洲', 'Europe'],
    ['日系', 'Japanese'], ['日本', 'Japan'], ['中國廠', 'Chinese makers'], ['中國', 'China'],
    ['馬來西亞', 'Malaysia'], ['泰國', 'Thailand'], ['德州', 'Texas'], ['高雄', 'Kaohsiung'],
    ['桃園以北', 'north of Taoyuan'], ['中南部', 'central/southern TW'], ['全球', 'global'],
    ['美 ', 'US '], ['日 ', 'JP '], ['德 ', 'DE '], ['法 ', 'FR '], ['瑞 ', 'CH '], ['韓 ', 'KR '], ['港 ', 'HK '], ['滬 ', 'SH '],
    ['列 A', 'Rated A'], ['列 B', 'Rated B'], ['列 C', 'Rated C'], ['列 D', 'Rated D'], ['改 D', 'moved to D'],
    ['所以列', 'hence rated'],
    ['因此', 'thus'], ['但是', 'but'], ['但', 'but '], ['不過', 'however '],
    ['因為', 'because '], ['主因', 'mainly due to '], ['其中', 'of which '],
    ['同時', 'while '], ['另外', 'also '], ['此外', 'moreover '], ['然而', 'however '],
    ['已經', 'already '], ['已經是', 'is already '], ['已是', 'is already '],
    ['尚未', 'not yet '], ['還沒', 'not yet '], ['還在', 'still '], ['仍是', 'still '], ['仍然', 'still '],
    ['只有', 'only '], ['只是', 'only '], ['最多', 'up to '], ['至少', 'at least '],
    ['超過', '>'], ['逾', '>'], ['以上', '+'], ['以下', ' or below'], ['約', '~'], ['近', '~'],
    ['不是', 'not '], ['沒有', 'no '], ['無法', 'cannot '], ['必須', 'must '],
    ['最快', 'earliest '], ['預計', 'expected '], ['預期', 'expected '], ['目標', 'target '],
    ['合計', 'total '], ['總值', 'total value '], ['總計', 'total '], ['平均', 'avg '],
    ['最高', 'up to '], ['最低', 'min '], ['全部', 'all '], ['部分', 'some '],
    ['主要來自', 'mainly from '], ['來自', 'from '], ['靠的是', 'driven by '], ['靠', 'via '],
    ['對應', 'for '], ['用於', 'used in '], ['用在', 'used in '], ['切入', 'entered '], ['打進', 'won into '],
    ['納入', 'included in '], ['入列', 'listed in '], ['點名', 'named '], ['列名', 'listed '],
    ['發表', 'announced '], ['宣布', 'announced '], ['展出', 'showcased '], ['推出', 'launched '],
    ['開始', 'starts '], ['完成', 'completed '], ['通過', 'passed '], ['取得', 'obtained '],
    ['成為', 'becomes '], ['變成', 'becomes '], ['取代', 'replaces '], ['保留', 'retains '],
    ['帶動', 'drives '], ['推升', 'lifts '], ['壓縮', 'compresses '], ['稀釋', 'dilutes '],
    ['稀釋效果', 'dilution effect'], ['影響', 'impact'], ['風險', 'risk'], ['門檻', 'hurdle'],
    ['問題', 'issue'], ['原因', 'reason'], ['理由', 'reason'], ['重點', 'key point'],
    ['結論', 'conclusion'], ['說法', 'commentary'], ['觀點', 'view'], ['爭議', 'debate'],
    ['分歧', 'divergence'], ['比較', 'comparison'], ['對照', 'comparison'], ['拆解', 'teardown'],
    ['指標', 'indicator'], ['訊號', 'signal'], ['基準', 'baseline'], ['空間', 'room'],
    ['程度', 'degree'], ['速度', 'speed'], ['成本', 'cost'], ['價格', 'price'], ['報價', 'pricing'],
    ['規模', 'scale'], ['量級', 'scale'], ['結構', 'structure'], ['趨勢', 'trend'],
    ['時程', 'timeline'], ['進度', 'progress'], ['階段', 'phase'], ['細節', 'details'],
    ['實數', 'hard numbers'], ['數字', 'figures'], ['數據', 'data'], ['單位', 'Unit'],
    ['比現價高', 'above current price by'], ['比現價低', 'below current price by'],
    ['離分析師', 'from analyst'], ['只差', 'only'], ['只剩', 'only'],
    ['往下', 'downside'], ['往上', 'upside'],
    ['本業', 'core business'], ['集團', 'group'], ['子公司', 'subsidiary'], ['母公司', 'parent'],
    ['公司', 'company'], ['廠商', 'makers'], ['大廠', 'major maker'], ['新創', 'startups'],
    ['電源', 'power'], ['電力', 'power'], ['需求', 'demand'], ['園區', 'campus'], ['傳統', 'legacy'],
    ['大型', 'large'], ['客製品', 'custom units'], ['客製', 'custom'], ['最完整', 'most complete'],
    ['物理極限', 'physical limit'], ['電路板', 'PCB'], ['突破', 'surpasses'], ['需要', 'requires'],
    ['同樣', 'same'], ['目前', 'currently'], ['現在', 'currently'], ['未來', 'future'], ['初期', 'initial'],
    ['早期', 'early'], ['短期', 'near-term'], ['長期', 'long-term'], ['整體', 'overall'], ['主要', 'main'],
    ['核心', 'core'], ['關鍵', 'key'], ['唯一', 'only'], ['最大', 'largest'], ['最高', 'highest'],
    ['最快', 'earliest'], ['最新', 'latest'], ['首次', 'first'], ['正式', 'official'], ['實際', 'actual'],
    ['實質', 'material'], ['顯著', 'meaningful'], ['明顯', 'notable'], ['有限', 'limited'], ['極低', 'minimal'],
    ['完整', 'complete'], ['全面', 'full'], ['獨立', 'standalone'], ['集中', 'centralized'], ['模組化', 'modular'],
    ['高毛利', 'high-margin'], ['低毛利', 'low-margin'], ['高功率', 'high-power'], ['大電流', 'high-current'],
    ['高階', 'high-end'], ['中階', 'mid-range'], ['新一代', 'next-gen'], ['現行', 'current-gen'], ['既有', 'existing'],
    ['原本', 'originally'], ['原定', 'originally slated'], ['原估', 'previously est.'], ['另外', 'additionally'],
    ['加上', 'plus'], ['包含', 'including'], ['不含', 'excluding'], ['分別', 'respectively'], ['各自', 'each'],
    ['合作開發', 'co-developing'], ['合作', 'partnering'], ['整合', 'integration'], ['導入', 'adopting'],
    ['部署', 'deployment'], ['升級', 'upgrade'], ['切換', 'transition'], ['取代', 'replaces'], ['延長', 'extends'],
    ['縮短', 'shortens'], ['減少', 'reduces'], ['增加', 'increases'], ['提升', 'lifts'], ['提高', 'raises'],
    ['降低', 'lowers'], ['下降', 'falls'], ['拉長', 'extends'], ['惡化', 'worsening'], ['承壓', 'under pressure'],
    ['受阻', 'blocked'], ['取消', 'canceled'], ['召回', 'recalled'], ['恢復', 'recovered'], ['轉往', 'shifting to'],
    ['台股', 'TW'], ['美股', 'US'], ['個股', 'stock'], ['族群', 'sector'],
    ['家', 'cos.'], ['則', 'items'], ['檔', 'stocks'], ['顆', 'units'], ['座', 'racks'],
    ['台', 'units'], ['條', 'lines'], ['層', 'layers'], ['週', 'wks'], ['個月', 'mos'],
    ['天', 'days'], ['倍', 'x']
  ];

  /* Sort dictionary longest-first once at load */
  const SORTED_DICT = DICT_PAIRS.slice().sort((a, b) => b[0].length - a[0].length);

  /* Cleanly translate Chinese numbers + currency/time patterns before dictionary substitution */
  function translateZhToEn(raw){
    if (!raw || !CJK_RE.test(raw)) return raw;
    const trimmed = raw.trim();
    if (EXACT_TEXT[trimmed]) {
      return raw.replace(trimmed, EXACT_TEXT[trimmed]);
    }
    let s = raw;

    /* Numeric currency & scale patterns */
    s = s.replace(/([\d,.]+)\s*[～~-]\s*([\d,.]+)\s*萬美元/g, (_, a, b) => {
      const na = parseFloat(a.replace(/,/g,'')) * 10;
      const nb = parseFloat(b.replace(/,/g,'')) * 10;
      return ` $${na}K–$${nb}K `;
    });
    s = s.replace(/([\d,.]+)\s*萬美元/g, (_, a) => {
      const n = parseFloat(a.replace(/,/g,'')) * 10;
      return ` $${Number.isInteger(n) ? n : n.toFixed(1)}K `;
    });
    s = s.replace(/([\d,.]+)\s*[～~-]\s*([\d,.]+)\s*億美元/g, (_, a, b) => {
      const na = parseFloat(a.replace(/,/g,'')) / 10;
      const nb = parseFloat(b.replace(/,/g,'')) / 10;
      return ` $${na.toFixed(na>=10?0:1)}B–$${nb.toFixed(nb>=10?0:1)}B `;
    });
    s = s.replace(/([\d,.]+)\s*億美元/g, (_, a) => {
      const n = parseFloat(a.replace(/,/g,'')) / 10;
      return ` $${n >= 10 && Number.isInteger(n) ? n : n.toFixed(1)}B `;
    });
    s = s.replace(/([\d,.]+)\s*億歐元/g, (_, a) => ` €${(parseFloat(a.replace(/,/g,''))/10).toFixed(1)}B `);
    s = s.replace(/([\d,.]+)\s*億日圓/g, (_, a) => ` ¥${a}00M `);
    s = s.replace(/([\d,.]+)\s*億人民幣/g, (_, a) => ` RMB ${a}00M `);
    s = s.replace(/([\d,.]+)\s*億元/g, (_, a) => {
      const n = parseFloat(a.replace(/,/g,'')) / 10;
      return ` NT$${n >= 100 ? Math.round(n) : n.toFixed(1)}B `;
    });
    s = s.replace(/([\d,.]+)\s*萬噸/g, (_, a) => ` ${a}0K tons `);
    s = s.replace(/([\d,.]+)\s*萬顆/g, (_, a) => ` ${a}0K units `);
    s = s.replace(/([\d,.]+)\s*美元/g, (_, a) => ` $${a} `);
    s = s.replace(/([\d,.]+)\s*日圓/g, (_, a) => ` ¥${a} `);
    s = s.replace(/([\d,.]+)\s*元/g, (_, a) => ` NT$${a} `);
    s = s.replace(/第\s*(\d+)\s*百分位/g, ' $1th pct ');
    s = s.replace(/(20\d\d)\s*年\s*(\d{1,2})\s*月/g, (_, y, m) => ` ${['','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m]||m} ${y} `);
    s = s.replace(/(20\d\d)\s*年/g, ' $1 ');
    s = s.replace(/(\d+(?:\.\d+)?(?:\s*[～~-]\s*\d+(?:\.\d+)?)?)\s*年/g, ' $1 yrs ');
    s = s.replace(/(\d{1,2})\s*月/g, (_, m) => ` ${['','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m]||('M'+m)} `);
    s = s.replace(/([A-Za-z0-9])\s*倍/g, '$1x ');

    /* Longest-first phrase substitution with clean spacing around ASCII tokens */
    for (let i = 0; i < SORTED_DICT.length; i++) {
      const [zh, en] = SORTED_DICT[i];
      if (s.indexOf(zh) !== -1) {
        const pad = /^[A-Za-z0-9$€¥>~+]/.test(en) ? ' ' + en.trim() + ' ' : en;
        s = s.split(zh).join(pad);
      }
    }

    /* Clean Chinese punctuation & spacing */
    s = s
      .replace(/（/g, ' (').replace(/）/g, ') ')
      .replace(/〔/g, ' [').replace(/〕/g, '] ')
      .replace(/[「『]/g, ' "').replace(/[」』]/g, '" ')
      .replace(/、/g, ', ').replace(/，/g, ', ')
      .replace(/。/g, '. ').replace(/；/g, '; ')
      .replace(/：/g, ': ').replace(/？/g, '? ')
      .replace(/！/g, '! ').replace(/～/g, '–')
      .replace(/／/g, ' / ').replace(/・/g, ' · ')
      .replace(/＝/g, ' = ').replace(/＋/g, ' + ')
      .replace(/　/g, ' ')
      .replace(/(?<=[A-Za-z0-9)%])\s*[的是了在與和及或把將被對由從到向給為而則也都很更再已仍就才卻只]/g, ' ')
      .replace(/[的是了在與和及或把將被對由從到向給為而則也都很更再已仍就才卻只](?=\s*[A-Za-z0-9($])/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([,.;:?!)\]])/g, '$1')
      .replace(/([(\[])\s+/g, '$1')
      .replace(/([<>~])\s+(\d)/g, '$1$2')
      .replace(/\s+x\b/g, 'x')
      .replace(/^\s+|\s+$/g, m => (raw.startsWith(' ') && m === raw.slice(0, m.length) ? ' ' : ''));

    return s;
  }

  /* ===== 5. Interactive Widget Renderers for EN Mode ===== */
  function renderPlabEn(i){
    const txt = document.getElementById('plabTxt');
    const st = PLAB_EN[i];
    if (!txt || !st) return;
    txt.innerHTML =
      `<span class="sk">${st.k}<a class="goto" href="#L${i+1}">Jump to Station ↓</a></span>` +
      `<div class="s3">` +
        `<div><i>What This Layer Does</i>${st.w}</div>` +
        `<div><i>What 800V Changes</i>${st.c}</div>` +
        `<div class="who"><i>Key Players</i>` +
          `<div class="chips"><b>Taiwan</b>${st.tw.map(x => `<span class="twc">${x}</span>`).join('')}</div>` +
          `<div class="chips"><b>Global</b>${st.intl.map(x => `<span>${x}</span>`).join('')}</div>` +
        `</div>` +
      `</div>`;
    if (window.hvdcApplyFilter) window.hvdcApplyFilter();
  }

  function renderVlabEn(){
    const vEl = document.getElementById('vlabV');
    const pBtn = document.querySelector('#vlabP button.on');
    const barTxt = document.getElementById('vlabBarTxt');
    const noteEl = document.getElementById('vlabNote');
    if (!vEl || !barTxt || !noteEl) return;
    const V = +vEl.value || 54;
    const P = pBtn ? (+pBtn.dataset.p || 600) : 600;
    const I = P * 1000 / V;
    const I54 = P * 1000 / 54;
    const cu = (I / I54) * 100;
    const loss = Math.pow(I / I54, 2) * 100;
    const fmt = n => n >= 1000
      ? n.toLocaleString('en-US', { maximumFractionDigits: 0 })
      : n.toLocaleString('en-US', { maximumFractionDigits: 1 });

    barTxt.textContent = `Busbar Cross-Section ≈ ${fmt(cu)}% (vs. 54V)`;
    let note = '';
    if (V <= 60) {
      note = `At ${V}V, a ${P}kW rack pushes ${fmt(I)}A—${P >= 600
        ? 'busbars become thicker than a human torso and simply cannot fit inside a rack; '
        : 'GB200-era racks can still stack PSUs to cope, but '}push power any higher and 54V hits a hard physical wall.`;
    } else if (V <= 450) {
      note = `±400V (symmetric split-rail, 800V pole-to-pole) is the OCP Mt. Diablo path led by Google, Meta, and Microsoft: lower voltage-to-ground allows mature silicon and 380V DC ecosystems while cutting current to 1/${fmt(V/54)} of 54V.`;
    } else {
      note = `800V is NVIDIA’s flagship architecture: current falls to 1/${fmt(V/54)} of 54V and resistive loss drops to ${fmt(loss)}%, letting one power infrastructure scale from 100kW to 1MW+. The trade-off: 1,200V SiC devices, solid-state breakers, and new safety codes.`;
    }
    noteEl.textContent = note;
  }

  function renderVladEn(idx){
    const txt = document.getElementById('vladTxt');
    if (txt && VLAD_EN[idx] != null) txt.innerHTML = VLAD_EN[idx];
    const barTexts = document.querySelectorAll('#vladBars .vb text:first-of-type');
    barTexts.forEach((t, i) => {
      if (VLAD_LABS_EN[i] && t.firstChild) {
        if (!origText.has(t.firstChild)) origText.set(t.firstChild, t.firstChild.nodeValue);
        t.firstChild.nodeValue = VLAD_LABS_EN[i];
      }
    });
  }

  /* ===== 6. DOM Walker (Apply EN / Restore ZH) ===== */
  function translateAttrs(el){
    const attrs = ['title', 'aria-label', 'placeholder', 'data-label'];
    for (const a of attrs) {
      if (!el.hasAttribute(a)) continue;
      const val = el.getAttribute(a);
      if (!val || !CJK_RE.test(val)) continue;
      let rec = origAttrs.get(el);
      if (!rec) { rec = {}; origAttrs.set(el, rec); }
      if (!(a in rec)) rec[a] = val;
      el.setAttribute(a, translateZhToEn(val));
    }
  }

  function restoreAttrs(el){
    const rec = origAttrs.get(el);
    if (!rec) return;
    for (const a in rec) el.setAttribute(a, rec[a]);
  }

  function translateSubtree(root){
    if (!root) return;
    if (root.nodeType === 3) {
      const p = root.parentElement;
      if (p && (SKIP_TAGS.has(p.tagName) || p.closest('#langToggle'))) return;
      const v = root.nodeValue;
      if (v && CJK_RE.test(v)) {
        if (!origText.has(root)) origText.set(root, v);
        root.nodeValue = translateZhToEn(v);
      }
      return;
    }
    if (root.nodeType !== 1) return;
    if (SKIP_TAGS.has(root.tagName) || root.closest('#langToggle,#adminBtn,#adminModal,#accessGate')) return;

    translateAttrs(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeType === 1) {
        if (SKIP_TAGS.has(node.tagName) || node.closest('#langToggle,#adminBtn,#adminModal,#accessGate')) continue;
        translateAttrs(node);
      } else if (node.nodeType === 3) {
        const p = node.parentElement;
        if (!p || SKIP_TAGS.has(p.tagName) || p.closest('#langToggle,#adminBtn,#adminModal,#accessGate')) continue;
        const v = node.nodeValue;
        if (v && CJK_RE.test(v)) {
          if (!origText.has(node)) origText.set(node, v);
          node.nodeValue = translateZhToEn(v);
        }
      }
    }
  }

  function restoreSubtree(root){
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeType === 1) {
        restoreAttrs(node);
      } else if (node.nodeType === 3) {
        if (origText.has(node)) node.nodeValue = origText.get(node);
      }
    }
  }

  function applyEn(){
    isApplying = true;
    try {
      document.documentElement.lang = 'en';
      document.body.dataset.lang = 'en';
      document.title = TITLE_EN;

      /* 1. Exact hero/editorial HTML blocks */
      for (const [sel, enHtml] of EXACT_BLOCKS) {
        const el = document.querySelector(sel);
        if (!el) continue;
        if (!origHtmlMap.has(sel)) origHtmlMap.set(sel, el.innerHTML);
        el.innerHTML = enHtml;
      }

      /* 2. Translate all remaining text nodes & attributes across body */
      translateSubtree(document.body);

      /* 3. Interactive widgets in fluent English */
      renderPlabEn(curStationIdx);
      renderVlabEn();
      renderVladEn(curVladIdx);

      /* 4. Update toggle UI */
      updateToggleUI('en');

      /* 5. Enable MutationObserver for dynamic tooltips, accordions, BS drawers, filter notes */
      startObserver();
    } finally {
      isApplying = false;
    }
  }

  function applyZh(){
    stopObserver();
    isApplying = true;
    try {
      document.documentElement.lang = 'zh-Hant';
      document.body.dataset.lang = 'zh';
      document.title = TITLE_ZH;

      /* 1. Restore cached exact HTML blocks */
      for (const [sel, zhHtml] of origHtmlMap.entries()) {
        const el = document.querySelector(sel);
        if (el) el.innerHTML = zhHtml;
      }

      /* 2. Restore all cached text nodes & attributes */
      restoreSubtree(document.body);

      /* 3. Re-render interactive widgets in original Traditional Chinese */
      if (origGoStation) origGoStation(curStationIdx);
      if (window.hvdcRefreshRoutes) window.hvdcRefreshRoutes();
      const vEl = document.getElementById('vlabV');
      if (vEl) vEl.dispatchEvent(new Event('input', { bubbles: true }));
      const vladBar = document.querySelectorAll('#vladBars .vb')[curVladIdx];
      if (vladBar) vladBar.dispatchEvent(new MouseEvent('click', { bubbles: true }));

      /* 4. Update toggle UI */
      updateToggleUI('zh');
    } finally {
      isApplying = false;
    }
  }

  function updateToggleUI(lang){
    const toggle = document.getElementById('langToggle');
    if (!toggle) return;
    toggle.querySelectorAll('button[data-lang]').forEach(btn => {
      const active = btn.dataset.lang === lang;
      btn.classList.toggle('on', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function startObserver(){
    if (observer) return;
    observer = new MutationObserver(mutations => {
      if (isApplying || currentLang !== 'en') return;
      isApplying = true;
      try {
        for (const m of mutations) {
          if (m.type === 'characterData') {
            translateSubtree(m.target);
          } else if (m.type === 'childList') {
            m.addedNodes.forEach(n => {
              if (n.nodeType === 1 || n.nodeType === 3) translateSubtree(n);
            });
          }
        }
      } finally {
        isApplying = false;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function stopObserver(){
    if (!observer) return;
    observer.disconnect();
    observer = null;
  }

  /* ===== 7. Hook Interactive Widgets ===== */
  const origGoStation = window.hvdcGoStation;
  if (typeof origGoStation === 'function') {
    window.hvdcGoStation = function(i){
      curStationIdx = i;
      origGoStation(i);
      if (currentLang === 'en') {
        isApplying = true;
        try { renderPlabEn(i); } finally { isApplying = false; }
      }
    };
  }
  /* Also listen to clicks on #plabSteps & #plabNodes so curStationIdx stays synced */
  document.addEventListener('click', e => {
    const stepBtns = [...document.querySelectorAll('#plabSteps button')];
    const sb = e.target.closest('#plabSteps button');
    if (sb) {
      const idx = stepBtns.indexOf(sb);
      if (idx >= 0 && idx < 8) curStationIdx = idx;
      else if (idx === 8) curStationIdx = (curStationIdx + 1) % 8;
      if (currentLang === 'en') {
        setTimeout(() => { isApplying = true; try { renderPlabEn(curStationIdx); } finally { isApplying = false; } }, 0);
      }
    }
    const pn = e.target.closest('#plabNodes .pn');
    if (pn) {
      curStationIdx = +pn.dataset.i || 0;
      if (currentLang === 'en') {
        setTimeout(() => { isApplying = true; try { renderPlabEn(curStationIdx); } finally { isApplying = false; } }, 0);
      }
    }
    const vb = e.target.closest('#vladBars .vb');
    if (vb) {
      curVladIdx = +vb.dataset.i || 0;
      if (currentLang === 'en') {
        setTimeout(() => { isApplying = true; try { renderVladEn(curVladIdx); } finally { isApplying = false; } }, 0);
      }
    }
    const vlabBtn = e.target.closest('#vlabP button, #vlabVp button');
    if (vlabBtn && currentLang === 'en') {
      setTimeout(() => { isApplying = true; try { renderVlabEn(); } finally { isApplying = false; } }, 0);
    }
  }, true);

  document.addEventListener('mouseenter', e => {
    const vb = e.target && e.target.closest ? e.target.closest('#vladBars .vb') : null;
    if (vb) {
      curVladIdx = +vb.dataset.i || 0;
      if (currentLang === 'en') {
        setTimeout(() => { isApplying = true; try { renderVladEn(curVladIdx); } finally { isApplying = false; } }, 0);
      }
    }
  }, true);

  const vlabRange = document.getElementById('vlabV');
  if (vlabRange) {
    vlabRange.addEventListener('input', () => {
      if (currentLang === 'en') {
        isApplying = true;
        try { renderVlabEn(); } finally { isApplying = false; }
      }
    });
  }

  /* ===== 8. Public API & Toggle Button Wiring ===== */
  function setLang(lang){
    const target = lang === 'en' ? 'en' : 'zh';
    if (target === currentLang) {
      updateToggleUI(target);
      return;
    }
    currentLang = target;
    try { localStorage.setItem('hvdc_lang', target); } catch (_) {}
    if (target === 'en') applyEn();
    else applyZh();
  }

  window.hvdcSetLang = setLang;
  window.hvdcGetLang = () => currentLang;

  const toggle = document.getElementById('langToggle');
  if (toggle) {
    toggle.addEventListener('click', e => {
      const btn = e.target.closest('button[data-lang]');
      if (!btn) return;
      setLang(btn.dataset.lang);
    });
  }

  /* Respect URL param (?lang=en) or saved preference, defaulting strictly to Traditional Chinese ('zh') */
  try {
    const params = new URLSearchParams(window.location.search);
    const urlLang = params.get('lang');
    const saved = localStorage.getItem('hvdc_lang');
    if (urlLang === 'en' || (!urlLang && saved === 'en')) {
      setLang('en');
    } else {
      updateToggleUI('zh');
    }
  } catch (_) {
    updateToggleUI('zh');
  }
})();

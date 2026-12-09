// User-supplied test tables. Six source columns per row, in image order.
// Keep alternatives, trade designations and coupon notes as printed.
const procedureTestSheets = [
  {file:'24513.png', rows:`UA-1|STICK|6" Sch40|.280"|E6010|Downhill
UA-2|STICK|6" Sch40|.280"|E6010 / E7018|—
UA-3A|TIG/STICK|6" XXS|.864"|ER80S-B6 / E8018-B6|5% Chrome
UA-5|TIG/STICK|6" Sch40|.280"|ER70S-2 / E7018|—
UA-6|TIG/STICK|2" XXS|.436"|ER70S-2 / E7018 / E309|—
UA-8|STICK|2" Sch80|.218"|E6010|—
UA-9T|TIG/STICK|6" XXS|.864"|ER70S-2 / E7018|—
UA-10|TIG/STICK|2" Sch80|.218"|ER70S-2 / E7018|—
UA-11|TIG/STICK|6" Sch80|.432"|ER70S-2 / E7018|—
UA-12|MIG|6" XXS|.864"|ER70S-6|—
UA-12W|MIG|6" Sch80|.432"|ER70S-3 / ER70S-6|—
UA-13|TIG|3/8" Sch10|.065"|—|Manual Fusion
UA-14|TIG|2" Sch10|.109"|—|Manual Fusion
UA-15|TIG|2" Sch80|.218"|ER70S-2|—
UA-16|TIG|1/2" Sch80|.147"|ER70S-2|Small Diameter
UA-17|MIG/FCAW|6" XXS|.864"|ER70S-6 / E71-T1|—
UA-17W|MIG/FCAW|6" Sch80|.432"|ER70S-6 / E71-T1|—
UA-18|STICK|2" Sch160|.344"|E7018|—
UA-18A|TIG|.750 OD|.065"|—|Automatic Orbital
UA-19|STICK|2" Sch160|.344"|E6010 / E7018|—
UA-20|FCAW|6" Sch80|.432"|E71-T1|Backing Ring
UA-21|STICK|2" XXS|.436"|E6010 / E7018|—
UA-22|TIG/STICK|2" XXS|.436"|ER70S-2 / E7018|—
UA-23|STICK|6" XXS|.864"|E6010 / E7018|—
UA-24|STICK|6" Sch120|.562"|E6010 / E7018|—
UA-25|TIG|2" XXS|.436"|ER70S-2|—
UA-26|TIG/STICK|2" Sch160|.344"|ER70S-2 or 3 / E7018|—
UA-27|MIG|6" Sch80|.432"|ER70S-6|Root-Down / Balance-Up
UA-28|STICK|6" Sch80|.432"|E6010 / E7018|—
UA-29|STICK|6" Sch80|.432"|E6010 / E7018|Restricted Access Test
UA-30|MIG/FCAW|6" Sch80|.432"|ER70S-6 / E71-T1|1G Rolled
UA-31B|TIG|6" Sch40|.280"|ER5356|Aluminum Chill Ring
UA-31J|TIG|6" Sch40|.280"|ER5356|Aluminum J-Bevel
UA-32|STICK|6" Sch80|.432"|E6010|—
UA-33|TIG|2" Sch40|.154"|ERNiCrMo-10|Nickel Alloy Test
UA-34|TIG|2" Sch10|.109"|ERNiCrMo-10|Nickel Alloy Test
UA-35|TIG|2" Sch80|.218"|ERNiCrMo-10|Nickel Alloy Test
UA-36|MIG/FCAW|2-3/4" OD|.625"|ER70S-6 / E71-T1|—
UA-37|TIG|6" Sch120|.562"|ER70S-6|Machine Weld`},
  {file:'24514.png', corrections:{'UA-86':'Filler metals corrected by the table contributor, December 9, 2026'}, rows:`UA-38|TIG|2" Sch5|.065"|—|Manual Fusion
UA-39|MIG|6" Sch80|.432"|ER308Si|1G Rolled
UA-41|TIG|2" Sch80|.218"|ER309|Stainless Alloy Test
UA-42|TIG/STICK|2" XXS|.436"|ER309 / E309|Stainless Alloy Test
UA-43|TIG/STICK|6" XXS|.864"|ER309 / E309|Stainless Alloy Test
UA-44|TIG|10" Sch100|.719"|ER309|Narrow Groove Test
UA-45|TIG|2" Sch10|.109"|ER308Si|Stainless Alloy Test
UA-46|STICK|2" Sch160|.344"|E309|Stainless Alloy Test
UA-47|TIG|6" Sch80|.432"|ER70S-6|Machine Weld
UA-48|TIG|10" Sch100|.719"|ER309|Remote Video
UA-50|Brazing|3/4" Tube|.045"|BCuP 2–7|Manual Torch Brazing
UA-51|Brazing|1-1/2" Tube|.060"|BCuP 2–7|Manual Torch Brazing
UA-52|Brazing|1-1/2" Tube|.060"|BCuP 2–7|Brazer Qual Renewal
UA-60|STICK|2-3/4" OD|.625"|E6010 / E7018|
UA-61|TIG/STICK|2-3/4" OD|.625"|ER309 / E309-16|Stainless Alloy Test
UA-62|TIG/STICK|2-3/4" OD|.625"|ER70S-2 / E309-16|—
UA-63|TIG/STICK|2-3/4" OD|.625"|ER70S-2 / E7018|—
UA-64|STICK|2-3/4" OD|.625"|E7018|—
UA-66|TIG|2 3/4" OD|.625"|ERNiCr-3|Nickel Alloy Test
UA-67|GTAW|2-3/4" OD|.625"|ER70S-2|—
UA-68|STICK|2-3/4" OD|.625"|E6010 / E7018|Root-Down / Balance-Up
UA-69|TIG/STICK|2-3/4" OD|.625"|ER70S-2 / E7018|Half Tig / Fill & Cap Stick
UA-70|STICK|Pipe + Plate|.154"|E7018|Structural Fillet
UA-71|MIG|6" Sch80|.432"|ER70S-3 or 6|—
UA-72|MIG|6" Sch80|.432"|ER70S-2 or 3|1G Rolled
UA-73|STICK|6" Sch80|.432"|E6010 / E7018|Flip-Flop
UA-74|TIG|6" Sch10|.134"|ER308L / ER316L|Orbital
UA-75|TIG|6" Sch10|.134"|ER308L / ER316L|Orbital
UA-76|STICK|2" XXS|.436"|E6010 / E7018|Two Coupons (2G & 5G)
UA-77|TIG/STICK|10" Sch160|1.125"|ER70S-2 / E7018|Local Pays Coupon Costs
UA-78|TIG-STICK|2-3/4" OD|.625"|ERNiCr-3|Nickel Alloy Test
UA-79|MIG|6" Sch80|.432"|Er70S-3 or 6|90% Argon / 10% CO2
UA-80|TIG|6" Sch80|.432"|ER70S-6 or ER309|Tip-Tig
UA-81|STICK|2" XXS|.436"|E7010-A1 / E7016-A1|—
UA-85|MIG|2-3/4" OD|.625"|ER70S-6|90% Argon / 10% CO2
UA-86|TIG/STICK|6" Sch80|.432"|ER70S-2 / E7018|1G Rolled
UA-87|STICK|6" Sch40|.28"|E6010 / E7018|2 Coupons (2G & 5G)
UA-91|TIG/STICK|2" XXS|.436"|ER90S-B9 / E9018-B9|9% Chrome
UA-92|TIG|2" Sch40|.154"|ERTi-2|—
UA-93|TIG|4" Sch5|.083"|—|Manual Fusion
UA-94|TIG/STICK|2-3/4" OD|.625"|ER70S-2 / E7018|Restricted Access Test`},
  {file:'24515.png', rows:`UA-99|STICK|6" Sch80|.432"|E6010 / E7018|Two Cupons (2G & 5G)
UA-100|STICK|4" Sch80|.337"|E6010 / E7018|2G Only Test
UA-101|MIG/FCAW|6" XXS|.864"|ER70S-6 / E71-T1|Flip-Flop (2G & 5G)
UA-102|MIG/FCAW|8" Sch40|.322"|ER308LSi / E308LT1|Flip-Flop (2G & 5G)
UA-103|MIG/FCAW|6" Sch80|.432"|ER70S-6 / E71-T1|Two Coupons (2G & 5G)
PE-1|BCW|2"|SDR-11|—|Plastic Fusion Welding
PE-1|BCW|4"|SDR-11|—|Plastic Fusion Welding
PE-1|BCW|6"|SDR-11|—|Plastic Fusion Welding
PE-1|BCW|8"|SDR-11|—|Plastic Fusion Welding
PE-1|BCW|12"|SDR-11|—|Plastic Fusion Welding
SS-1|Solder|1-1/2" Tube|—|ASTM B32 Solder|Solder Test`}
];

// Original planning summaries of UA member test sheets (August 2024, PDF page 3).
// Each entry applies only to the matching catalog coupon. Values in a pass stay together.
const uaTestSettings = {
  'UA-1': {
    qualification:[
      ['Test coupon','6.625 in actual OD; 0.280 in deposited weld metal; no backing'],
      ['Pipe diameter range','2.875 in OD and larger'],
      ['Deposited weld metal thickness','Up to 0.560 in'],
      ['Backing range','With or without backing'],
      ['Filler and progression','F-Number 3; downhill'],
      ['Positions','6G test; the form lists all positions in the qualified range']
    ],
    position:'6G fixed', sequence:'E6010 throughout, downhill', gas:'No external shielding gas (SMAW)',
    settings:[
      ['3/32 in E6010','40–80 A · DCEP'],
      ['1/8 in E6010','75–125 A · DCEP'],
      ['5/32 in E6010','110–170 A · DCEP'],
      ['Welding voltage','No target in the test sheet. Set current on the stick machine; arc length affects running voltage.']
    ]
  },
  'UA-2': {
    position:'6G fixed', progression:'Uphill', sequence:'E6010 root, E7018 fill', gas:'No external shielding gas (SMAW)',
    settings:[
      ['Root · E6010','3/32 in: 40–80 A; 1/8 in: 75–125 A; 5/32 in: 110–170 A. DCEP.'],
      ['Fill · E7018','3/32 in: 65–100 A; 1/8 in: 110–160 A; 5/32 in: 150–220 A. DCEP.'],
      ['Welding voltage','No target in the test sheet.']
    ]
  },
  'UA-79': {
    position:'6G fixed', progression:'Root downhill; remaining passes uphill', sequence:'RMD root, pulsed GMAW for remaining passes', gas:'90% argon / 10% CO₂',
    settings:[
      ['Wire for all passes','0.035 in ER70S-3 or ER70S-6'],
      ['Root · RMD','16–19.7 V and 100–150 in/min wire feed'],
      ['Remaining passes · pulsed GMAW','0.95–1.05 arc-length setting and 140–180 in/min wire feed. The arc-length setting is not volts.'],
      ['Current','No amperage target in the test sheet.']
    ], gap:'3/32–1/8 in'
  },
  'UA-86': {
    position:'1G rolled', progression:'Uphill', sequence:'GTAW root only; SMAW for the remaining passes', gas:'GTAW: 100% argon at 15–35 CFH; SMAW: no external gas',
    settings:[
      ['Root · GTAW / ER70S-2','3/32 in filler; 80–175 A, DCEN'],
      ['Remaining passes · SMAW / E7018','3/32 or 1/8 in electrodes; sheet lists 80–190 A for SMAW without separate size ranges. DCEP.'],
      ['Welding voltage','No target in the test sheet.']
    ], gap:'0–1/8 in'
  }
};

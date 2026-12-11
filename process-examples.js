// Published examples retain the machine program, joint and pass that produced the speed.
const processExamples = (() => {
  const rapid = {gas:'c10',dia:.045,polarity:'DCEP',context:'Power Wave 455 Rapid Arc pulsed program. Horizontal lap, ¼-inch material, ¾-inch CTWD.',
    source:'Lincoln GMAW guide, Rapid Arc, pp. 82–84',url:'https://ch-delivery.lincolnelectric.com/api/public/content/3966f03d7d874608a20d73baf0795626#page=82'};
  const nr = {process:'FCAW-S',product:'Lincoln NR-232',wires:['E71T8','NR232'],dia:5/64,gas:'none',polarity:'DCEN',v:[21.5,22.5],feed:[175],
    context:'Flat/horizontal single-pass fillet, 1-inch CTWD, 20–30° drag.',source:'Lincoln Innershield guide, p. 37',
    url:'https://app.aws.org/mwf/attachments/76/127576/Lincolnself-shieldedoperationalguide.pdf#page=37'};
  const stick = {process:'SMAW',position:'2G',gas:'none',polarity:'DCEP',
    context:'VRTEX 31 simulator. Two-inch XXS pipe, 7/16-inch wall, 3/32-inch root opening, 37½° bevel. Voltage and wire feed unspecified.',
    source:'Lincoln VRTEX 360, PDF p. 35',url:'https://ch-delivery.lincolnelectric.com/api/public/content/a6319d75cef346c8a072aca578ab95a8?v=55643d1f#page=35'};
  const h = {process:'FCAW-G',product:'Hobart FabCO Excel-Arc 71',gas:'c25',dia:.045,polarity:'DCEP',
    context:'AWS D1.8 qualification test, lot F000852301, ¾-inch stickout.',source:'Hobart certificate, Aug 16 2024, PDF p. 2',
    url:'https://www.hobartbrothers.com/wp-content/uploads/hobart-catalog/product-approvals/AWSD1.8-Hobart_FabCO_Excel-Arc_71_3LotsDDesignator_All.pdf#page=2'};
  const chosun={process:'FCAW-G',product:'Chosun CSF-71T',dia:.045,polarity:'DCEP',v:[26],
    context:'Lot F71TA00001193, 20 mm CTWD. The certificate omits wire feed speed.',
    source:'Chosun Vina certificate CSV-2002-090',url:'https://www.washingtonalloy.com/wp-content/uploads/2020/12/csf-71t.pdf'};
  return [
    {...chosun,id:'csfCo2High',gas:'co2',position:'3G',label:'CO₂ · 3G high heat · 8 passes / 4 layers',amps:[220],speed:[4.7]},
    {...chosun,id:'csfCo2Low',gas:'co2',position:'1G',label:'CO₂ · 1G low heat · 14 passes / 8 layers',amps:[210],speed:[10.2]},
    {...chosun,id:'csfMixHigh',gas:'ar75to85',position:'3G',label:'75–85% Ar · 3G high heat · 8 passes / 4 layers',amps:[220],speed:[4.6],url:chosun.url+'#page=2'},
    {...chosun,id:'csfMixLow',gas:'ar75to85',position:'1G',label:'75–85% Ar · 1G low heat · 14 passes / 7 layers',amps:[210],speed:[10.2],url:chosun.url+'#page=2'},
    {...h,id:'excel3g400',label:'3G high heat · 2 passes / 2 layers',position:'3G',v:[25],feed:[400],amps:[225],speed:[5],
      context:'AWS D1.8 qualification test, lot F000852302, ¾-inch stickout.'},
    {...h,id:'excel1g470',label:'1G low heat · 10 passes / 5 layers',position:'1G',v:[25],feed:[470],amps:[250],speed:[13.5],
      context:'AWS D1.8 qualification test, lot F000852302, ¾-inch stickout.'},
    {id:'ns115cf',process:'GMAW',product:'NS ARC NS 115 CF',wires:['ER70S6','70S6'],dia:.045,gas:'co2',polarity:'DCEP',
      label:'Heat W65085 · ASTM A36 test',v:[31],feed:[450],amps:[268.2],speed:[12.5],
      context:'CV, ¾-inch CTWD, 15 passes in 6 layers. Position unspecified.',
      source:'National Standard certificate, heat W65085, p. 1',url:'https://nsarc.com/content/coc/Certificate-of-Conformance-NS115-CF-W65085-Rev-5-12-2021.pdf'},
    {id:'quantum045',process:'GMAW',product:'Hobart Quantum Arc 6',wires:['ER70S6','70S6'],dia:.045,gas:'co2',polarity:'DCEP',
      label:'Undiluted weld metal test',v:[30.2],feed:[460],amps:[281.3],speed:[14.6],
      context:'Certificate test with ⅝-inch electrode extension. Pass and position unspecified.',
      source:'Hobart Quantum Arc 6 certificate, p. 1',url:'https://www.hobartbrothers.com/wp-content/uploads/hobart-catalog/certifications/Quantum_Arc_6TypCert.pdf#page=1'},
    ...[{id:'fab86high',label:'1G high heat · 9 passes / 4 layers',feed:[420],amps:[275],speed:[6]},
        {id:'fab86low',label:'1G low heat · 16 passes / 6 layers',feed:[400],amps:[280],speed:[17]}].map(point=>({
      ...point,process:'MCAW',product:'Hobart FabCOR 86R',wires:['E70C6M','E70C6MH4'],dia:.045,gas:'c15',polarity:'DCEP',position:'1G',v:[28.5],
      context:'AWS D1.8 qualification test, lot K61125, ¾-inch stickout.',
      source:'Hobart FabCOR 86R certificate, p. 1',url:'https://www.hobartbrothers.com/wp-content/uploads/hobart-catalog/product-approvals/AWSD1.8-Hobart_FabCOR_86R_3LotsDDesignator_All.pdf#page=1'})),
    {...h,id:'hobart3g',label:'3G high heat · 8 passes / 4 layers',position:'3G',v:[25],feed:[380],amps:[225],speed:[4.1]},
    {...h,id:'hobart1g',label:'1G low heat · 20 passes / 7 layers',position:'1G',v:[25],feed:[450],amps:[250],speed:[14]},
    {...nr,id:'nrQuarter',label:'¼-inch leg on 5/16-inch plate',speed:[14]},
    {...nr,id:'nrFive',label:'5/16-inch leg on ⅜-inch plate',speed:[10.5]},
    {...rapid,id:'l56',process:'GMAW-P',product:'Lincoln SuperArc L-56',wires:['ER70S6','L56'],label:'Rapid Arc · ¼-inch lap, trim 0.90',v:[23],amps:[280],feed:[550],speed:[40]},
    {...rapid,id:'mc6',process:'MCAW-P',product:'Lincoln Metalshield MC-6',wires:['E70C6M','MC6'],label:'Rapid Arc · ¼-inch lap, trim 0.95',v:[26],amps:[300],feed:[550],speed:[35]},
    {...stick,id:'stickRoot',product:'Lincoln Fleetweld 5P+',label:'2G root',wires:['E6010'],passes:['root'],dia:1/8,amps:[85,95],speed:[5.1]},
    {...stick,id:'stickFill',product:'Lincoln Excalibur 7018-1 MR',label:'2G fill/cap',wires:['E7018','E70181'],passes:['fill','cap'],dia:3/32,amps:[75,85],speed:[6.3]},
    {id:'orbital',process:'GTAW orbital',product:'Swagelok M100',label:'Pulsed orbital tube worksheet',wires:[],dia:null,gas:null,
      context:'Worked schedule for ½-inch OD × 0.049-inch wall tubing. Level 1 impulse 68.6 A. The manual derives travel from OD and wall thickness. Match this tube geometry for transfer.',
      source:'Swagelok M100 manual, PDF pp. 118–119, 132',url:'https://www.swagelok.com/downloads/webcatalogs/en/ms-13-202.pdf#page=132',speed:[5.5]},
    {id:'tandem',process:'SAW tandem',product:'Lincoln L-61 / 780 flux',wires:['L61','EM12K'],dia:5/32,gas:'none',position:'1G',label:'Union Tank Car WPS 1.T.1.2 · detail 2, pass 2',
      context:'Historical tandem machine procedure, 11/16-inch plate. Lead 900 A / 35 V DCEP; trail 750 A / 39–40 V AC. Select only for this two-arc setup.',
      source:'Union Tank Car procedure, Dec 1988, PDF pp. 116–118',url:'https://rosap.ntl.bts.gov/view/dot/40226/dot_40226_DS1.pdf#page=118',v:[35],amps:[900],speed:[32]}
  ];
})();

/* Single-interval electrical energy per length. No process limits or automatic efficiency.
 * Source: kemppi-x8-waveform-arc-energy-20200728, knowledge/settings.json.
 * A capture label is user-supplied traceability, not proof of instrument calibration.
 */
(function(root){
  'use strict';
  function measuredArcEnergy(x){
    const fail=(message)=>({ok:false,message});
    const pos=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
    const captured=String(x.capture||'').trim(),lengthId=String(x.lengthCapture||'').trim(),source=String(x.source||'').trim();
    if(!['mean','total'].includes(x.basis))return fail('Unknown: select a supported measured energy basis.');
    if(!captured||!lengthId||!source)return fail('Unknown: enter the instrument/report source and both arc interval IDs.');
    if(captured!==lengthId)return fail('Conflict: energy and weld length are from different arc interval IDs.');
    if(x.plane==='terminal')return fail('Hold: terminal electrical energy is not arc energy; establish the arc measurement plane.');
    if(!['arc','calibrated'].includes(x.plane))return fail('Unknown: verify the reported power/energy measurement plane.');
    if(!['in','mm'].includes(x.lengthUnit)||!pos(x.length))return fail('Enter a positive actual weld length and its unit.');
    const lengthIn=x.lengthUnit==='mm'?x.length/25.4:x.length;
    let totalKJ,method;
    if(x.basis==='mean'){
      if(!pos(x.power)||!pos(x.seconds)||!['W','kW'].includes(x.powerUnit))return fail('Enter positive synchronized mean power and matching arc-on seconds.');
      totalKJ=x.power*(x.powerUnit==='W'?0.001:1)*x.seconds;
      method='Synchronized mean power × arc-on time';
    }else{
      if(!pos(x.energy)||!['J','kJ'].includes(x.energyUnit))return fail('Enter positive measured total electrical energy and its unit.');
      totalKJ=x.energy*(x.energyUnit==='J'?0.001:1);
      method='Measured total energy ÷ actual weld length';
    }
    const perIn=totalKJ/lengthIn,perMm=perIn/25.4;
    if(!pos(totalKJ)||!pos(perIn)||!pos(perMm))return fail('Invalid result: check units and numeric range.');
    return {ok:true,perIn,perMm,totalKJ,method,capture:captured,source,plane:x.plane==='arc'?'Arc-sensed electrical energy':'Calibrated estimated arc electrical energy'};
  }
  if(typeof module==='object'&&module.exports)module.exports={measuredArcEnergy};
  else root.measuredArcEnergy=measuredArcEnergy;
})(typeof globalThis==='object'?globalThis:this);

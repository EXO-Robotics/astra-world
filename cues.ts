// One-shot sounds. All event timing, including delayed contacts and tails,
// follows audio time, so a slow draw or a suspended context won't split a cue.
export type CueName='ballast'|'answer'|'doors'|'comms'|'bite'|'countdown'|'ratchet'|'breach'|'boil'|'splash'|'sizzle'|'attach'|'step'|'engage'|'release'|'overheat'
const spacing:Record<CueName,number>={
  ballast:1.5,answer:4,doors:1.1,comms:.17,bite:.48,countdown:.17,ratchet:.046,breach:1,boil:.86,splash:.55,sizzle:.26,attach:.45,step:.17,engage:.52,release:.52,overheat:1.2
}
const between=(a:number,b:number)=>a+Math.random()*(b-a)
const balance=(p:number)=>Math.max(-1,Math.min(1,p))

export function makeCues(ctx:AudioContext|OfflineAudioContext,bus:AudioNode){
  const ready:Partial<Record<CueName,number>>={}
  const rate=ctx.sampleRate
  const air=ctx.createBuffer(1,5*rate,rate)
  const samples=air.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=between(-1,1)
  let foot=1
  return (name:CueName,pan=0,strength=1)=>{
    const now=ctx.currentTime
    if(ctx.state==='closed')return
    if(now<(ready[name]??0)||!(strength>0))return
    ready[name]=now+spacing[name]
    const center=balance(pan)
    // Leave some headroom as the equal-power panner concentrates the cue
    // in one ear near the edge of the view.
    const volume=Math.min(1,strength)*between(.92,1)*(1-.21*Math.abs(center))
    const pitch=between(.94,1.06)
    const start=now+.008

    // A short linear attack and an exponential tail that actually reaches
    // silence before stop(). Each source owns its complete signal path.
    function voice(source:OscillatorNode|AudioBufferSourceNode,delay:number,length:number,attack:number,
                   level:number,hold:number,side:number,filter?:BiquadFilterNode){
      const t=start+delay,end=t+length
      const gain=ctx.createGain(),pos=ctx.createStereoPanner()
      const peak=volume*level
      gain.gain.setValueAtTime(0,t)
        .linearRampToValueAtTime(peak,t+attack)
        .setValueAtTime(peak,t+attack+hold)
        .exponentialRampToValueAtTime(peak*.012,end-length*.05)
        .linearRampToValueAtTime(0,end)
      pos.pan.value=balance(center+side*(1-Math.abs(center)))
      const output=filter?source.connect(filter):source
      output.connect(gain).connect(pos).connect(bus)
      source.onended=()=>{
        source.disconnect()
        filter?.disconnect()
        gain.disconnect()
        pos.disconnect()
      }
      if('buffer' in source)source.start(t,between(0,air.duration-length-.02))
      else source.start(t)
      source.stop(end+.005)
    }

    function tone(delay:number,length:number,attack:number,level:number,
                  from:number,to=from,glide=length,side=0){
      const osc=ctx.createOscillator(),t=start+delay
      osc.frequency.setValueAtTime(from,t).exponentialRampToValueAtTime(to,t+glide)
      voice(osc,delay,length,attack,level,0,side)
    }

    // Specify approximate RMS at the crest. Compensate for the bandwidth
    // of each bandpass so the deep rush doesn't get lost under the hiss.
    function rush(delay:number,length:number,attack:number,rms:number,
                  from:number,to:number,q:number,hold=0,side=0){
      const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
      source.buffer=air
      filter.type='bandpass'
      filter.Q.value=q
      const t=start+delay
      filter.frequency.setValueAtTime(from*pitch,t).exponentialRampToValueAtTime(to*pitch,t+length)
      const hz=from*pitch*(to/from)**(attack/length)
      const level=rms*Math.sqrt(3*(1+q*rate/(Math.PI*hz)))
      voice(source,delay,length,attack,level,hold,side,filter)
    }

    // An air pocket getting smaller as it breaks the surface.
    function bubble(delay:number,hz:number,level:number){
      const f=hz*between(.78,1.22)
      tone(delay,between(.04,.095),.003,level,f,f*1.36,.036,between(-.42,.42))
    }

    function latch(delay:number){
      rush(delay,.046,.0015,.043,1840,570,1.2)
      tone(delay,.097,.002,.054,490*pitch,370*pitch,.025)
      rush(delay+.034,.105,.004,.035,310,190,.87)
      tone(delay+.034,.19,.003,.023,872*pitch)
    }

    switch(name){
      case 'ballast':
        // A chain taking up slack, then the deeper impact of the caisson.
        rush(0,.17,.003,.036,770,224,2)
        tone(.008,.47,.005,.061,229,167,.18)
        rush(.058,.86,.009,.074,132,55,1.32)
        tone(.07,.84,.012,.101,92,41,.39)
        rush(.15,.36,.019,.029,421,155,.87)
        break
      case 'answer':
        // An answering peal at the palace, spreading to the outer canals.
        // Resolve the fifth in the existing wind chord into A major.
        for(const [i,hz] of [220,329.63,440,554.37,659.26,880].entries()){
          const at=.19+i*.39,side=.57*Math.sin(i*2.16)
          tone(at,3.62,.11,.054-i*.005,hz,hz,1,side)
          tone(at+.015,2.23,.059,.014,hz*2.009,hz*2,1.1,-side)
        }
        break
      case 'comms':
        rush(0,.116,.004,.026,1650,2150,1)
        tone(.024,.051,.003,.036,1380,1120,.03)
        break
      case 'countdown':
        tone(0,.19,.004,.062,831)
        tone(.001,.136,.005,.027,1662)
        break
      case 'doors':
        latch(0)
        latch(.135)
        tone(.04,1.65,.07,.128,118,42,1.18)
        rush(.1,1.82,.29,.072,130,314,.96,.29)
        rush(.26,1.62,.34,.025,1250,470,1,.12,.67)
        rush(.19,1.53,.17,.029,760,330,1,.1,-.62)
        tone(1.79,.44,.008,.136,104,50,.19)
        latch(1.8)
        break
      case 'bite':
        rush(0,.38,.016,.095,310,96,.9)
        rush(.061,.13,.004,.041,2800,860,.68)
        tone(.05,.74,.011,.22,125,42,.31)
        rush(.082,1.23,.042,.056,112,57,1.2,.06)
        for(let i=0;i<5;i++)rush(.066+i*.029,.08,.002,.029,1880,490,.8)
        break
      case 'boil':
        // A low pressure front, sheets of breaking water, then a much
        // slower, wider updraft. The two plumes crest at different times.
        tone(0,1.25,.033,.112,94*pitch,43*pitch,.39)
        rush(0,1.95,.042,.048,155,62,.76,.09)
        rush(.025,1.18,.069,.031,480,196,.66,.09,-.22)
        rush(.075,1.49,.108,.023,1190,365,.82,.12,.35)
        rush(.105,3.34,.49,.031,226,772,.82,.19,-.52)
        rush(.22,3.7,.72,.026,320,1120,1.1,.28,.52)
        rush(.35,2.63,.38,.011,1730,650,.9,.09)
        break
      case 'splash':
        tone(0,.46,.012,.113,132*pitch,63*pitch,.16)
        rush(0,.73,.018,.046,270,95,.86,.03)
        rush(.015,.55,.028,.035,1190,360,.85,.02,-.48)
        rush(.045,.83,.063,.031,820,180,.9,.02,.48)
        rush(.17,1.06,.13,.017,1940,640,.93)
        for(let i=0;i<8;i++)bubble(.12+i*.068+between(0,.046),between(265,930),.019-i*.0016)
        break
      case 'sizzle':
        rush(0,.15,.004,.033,2200,1100,1)
        rush(.009,.48,.023,.017,3400,1340,.86)
        for(let i=0;i<3;i++)rush(between(.05,.26),.04,.002,between(.006,.016),3100,1900,1)
        break
      case 'attach':
        latch(0)
        rush(.035,.57,.03,.024,350,730,1,.12)
        for(let i=0;i<6;i++)bubble(.045+.061*i,340+i*55,.018)
        tone(.12,.25,.02,.037,510,680,.08)
        tone(.24,.35,.02,.025,850)
        break
      case 'step': {
        // Stagger heel and sole, with a faint bronze resonance underneath.
        foot=-foot
        const toe=between(.036,.064),side=foot*.13
        rush(0,.155,.004,.026,295,120,.79,0,side)
        tone(0,.135,.005,.037,167*pitch,98*pitch,.06,side)
        rush(toe,.116,.006,.016,1020,420,.77,0,side)
        tone(toe,.235,.004,.009,between(516,534))
        break
      }
      case 'ratchet':
        latch(0)
        tone(.012,.25,.005,.072,174,74,.09)
        rush(.026,.17,.005,.019,980,340,1.1)
        break
      case 'breach':
        rush(0,1.22,.031,.056,320,82,.81,.14)
        rush(.03,1.54,.075,.034,1750,406,1.26,.12)
        tone(.012,.66,.023,.083,116,41,.36)
        break
      case 'engage':
        tone(.01,2.48,.051,.145,103,42,.61)
        rush(.03,2.17,.1,.057,260,81,1.24,.29)
        latch(0)
        rush(.028,1.45,.22,.027,170,810,1.56,.037)
        // Pull the field into tune, leaving a slowly beating open fifth.
        tone(.042,1.96,.127,.087,68,110,.24)
        tone(.066,2.29,.19,.051,138,165,.25)
        tone(.12,2.56,.3,.033,217,220,.31,-.33)
        tone(.127,2.74,.36,.026,223,220.65,.34,.33)
        tone(.29,2.17,.082,.018,494)
        break
      case 'release':
        latch(0)
        rush(.037,.93,.09,.026,840,126,1.6)
        tone(.038,1.1,.016,.081,110,49,.64)
        tone(.041,.84,.026,.045,220,98,.57)
        break
      case 'overheat':
        // Short, rough resonance collapsing under a pressure vent.
        rush(0,.55,.017,.047,540,146,.95,.045)
        tone(.009,1.04,.035,.093,177,67,.56)
        tone(.011,.89,.031,.057,188,70,.48)
        rush(.071,1.35,.087,.029,2190,510,.81,.12)
        rush(.19,1.57,.13,.024,240,86,.96)
        break
    }
  }
}

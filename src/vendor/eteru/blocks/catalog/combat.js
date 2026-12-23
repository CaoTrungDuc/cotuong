import {stdBudgets,num,int,bool,str,en,medium,contactPlane,freezeBlock} from './parameters.js'

export const combatBlocks=[
  // --- COMBAT (4) ---
  {
    id:'blk-ribbon-slash',
    name:'Ribbon Slash',
    description:'Swept 3D weapon blade ribbon hugging live weapon anchors with fiery gradient and trailing sparks.',
    type:'slash',role:'attack',archetype:'slash-blade',element:'Fire',scale:'medium',playback:'once',duration:1.1,
    params:{
      from:str('','From Anchor','Base anchor ref (e.g. hero.weapon_base) sampled over trailSpan.'),
      to:str('','To Anchor','Tip anchor ref (e.g. hero.weapon_tip) sampled over trailSpan.'),
      trailSpan:num(0.24,0.04,0.6,'Trail Span','Seconds of motion history swept into the ribbon.'),
      radius:num(2.1,0.5,6.0,'Radius','Fallback swing arc radius when anchors are absent.'),
      arcAngle:num(165,30,330,'Arc Angle','Sweep angle in degrees for standalone swing.'),
      tilt:num(18,-90,90,'Tilt','Blade plane tilt angle in degrees.'),
      width:num(0.62,0.1,2.0,'Blade Width','Ribbon blade width in metres.'),
      intensity:num(1.6,0.2,4.0,'Intensity','Emissive glow multiplier.'),
      sparkCount:int(32,0,120,'Spark Count','Trailing spark embers along the cut.')
    },
    anchors:{origin:[0,1.2,0],muzzle:[0,1.2,0],impact:[1.5,1.2,0.5]},
    events:[{at:0.45,type:'cut',power:0.85,span:0.22}],
    actions:['start','stop','fade','cut'],
    budgets:stdBudgets(2,3200,48)
  },
  {
    id:'blk-crescent-wave',
    name:'Crescent Wave',
    description:'Supersonic flying crescent energy blade with razor rim and ember wake.',
    type:'slash',role:'attack',archetype:'slash-blade',element:'Arcane',scale:'medium',playback:'once',duration:1.4,
    params:{
      medium:medium('edge'),
      from:str('','From Anchor','World socket sampled at release.'),
      to:str('','To Anchor','Intercept the target socket at the impact beat.'),
      radius:num(1.6,0.4,5.0,'Radius','Crescent span radius in metres.'),
      thickness:num(0.48,0.1,1.5,'Thickness','Chord depth of the crescent blade.'),
      travel:num(5.5,0,16.0,'Travel Distance','Forward flight distance in metres.'),
      tilt:num(22,-90,90,'Tilt','Roll angle of the crescent blade in degrees.'),
      speed:num(1.2,0.2,4.0,'Speed','Flight speed multiplier.'),
      intensity:num(1.7,0.2,4.0,'Intensity','Emissive brightness multiplier.')
    },
    anchors:{origin:[0,1.2,-2.0],target:[0,1.2,3.5],impact:[0,1.2,3.5]},
    events:[{at:0.35,type:'cut',power:0.8,span:0.2},{at:0.82,type:'impact',power:0.7,span:0.25}],
    actions:['start','stop','fade','launch'],
    budgets:stdBudgets(3,2800,40)
  },
  {
    id:'blk-motion-trail',
    name:'Motion Trail',
    description:'Multi-ribbon dash and body trail sampling live anchor paths or procedural slipstream.',
    type:'trail',role:'movement',archetype:'aura-trail',element:'Air',scale:'medium',playback:'loop',duration:2.0,
    params:{
      medium:medium('wake'),
      from:str('','From Anchor','Primary anchor ref sampled via ctx.anchors.sample.'),
      to:str('','To Anchor','Secondary anchor ref for ribbon width.'),
      aura:bool(false,'Flight aura','Sweep a tapered plasma shell along the primary socket instead of spanning two points.'),
      trailSpan:num(0.35,0.08,0.8,'Trail Span','History duration in seconds.'),
      ribbonCount:int(3,1,5,'Ribbon Count','Number of layered slipstream ribbons.'),
      width:num(0.38,0.05,1.5,'Ribbon Width','Cross-section width in metres.'),
      spread:num(0.35,0,1.5,'Spread','Radial offset between secondary ribbons.'),
      intensity:num(1.3,0.2,3.0,'Intensity','Trail luminance multiplier.')
    },
    anchors:{origin:[0,1.2,0],muzzle:[0,1.2,0]},
    events:[],
    actions:['start','stop','fade'],
    budgets:stdBudgets(5,3600,1)
  },
  {
    id:'blk-impact-flash',
    name:'Impact Flash',
    description:'Anisotropic star flare with expanding pressure shell, spark burst, and dynamic point light.',
    type:'impact',role:'attack',archetype:'burst-explosion',element:'Light',scale:'medium',playback:'once',duration:0.85,
    params:{
      size:num(1.4,0.3,5.0,'Size','Overall burst radius scale.'),
      rays:int(8,4,16,'Star Rays','Number of anisotropic diffraction rays.'),
      flashPower:num(2.2,0.2,5.0,'Flash Power','Peak core flare brightness.'),
      sparkCount:int(36,8,96,'Spark Count','Radial needle sparks.'),
      lightIntensity:num(6.0,0,12.0,'Light Intensity','Peak dynamic light emitted via ctx.emitLight.')
    },
    anchors:{origin:[0,1.2,0],impact:[0,1.2,0]},
    events:[{at:0.08,type:'impact',power:1.0,span:0.3}],
    actions:['start','stop','fade','impact'],
    budgets:stdBudgets(3,1800,48)
  },

  // --- BEAMS (4) ---
  {
    id:'blk-beam-tube',
    name:'Beam Tube',
    description:'Hyper-core energy lance wrapped in spiraling helices, muzzle seal, and target flare.',
    type:'beam',role:'attack',archetype:'beam-ray',element:'Light',scale:'epic',playback:'once',duration:2.6,
    params:{
      medium:medium('lance','recoil'),
      palm:str('','Palm','Socket for the deflection wave.'),
      from:str('','From Anchor','Optional muzzle anchor ref.'),
      to:str('','To Anchor','Optional target anchor ref.'),
      length:num(7.5,1.0,24.0,'Length','Beam length when anchors are absent.'),
      radius:num(0.42,0.01,2.0,'Core Radius','Beam core radius in metres.'),
      sootSheath:num(0,0,1,'Soot','Dark cinders and compression rings at the beam front.'),
      dashed:num(0,0,1,'Dashes','Break the beam into short, travelling segments.'),
      reflectLength:num(0,0,40,'Reflection Length','Distance travelled after reflection in metres.'),
      normalYaw:contactPlane.yaw,
      normalPitch:contactPlane.pitch,
      helixCount:int(2,0,4,'Helix Count','Spiraling outer energy helices.'),
      yaw:num(68,-180,180,'Yaw','Horizontal aim angle in degrees.'),
      pitch:num(0,-85,85,'Pitch','Vertical elevation angle in degrees.'),
      coreGlow:num(1.4,0.2,3.0,'Core Glow','White-hot inner laser filament intensity.'),
      intensity:num(2.0,0.2,5.0,'Intensity','Beam energy radiance.')
    },
    anchors:{origin:[0,1.2,-3.2],muzzle:[0,1.2,-3.2],target:[0,1.2,3.8],impact:[0,1.2,3.8]},
    events:[{at:0.15,type:'phase:Fire',power:0.9,span:0.2},{at:0.22,type:'impact',power:1.0,span:0.65}],
    actions:['start','stop','fade','fire'],
    budgets:stdBudgets(6,6400,32)
  },
  {
    id:'blk-beam-clash',
    name:'Beam Clash',
    description:'Opposing dual beams locked in a struggle sphere with shockwave disc and climax whiteout.',
    type:'beam',role:'attack',archetype:'beam-ray',element:'Arcane',scale:'epic',playback:'once',duration:3.0,
    params:{
      medium:medium('collision'),
      from:str('','From Anchor','Optional left caster muzzle anchor ref (e.g. ivory_mage.staff_orb).'),
      to:str('','To Anchor','Optional right caster muzzle anchor ref (e.g. nocturne_witch.staff_orb).'),
      leftColor:str('#ff9828','Left Beam Color','Hex color for the left opposing beam.'),
      rightColor:str('#2cc6ff','Right Beam Color','Hex color for the right opposing beam.'),
      clashRatio:num(0.5,0.0,1.0,'Clash Ratio','Normalized position of clash sphere between beams.'),
      span:num(7.0,2.0,16.0,'Total Span','Distance between opposing beam muzzles.'),
      beamRadius:num(0.36,0.1,1.5,'Beam Radius','Radius of each opposing beam.'),
      sphereRadius:num(1.05,0.3,3.0,'Clash Radius','Turbulent struggle sphere radius.'),
      whiteoutPeak:num(0.35,0,1.0,'Whiteout Peak','Peak post-processing whiteout at climax.'),
      bloomPeak:num(2.2,0,4.0,'Bloom Spike','Peak bloom spike emitted at climax.'),
      intensity:num(2.0,0.3,4.0,'Intensity','Overall plasma brightness.')
    },
    anchors:{origin:[0,1.2,0],muzzle:[-3.5,1.2,0],target:[3.5,1.2,0],impact:[0,1.2,0]},
    events:[{at:0.1,type:'contact',power:0.9,span:0.7},{at:0.78,type:'blast',power:1.2,span:0.35}],
    actions:['start','stop','fade','impact'],
    budgets:stdBudgets(6,5200,48)
  },
  {
    id:'blk-arc-lightning',
    name:'Arc Lightning',
    description:'Deterministic branching jagged lightning bolts with ionization aura and strobe light.',
    type:'lightning',role:'attack',archetype:'lightning-arc',element:'Lightning',scale:'medium',playback:'once',duration:1.4,
    params:{
      medium:medium('ion'),
      from:str('','From Anchor','Optional start anchor ref.'),
      to:str('','To Anchor','Optional strike anchor ref.'),
      length:num(5.5,1.0,16.0,'Length','Bolt span when anchors are absent.'),
      yaw:num(0,-180,180,'Yaw','Horizontal aim angle in degrees when target anchor is absent.'),
      pitch:num(-25,-85,85,'Pitch','Vertical elevation angle in degrees when target anchor is absent.'),
      branches:int(6,0,12,'Branches','Secondary forked lightning branches.'),
      jaggedness:num(0.42,0.05,1.5,'Jaggedness','Lateral kink displacement amplitude.'),
      width:num(0.22,0.05,1.0,'Stroke Width','Bolt ribbon half-width.'),
      flickerHz:num(14,2,30,'Flicker Hz','Discrete deterministic re-arc rate.'),
      intensity:num(2.2,0.3,5.0,'Intensity','Electric arc emission.')
    },
    anchors:{origin:[0,2.6,0],muzzle:[0,2.6,0],impact:[0,0.1,0]},
    events:[{at:0.15,type:'contact',power:0.9,span:0.45}],
    actions:['start','stop','fade','strike'],
    budgets:stdBudgets(3,4800,32)
  },
  {
    id:'blk-charge-orb',
    name:'Charge Orb',
    description:'Condensing magic core drawing spiraling intake filaments through concentric casting rings.',
    type:'aura',role:'support',archetype:'rune-seal',element:'Arcane',scale:'medium',playback:'once',duration:2.2,
    params:{
      medium:medium('sun','storm','crystal'),
      radius:num(0.68,0.2,2.5,'Core Radius','Condensed orb radius at full charge.'),
      filamentCount:int(22,6,48,'Filaments','Spiraling intake energy ribbons.'),
      ringCount:int(3,1,4,'Rune Rings','Concentric rotating condensation rings.'),
      condensePower:num(1.5,0.3,3.0,'Condense Power','Inward compression and glow curve.'),
      lightIntensity:num(4.5,0,12.0,'Light Intensity','Peak illumination of nearby actors and scenery.'),
      intensity:num(1.8,0.3,4.0,'Intensity','Core radiance multiplier.')
    },
    anchors:{origin:[0,1.3,0],muzzle:[0,1.3,0]},
    events:[{at:0.85,type:'phase:Charged',power:1.0,span:0.2}],
    actions:['start','stop','fade','charge'],
    budgets:stdBudgets(5,4200,36)
  },

  // --- BARRIERS (4) ---
  {
    id:'blk-hex-barrier',
    name:'Hex Barrier',
    description:'Faceted hexagonal energy dome or wall that ripples under impact stress and fractures on breach.',
    type:'barrier',role:'defense',archetype:'shield-barrier',element:'Arcane',scale:'medium',playback:'once',duration:2.8,
    params:{
      medium:medium('glass'),
      ...contactPlane,
      shape:en('dome',['dome','wall','prism','single'],'Shape','Dome, planar hex array, faceted prism, or single emergency hex panel.'),
      radius:num(1.85,0.6,5.0,'Radius','Barrier radius in metres.'),
      stress:num(0.35,0,1.0,'Impact Stress','Impact ripple and crack intensity 0..1.'),
      breach:bool(false,'Breach','Shatter and open the barrier at breachAt.'),
      breachAt:num(0.65,0.1,0.95,'Breach Time','Normalized time when breach fracture occurs.'),
      hexScale:num(7.5,2.0,16.0,'Hex Density','Honeycomb lattice tiling frequency.'),
      intensity:num(1.5,0.3,4.0,'Intensity','Fresnel and lattice brightness.')
    },
    anchors:{origin:[0,0,0],impact:[0,1.25,1.4],ground:[0,0,0]},
    events:[{at:0.35,type:'contact',power:0.7,span:0.3},{at:0.65,type:'break',power:1.0,span:0.35}],
    actions:['start','stop','fade','raise','impact','break','still','powered'],
    budgets:stdBudgets(3,3600,80)
  },
  {
    id:'blk-runic-ring',
    name:'Runic Ring',
    description:'Stacked counter-rotating magic circles etched with procedural glyphs and radial sigils.',
    type:'seal',role:'support',archetype:'rune-seal',element:'Light',scale:'medium',playback:'loop',duration:3.5,
    params:{
      medium:medium('script'),
      radius:num(1.8,0.4,6.0,'Radius','Outer magic circle radius.'),
      stackCount:int(3,1,6,'Stack Count','Number of stacked casting rings.'),
      stackSpacing:num(0.42,0.1,1.5,'Stack Spacing','Vertical spacing between stacked rings.'),
      spinSpeed:num(0.85,-3.0,3.0,'Spin Speed','Angular speed multiplier.'),
      glyphDensity:int(12,4,24,'Glyph Density','Radial sigil subdivisions around each ring.'),
      tiltX:num(0,-90,90,'Tilt X','Pitch tilt in degrees (0 = horizontal floor).'),
      tiltY:num(0,-180,180,'Tilt Y','Yaw rotation in degrees.'),
      tiltZ:num(0,-180,180,'Tilt Z','Roll tilt in degrees.'),
      intensity:num(1.6,0.3,4.0,'Intensity','Sigil luminance multiplier.')
    },
    anchors:{origin:[0,0.05,0],muzzle:[0,0.8,0]},
    events:[{at:0.1,type:'phase:Cast',power:0.6,span:0.8}],
    actions:['start','stop','fade'],
    budgets:stdBudgets(6,384,1)
  },
  {
    id:'blk-water-barrier',
    name:'Water Barrier',
    description:'Swirling translucent dome of liquid runes with animated caustics and orbiting droplets.',
    type:'barrier',role:'defense',archetype:'water-fluid',element:'Water',scale:'medium',playback:'loop',duration:3.2,
    params:{
      radius:num(1.7,0.6,4.5,'Radius','Liquid barrier radius in metres.'),
      flowSpeed:num(1.2,0.2,3.0,'Flow Speed','Caustic swirl speed.'),
      causticScale:num(4.5,1.0,10.0,'Caustic Scale','Surface caustic frequency.'),
      dropletCount:int(36,8,80,'Droplets','Orbiting water droplet sheen particles.'),
      intensity:num(1.4,0.3,3.0,'Intensity','Caustic and rim brightness.')
    },
    anchors:{origin:[0,0,0],impact:[0,1.2,1.3]},
    events:[{at:0.3,type:'splash',power:0.6,span:0.4}],
    actions:['start','stop','fade','raise','impact','still'],
    budgets:stdBudgets(3,3400,48)
  },
  {
    id:'blk-portal-gate',
    name:'Portal Gate',
    description:'Swirling dimensional vortex aperture framed by an outer carved rune torus and edge sparks.',
    type:'portal',role:'movement',archetype:'vortex-gravity',element:'Void',scale:'epic',playback:'loop',duration:4.0,
    params:{
      radius:num(1.85,0.6,5.0,'Radius','Portal gate radius in metres.'),
      swirlSpeed:num(1.35,0.2,4.0,'Swirl Speed','Vortex angular velocity.'),
      ringThickness:num(0.22,0.05,0.6,'Rim Thickness','Outer carved torus thickness.'),
      aperture:num(0.85,0.1,1.0,'Aperture','Openness fraction of the portal disc.'),
      intensity:num(1.7,0.3,4.0,'Intensity','Event-horizon radiance.')
    },
    anchors:{origin:[0,1.6,0],muzzle:[0,1.6,0]},
    events:[{at:0.15,type:'phase:Open',power:0.8,span:0.7}],
    actions:['start','stop','fade'],
    budgets:stdBudgets(3,3200,40)
  }
].map(freezeBlock)

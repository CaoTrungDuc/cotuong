import {stdBudgets,num,int,bool,medium,freezeBlock} from './parameters.js'

export const environmentBlocks=[
  // --- ELEMENTS (6) ---
  {
    id:'blk-spark-burst',
    name:'Spark Burst',
    description:'High-velocity radial or directional hot sparks with ballistic arcs and floor bounce.',
    type:'impact',role:'attack',archetype:'burst-explosion',element:'Fire',scale:'medium',playback:'once',duration:1.3,
    params:{
      count:int(84,16,240,'Count','Number of spark streaks.'),
      speed:num(6.5,1.0,16.0,'Speed','Initial ejection speed (m/s).'),
      spread:num(2.4,0.1,3.14,'Cone Spread','Half-angle spread in radians.'),
      gravity:num(7.5,0,20.0,'Gravity','Downward acceleration (m/s^2).'),
      drag:num(0.8,0,3.0,'Air Drag','Exponential velocity damping.'),
      sparkSize:num(0.22,0.05,0.8,'Spark Size','Length scale of each streak.'),
      intensity:num(1.9,0.3,4.0,'Intensity','Emissive heat multiplier.')
    },
    anchors:{origin:[0,1.2,0],impact:[0,1.2,0]},
    events:[{at:0.05,type:'blast',power:0.8,span:0.25}],
    actions:['start','stop','fade'],
    budgets:stdBudgets(1,1000,128)
  },
  {
    id:'blk-ember-stream',
    name:'Ember Stream',
    description:'Buoyant rising swirling embers bending smoothly under local wind fields.',
    type:'fire',role:'ambient',archetype:'fire-plume',element:'Fire',scale:'medium',playback:'loop',duration:3.5,
    params:{
      count:int(72,12,200,'Count','Number of drifting embers.'),
      riseSpeed:num(2.1,0.4,6.0,'Rise Speed','Upward buoyancy speed (m/s).'),
      radius:num(1.3,0.2,4.0,'Radius','Base emission radius.'),
      height:num(3.6,1.0,8.0,'Column Height','Vertical travel span.'),
      swirl:num(1.3,0,4.0,'Swirl','Helical turbulence amplitude.'),
      emberSize:num(0.14,0.03,0.4,'Ember Size','Quad size in metres.'),
      intensity:num(1.6,0.3,3.0,'Intensity','Emissive glow multiplier.')
    },
    anchors:{origin:[0,0,0]},
    events:[],
    actions:['start','stop','fade'],
    budgets:stdBudgets(1,800,100)
  },
  {
    id:'blk-fire-stream',
    name:'Fire Stream',
    description:'Volumetric conical flame jet built from crossed multi-sheet combustion ribbons.',
    type:'fire',role:'attack',archetype:'fire-plume',element:'Fire',scale:'medium',playback:'once',duration:2.0,
    params:{
      length:num(4.8,1.0,12.0,'Length','Flame stream reach in metres.'),
      coneAngle:num(22,5,60,'Cone Angle','Expansion half-angle in degrees.'),
      turbulence:num(1.2,0.1,3.0,'Turbulence','FBM flame curl amplitude.'),
      sheetCount:int(4,2,8,'Sheet Count','Crossed volumetric ribbon sheets.'),
      intensity:num(1.9,0.3,4.0,'Intensity','Combustion brightness.')
    },
    anchors:{origin:[0,1.2,-1.8],muzzle:[0,1.2,-1.8],target:[0,1.2,3.0]},
    events:[{at:0.25,type:'contact',power:0.85,span:0.55}],
    actions:['start','stop','fade'],
    budgets:stdBudgets(2,2400,32)
  },
  {
    id:'blk-volume-plume',
    name:'Volume Plume',
    description:'A rising 3D cloud with turbulent billows, illuminated rims and depth-aware extinction.',
    type:'smoke',role:'ambient',archetype:'fire-plume',element:'Fire',scale:'medium',playback:'once',duration:2.8,
    params:{
      medium:medium('steam','dust','haze'),
      puffCount:int(22,6,48,'Billow Detail','Finer scales add more rolling folds to the volume.'),
      radius:num(1.5,0.4,4.0,'Spread Radius','Lateral plume expansion.'),
      rise:num(2.6,0.5,6.0,'Legacy Rise','Plume height in metres when Height is zero.'),
      height:num(0,0,8,'Height','Maximum cloud height in metres. Zero follows Legacy Rise.'),
      speed:num(1,0.25,3,'Growth Speed','Speed of expansion, ascent and internal flow.'),
      turbulence:num(1,0,2,'Turbulence','Strength of rolling eddies.'),
      rimGlow:num(0.85,0,2.0,'Rim Glow','Internal fire/sun rim scattering.'),
      density:num(1.0,0.2,2.0,'Density','Optical thickness through the cloud.')
    },
    anchors:{origin:[0,0.2,0]},
    events:[{at:0.1,type:'blast',power:0.6,span:0.35}],
    actions:['start','stop','fade'],
    budgets:stdBudgets(1,24,1)
  },
  {
    id:'blk-water-splash',
    name:'Water Splash',
    description:'Erupting sculpted fluid crown with surface foam ripple and ballistic spray mist.',
    type:'splash',role:'feedback',archetype:'water-fluid',element:'Water',scale:'medium',playback:'once',duration:1.5,
    params:{
      radius:num(1.5,0.4,4.0,'Radius','Splash crown radius.'),
      height:num(2.1,0.5,5.0,'Crown Height','Peak splash eruption height.'),
      dropletCount:int(64,16,160,'Spray Count','Ballistic water droplets.'),
      crownLobes:int(9,5,16,'Crown Lobes','Fluid crown wave peaks.'),
      intensity:num(1.5,0.3,3.0,'Intensity','Foam and specular sheen.')
    },
    anchors:{origin:[0,0,0],ground:[0,0,0]},
    events:[{at:0.18,type:'splash',power:0.85,span:0.35}],
    actions:['start','stop','fade','splash'],
    budgets:stdBudgets(3,2800,80)
  },
  {
    id:'blk-ice-ribbons',
    name:'Ice Ribbons',
    description:'Faceted crystalline glacier ribbons and frozen prism spears thrusting along a path.',
    type:'ice',role:'attack',archetype:'debris-fracture',element:'Ice',scale:'medium',playback:'once',duration:1.8,
    params:{
      medium:medium('ice'),
      ribbonCount:int(4,2,10,'Ribbon Count','Helical faceted ice ribbons.'),
      spearCount:int(10,4,24,'Spear Count','Crystalline frozen prism spears.'),
      length:num(4.5,1.0,10.0,'Length','Forward crystal thrust reach.'),
      radius:num(1.1,0.3,3.0,'Radius','Helical spread radius.'),
      yaw:num(63,-180,180,'Yaw','Horizontal aim angle in degrees (63 = default diagonal).'),
      pitch:num(0,-85,85,'Pitch','Vertical elevation angle in degrees.'),
      intensity:num(1.6,0.3,4.0,'Intensity','Specular frost radiance.')
    },
    anchors:{origin:[0,1.0,-1.8],target:[0,1.0,2.7],impact:[0,1.0,2.7]},
    events:[{at:0.4,type:'impact',power:0.9,span:0.3}],
    actions:['start','stop','fade'],
    budgets:stdBudgets(2,3200,24)
  },

  // --- GROUND (4) ---
  {
    id:'blk-ground-wave',
    name:'Ground Wave',
    description:'Radial creeping fire or frost shockwave carpet hugging the floor plane.',
    type:'shockwave',role:'attack',archetype:'shockwave-ground',element:'Fire',scale:'epic',playback:'once',duration:1.8,
    params:{
      medium:medium('fault'),
      maxRadius:num(4.6,1.0,12.0,'Max Radius','Maximum floor wave expansion.'),
      bandWidth:num(0.75,0.1,2.0,'Band Width','Thickness of the advancing front.'),
      height:num(0.32,0,1.2,'Crest Height','Vertical lift of the leading wave crest.'),
      lobes:int(6,0,12,'Radial Lobes','Organic perimeter wave lobes.'),
      intensity:num(1.8,0.3,4.0,'Intensity','Floor wave glow.')
    },
    anchors:{origin:[0,0.04,0],ground:[0,0,0]},
    events:[{at:0.35,type:'wave',power:0.9,span:0.45}],
    actions:['start','stop','fade'],
    budgets:stdBudgets(2,2400,1)
  },
  {
    id:'blk-ground-crack',
    name:'Ground Crack',
    description:'Branching glowing magma or mana fissures etching outward across the ground surface.',
    type:'ground-mark',role:'feedback',archetype:'shockwave-ground',element:'Earth',scale:'medium',playback:'once',duration:2.6,
    params:{
      radius:num(3.2,0.8,8.0,'Radius','Fissure reach across the ground.'),
      branches:int(6,3,12,'Branches','Primary radiating fracture fissures.'),
      crackWidth:num(0.18,0.05,0.6,'Crack Width','Fissure width in metres.'),
      glowHeat:num(1.9,0.2,4.0,'Glow Heat','Inner molten fissure luminance.'),
      fadeTail:bool(true,'Fade Out','Fade fissures out at end of duration.')
    },
    anchors:{origin:[0,0.04,0],ground:[0,0,0],impact:[0,0.04,0]},
    events:[{at:0.12,type:'quake',power:0.85,span:0.35}],
    actions:['start','stop','fade'],
    budgets:stdBudgets(2,2200,1)
  },
  {
    id:'blk-crater-burst',
    name:'Crater Burst',
    description:'Upward erupting plasma-rock blast with scorched crater rim decal and flying debris.',
    type:'explosion',role:'attack',archetype:'burst-explosion',element:'Earth',scale:'epic',playback:'once',duration:2.0,
    params:{
      radius:num(2.4,0.6,6.0,'Crater Radius','Floor crater and blast radius.'),
      blastHeight:num(3.8,1.0,10.0,'Blast Height','Vertical plume eruption height.'),
      rockCount:int(18,6,48,'Rock Count','Ejected tumbling crater slabs.'),
      intensity:num(1.8,0.3,4.0,'Intensity','Core blast emission.')
    },
    anchors:{origin:[0,0,0],ground:[0,0,0],impact:[0,0.5,0]},
    events:[{at:0.1,type:'quake',power:1.0,span:0.3},{at:0.14,type:'blast',power:1.0,span:0.35}],
    actions:['start','stop','fade','impact'],
    budgets:stdBudgets(4,3400,48)
  },
  {
    id:'blk-fracture-debris',
    name:'Fracture Debris',
    description:'Tumbling 3D stone and crystal shards driven by analytic gravity and optional vortex fields.',
    type:'debris',role:'ambient',archetype:'debris-fracture',element:'Earth',scale:'medium',playback:'once',duration:2.6,
    params:{
      medium:medium('splinters'),
      count:int(32,8,96,'Shard Count','Number of 3D rock/crystal shards.'),
      radius:num(2.0,0.5,6.0,'Spawn Radius','Initial dispersion radius.'),
      blastSpeed:num(4.8,0,12.0,'Blast Speed','Initial outward/upward impulse.'),
      levitate:num(0.35,0,1.0,'Levitate Blend','Fraction of shards caught in vortex orbit.'),
      shardSize:num(0.22,0.06,0.6,'Shard Size','Scale of faceted shards.'),
      spinRate:num(4.5,0,12.0,'Spin Rate','Angular tumble rate (rad/s).')
    },
    anchors:{origin:[0,0.6,0],ground:[0,0,0]},
    events:[{at:0.08,type:'quake',power:0.7,span:0.3}],
    actions:['start','stop','fade'],
    budgets:stdBudgets(1,1600,64)
  },

  // --- ATMOSPHERE (6) ---
  {
    id:'blk-vortex-singularity',
    name:'Vortex Singularity',
    description:'Dark gravitational black-hole sphere with lensing accretion halo and inward spiraling wisps.',
    type:'rift',role:'attack',archetype:'vortex-gravity',element:'Void',scale:'epic',playback:'once',duration:3.2,
    params:{
      medium:medium('horizon'),
      coreRadius:num(0.62,0.2,2.0,'Core Radius','Event horizon dark sphere radius.'),
      haloRadius:num(2.35,0.6,6.0,'Halo Radius','Lensing accretion disc radius.'),
      wispCount:int(48,12,120,'Wisp Count','Inward spiraling debris wisps.'),
      swirlSpeed:num(2.1,0.5,5.0,'Swirl Speed','Accretion rotation speed.'),
      postStrength:num(0.45,0,1.0,'Post Strength','Bloom/exposure spike emitted via emitPost.'),
      intensity:num(1.8,0.3,4.0,'Intensity','Accretion ring brightness.')
    },
    anchors:{origin:[0,1.4,0],impact:[0,1.4,0]},
    events:[{at:0.25,type:'phase:Pull',power:0.85,span:0.5},{at:0.82,type:'blast',power:1.0,span:0.25}],
    actions:['start','stop','fade'],
    budgets:stdBudgets(3,3200,64)
  },
  {
    id:'blk-shockwave-ring',
    name:'Shockwave Ring',
    description:'Crisp supersonic blast torus and refraction ring expanding rapidly from impact.',
    type:'shockwave',role:'attack',archetype:'shockwave-ground',element:'Air',scale:'medium',playback:'once',duration:1.1,
    params:{
      maxRadius:num(3.6,0.8,10.0,'Max Radius','Maximum ring expansion radius.'),
      tubeRadius:num(0.14,0.03,0.6,'Tube Thickness','Cross-section thickness of the ring.'),
      tiltX:num(90,-90,90,'Tilt X','Ring pitch in degrees (90 = horizontal).'),
      tiltZ:num(0,-90,90,'Tilt Z','Ring roll in degrees.'),
      intensity:num(1.7,0.3,4.0,'Intensity','Supersonic crest luminance.')
    },
    anchors:{origin:[0,1.2,0]},
    events:[{at:0.15,type:'wave',power:0.85,span:0.3}],
    actions:['start','stop','fade'],
    budgets:stdBudgets(2,2200,1)
  },
  {
    id:'blk-aura-halo',
    name:'Aura Halo',
    description:'Vertical cylindrical power-up flame/ki aura sheath with rising energy wisps.',
    type:'aura',role:'support',archetype:'aura-trail',element:'Light',scale:'medium',playback:'loop',duration:3.0,
    params:{
      medium:medium('mantle'),
      radius:num(0.95,0.4,3.0,'Radius','Aura cylinder radius.'),
      height:num(2.4,1.0,5.0,'Height','Vertical aura column height.'),
      wispCount:int(24,8,64,'Wisp Count','Rising vertical energy wisps.'),
      riseSpeed:num(1.5,0.3,4.0,'Rise Speed','Upward ki scroll speed.'),
      intensity:num(1.6,0.3,4.0,'Intensity','Aura radiance multiplier.')
    },
    anchors:{origin:[0,0,0],ground:[0,0,0]},
    events:[{at:0.1,type:'phase:Aura',power:0.6,span:0.8}],
    actions:['start','stop','fade'],
    budgets:stdBudgets(3,2200,32)
  },
  {
    id:'blk-dust-shaft',
    name:'Dust Shaft',
    description:'Volumetric god-ray light beam with gently drifting suspended dust motes.',
    type:'environment',role:'ambient',archetype:'weather-sky',element:'Light',scale:'medium',playback:'loop',duration:4.5,
    params:{
      radius:num(1.2,0.3,4.0,'Radius','Shaft cone base radius.'),
      height:num(5.2,2.0,12.0,'Height','Vertical light beam span.'),
      tilt:num(14,-45,45,'Tilt','Sunbeam slant angle in degrees.'),
      moteCount:int(36,8,96,'Dust Motes','Suspended floating motes in the beam.'),
      intensity:num(1.1,0.2,3.0,'Intensity','God-ray opacity multiplier.')
    },
    anchors:{origin:[0,0,0],ground:[0,0,0]},
    events:[],
    actions:['start','stop','fade'],
    budgets:stdBudgets(2,1200,48)
  },
  {
    id:'blk-light-pulse',
    name:'Light Pulse',
    previewSurface:true,
    description:'Dynamic scene point-light envelope emitting synchronized illumination pulses via emitLight.',
    type:'feedback',role:'feedback',archetype:'aura-trail',element:'Light',scale:'small',playback:'once',duration:1.2,
    params:{
      intensity:num(8.0,0.5,20.0,'Peak Intensity','Peak point-light intensity.'),
      distance:num(11.0,2.0,30.0,'Light Range','Point-light falloff distance in metres.'),
      peakAt:num(0.22,0.05,0.9,'Peak At','Normalized time of peak light pulse.'),
      height:num(1.2,0,4.0,'Height','Vertical emitter offset in metres.'),
      flareSize:num(0.32,0,1.5,'Core Flare Size','Optional tiny flare sprite radius (0 = zero mesh).'),
      pulseHz:num(0,0,20.0,'Flicker Hz','Optional sinusoidal pulse flicker rate.')
    },
    anchors:{origin:[0,1.2,0]},
    events:[{at:0.22,type:'blast',power:0.7,span:0.25}],
    actions:['start','stop','fade'],
    budgets:stdBudgets(1,16,1)
  },
  {
    id:'blk-post-cue',
    name:'Post Cue',
    description:'Lightweight post-processing envelope driving whiteout, bloomSpike, and exposureBoost via emitPost.',
    type:'feedback',role:'feedback',archetype:'aura-trail',element:'Arcane',scale:'small',playback:'once',duration:1.0,
    params:{
      whiteout:num(0.55,0,1.0,'Whiteout','Peak screen flash whiteout 0..1.'),
      bloomSpike:num(2.0,0,5.0,'Bloom Spike','Peak additive bloom spike.'),
      exposureBoost:num(1.45,0.5,3.0,'Exposure Boost','Peak exposure multiplier.'),
      peakAt:num(0.35,0.05,0.9,'Peak At','Normalized time of peak post cue.'),
      markerGlow:num(0.35,0,1.0,'Marker Glow','Subtle halo marker visibility for standalone preview.')
    },
    anchors:{origin:[0,1.2,0]},
    events:[{at:0.35,type:'phase:PostCue',power:0.9,span:0.3}],
    actions:['start','stop','fade'],
    budgets:stdBudgets(1,16,1)
  }
].map(freezeBlock)

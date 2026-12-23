// Preserve each shader's original symbols and hash function. The lattice
// interpolation and its evaluation order are shared by every variant.
const lattice=(name,hash='hash')=>`float ${name}(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(${hash}(i),${hash}(i+vec2(1.,0.)),f.x),mix(${hash}(i+vec2(0.,1.)),${hash}(i+1.),f.x),f.y);}`
export const noise2d=lattice('noise')
export const n2=lattice('n2')
export const noise2=lattice('noise2')
export const fog=lattice('fog')
export const cloud2d=lattice('cloud')
export const classicNoise=lattice('noise2d','hsh')
export const frostNoise=lattice('grain','frost')
export const floorGrain=lattice('grain','rnd')
export const grain=lattice('grain')
export const dust=lattice('dust')
export const classicMist='float mist(vec2 p){return .56*noise2d(p)+.29*noise2d(p*2.15+1.)+.15*noise2d(p*4.4-3.);}'
export const frostCloud=`float cloud(vec2 p){
  mat2 m=mat2(1.74,1.17,-1.17,1.74);
  float s=.54*grain(p);
  p=m*p+4.3;
  s+=.275*grain(p);
  p=m*p+9.1;
  s+=.135*grain(p);
  return s+.05*grain(m*p+5.);
}`
export const noiseGrid1d='float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float z=i.x+73.*i.y;return mix(mix(hash(z),hash(z+1.),f.x),mix(hash(z+73.),hash(z+74.),f.x),f.y);}'

export const fbm3='float fbm(vec2 p){return .57*noise(p)+.29*noise(p*2.08+17.28)+.14*noise(p*4.77);}'
export const fbmVortex='float fbm(vec2 p){return n2(p)*.57+n2(p*2.13)*.29+n2(p*4.5)*.14;}'
export const fbmRot4=(fine=true)=>`float fbm(vec2 p){mat2 m=mat2(1.61,1.39,-1.39,1.61);float v=.55*noise(p);p=m*p+seed;v+=.27*noise(p);p=m*p;v+=.13*noise(p);${fine?'v+=.05*noise(m*p);':''}return v;}`

// Sample the shared 256-wide red atlas. The coarse water and elemental
// paths intentionally use different approximations for omitted octaves.
export function atlasFieldNoise(detailed,water=false){
  const scale=water?'*(1./256.)':'/256.'
  const tail=detailed?'m=r*m+11.25;v+=.13*N(m)+.06*N(r*m);return v;':
    water?'return v*1.234568;':'return v+.095;'
  return `float N(vec2 uv){
    vec2 f=fract(uv);
    return texture2D(atlas,(floor(uv)+f*f*(3.-2.*f)+.5)${scale}).r;
  }
  float V(vec2 m){
    const mat2 r=mat2(1.59,1.39,-1.39,1.59);
    float v=.55*N(m);m=r*m+18.47;
    v+=.26*N(m);
    ${tail}
  }`
}

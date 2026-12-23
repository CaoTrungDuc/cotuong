// Shared style/look contract: one canonical 0..3 index across JS and GLSL.
export const STYLE_INDEX={cinematic:0,natural:1,stylized:2,toon:3}
export function lookIndex(style){
  if(typeof style==='number')return style
  return STYLE_INDEX[style]??0
}

export const styleHelpers=`
bool isCinematic(float m){return m<.5;}
bool isNatural(float m){return m>=.5&&m<1.5;}
bool isStylized(float m){return m>=1.5&&m<2.5;}
bool isToon(float m){return m>=2.5;}
float stylePick(float m,float c,float n,float s,float t){return m<.5?c:m<1.5?n:m<2.5?s:t;}
`.trim()

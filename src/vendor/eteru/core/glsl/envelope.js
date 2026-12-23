// Play envelope helpers and shader main() wrapper for finite one-shot fades.
export const envelopeGate='float gate(float t,float a,float b,float c,float d){return smoothstep(a,b,t)*(1.-smoothstep(c,d,t));}'
export const envelopeBell='float bell(float x){return smoothstep(0.,.15,x)*(1.-smoothstep(.85,1.,x));}'

export const shaderMain=/\bvoid\s+main\s*\(\s*(?:void)?\s*\)/

export function wrapPlayEnvelope(fragmentShader){
  if(fragmentShader.includes('uPlayEnvelope'))return fragmentShader
  return 'uniform float uPlayEnvelope;\n'+
    fragmentShader.replace(shaderMain,'void renderEffect()')+
    '\nvoid main(){ renderEffect(); gl_FragColor.a *= uPlayEnvelope; }'
}

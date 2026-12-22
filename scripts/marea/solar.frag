// MAREA solar bake (tarde 0.5, night 1.0 from day.webp). Copied from the owner lab (hero-lab/solar.frag) with ONE change:
// the hard rectangle around the houses (x .414-.8 / y > .495 forced "not sky"; x .412-.805 moved the waterline to y .752)
// is gone. It treated the picture inside the box differently from outside and showed as a lighter halo in tarde.
// The sky mask below is the colour test alone, the waterline the plain one: the houses already read as land by colour.
// Stage B2 (odd/tasks/b-luna-real.md): the night has no painted moon (disc, halo, texture) and no moon glint on the water; the real moon
// is its own layer (hero-moon.tsx). Every removed term is multiplied by (1.-night), so tarde (night = 0) is the same as before.
precision highp float;
uniform sampler2D photo;
uniform float phase;
in vec2 uv;
out vec4 pixel;
float hash(vec2 p){
 vec3 q=fract(p.xyx*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
 mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float pane(vec2 center, vec2 radius){
 vec2 d=abs((uv*vec2(1921.,819.)-center)/radius);
 return (1.-smoothstep(.84,1.08,max(d.x,d.y)))*smoothstep(.04,.15,min(d.x,d.y));
}
float windowLight(float x,float y){
 return pane(vec2(x,y),vec2(10.,12.));
}
void main(){
 vec2 p=uv;
 vec3 c=texture(photo,p).rgb;
 float lum=dot(c,vec3(.24,.63,.13));
 float sky=1.-smoothstep(.37,.65,p.y);
 if(p.y>.37){
  sky*=smoothstep(.04,.23,c.b-c.r+.18*lum)*smoothstep(.47,.8,c.b);
 }
 float night=step(.75,phase);
 float water=smoothstep(.665,.704,p.y);
 float height=clamp(p.y*1.85,0.,1.);
 vec2 body=vec2(.607,.423);
 vec2 pos=vec2(2.345,1.)*(p-mix(body,vec2(.654,.164),night));
 float d=length(pos);
 float rays=noise(p*vec2(5.,65.))*.05+noise(p*vec2(10.,89.))*.016;
 float clouds=clamp((c.r-.15-p.y*.65)*.42,0.,.36);
 float oldSun=length((p-vec2(.654,.164))*vec2(2.345,1.));
 clouds*=smoothstep(.08,.27,oldSun);
 vec3 sunset=mix(vec3(.30,.35,.59),vec3(1.,.63,.35),smoothstep(-.1,.78,height));
 sunset+=vec3(.35,.30,.08)*(clouds+rays)*1.8+vec3(.27,.31,.12)*exp(-3.6*d);
 vec3 dusk=c*vec3(.93,.54,.33)+lum*vec3(.15,.13,.08)+vec3(.058,.023,.043);
 dusk+=vec3(.21,.088,.018)*exp(-3.2*d);
 vec3 moon=mix(vec3(.012,.031,.093),vec3(.15,.28,.42),height);
 moon+=vec3(.2,.33,.47)*(clouds+rays)*.45;
 vec2 cell=p*vec2(210.,90.);
 float star=step(.976,hash(floor(cell)))*(1.-smoothstep(.01,.13,length(fract(cell)-.5)));
 moon+=star*(1.-height)*.84;
 vec3 air=mix(sunset,moon,night);
 air+=vec3(1.,.68,.17)*(.45*exp(-12.*d)+.42*exp(-34.*d))*(1.-night);
 air=mix(air,vec3(1.,1.,.89),(1.-smoothstep(.029,.031,d))*(1.-night));
 vec3 land=mix(dusk,c*vec3(.18,.265,.41)+vec3(.006,.014,.04),night);
 vec3 sea=mix(vec3(.23,.09,.087)+vec3(1.,.62,.34)*pow(lum,1.65),vec3(.006,.029,.075)+vec3(.17,.30,.46)*lum*lum,night);
 float glint=pow(lum,3.)*exp(-abs(pos.x+(noise(p*vec2(30.,340.))-.5)*.09)*13.);
 sea+=glint*vec3(1.,.89,.47)*(1.-night);
 float w=windowLight(851.,426.)+windowLight(908.,426.)+windowLight(1035.,427.)+windowLight(1093.,427.)+windowLight(1237.,425.)+windowLight(1293.,425.)+windowLight(1400.,426.)+windowLight(1454.,426.);
 w+=pane(vec2(853.,492.),vec2(17.,12.))+pane(vec2(1094.,492.),vec2(17.,12.))+pane(vec2(1295.,492.),vec2(17.,12.))+pane(vec2(1455.,492.),vec2(17.,12.));
 vec3 light=vec3(1.,.62,.19);
 float reflected=0.;
 for(int i=0;i<4;i++){
   float x=vec4(.444,.568,.674,.757)[i];
   reflected+=exp(-abs(p.x-x+.024*(noise(p*vec2(52.,364.))-.5))*92.);
 }
 sea+=light*reflected*pow(lum,2.)*1.55*night*clamp((1.-p.y)*4.,0.,1.);
 vec3 color=mix(mix(land,air,sky),sea,water);
 color=mix(color,light+vec3(.15,.14,.12)*hash(floor(p*220.)),w*(.35+.65*night));
 pixel=vec4(color,1.);
}

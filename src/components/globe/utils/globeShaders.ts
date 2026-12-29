// Full-screen orthographic ray/sphere intersection. The overlay uses the
// same east/up/front basis, so labels and bands stay locked to the map.
export const vertexShader = `#version 300 es
void main() {
  vec2 p = vec2(float(gl_VertexID == 1), float(gl_VertexID == 2));
  gl_Position = vec4(p * 4. - 1., 0., 1.);
}`

export const fragmentShader = `#version 300 es
precision highp float;
uniform sampler2D dayMap, nightMap, atlas, clouds;
uniform vec3 view, sun;
uniform vec2 center;
uniform float radius, seconds;
uniform bool atmosphere;
out vec4 color;
const float PI = 3.14159265359;

// Smooth value noise breaks up regular wave crests into patches of glint.
float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031,.11369,.13787));
  q += dot(q, q.yzx + 19.19);
  return fract((q.x + q.y) * q.z);
}
float swell(vec2 xy) {
  vec2 cell = floor(xy);
  vec2 f = smoothstep(vec2(0.),vec2(1.),fract(xy));
  return mix(mix(hash(cell),hash(cell+vec2(1.,0.)),f.x),
             mix(hash(cell+vec2(0.,1.)),hash(cell+1.),f.x),f.y);
}

// Short swells perturb the reflection, never the geographic coordinates.
// Sample in globe space so the highlights remain attached to the ocean.
float oceanGlint(vec3 n, float light) {
  vec3 halfway = (view + sun) / max(.001, length(view + sun));
  float reflection = max(0., dot(n, halfway));
  if (reflection < .78 || light < -.05) return 0.;
  vec2 water = vec2(n.x-.75*n.z, n.y+.14*n.x+.06*n.z);
  float rolling = swell(water * vec2(16.,24.) + vec2(seconds*.17,0.));
  float ripples = swell(water*vec2(56.,183.) + vec2(rolling, 1.7*rolling - seconds*1.27));
  float highlights = smoothstep(.47,.98, ripples*.8 + rolling*.2);
  return smoothstep(-.05,.18,light) *
    (.115 * pow(reflection, 65.) + (.045 + .31 * highlights) * pow(reflection, 24.));
}

void main() {
  vec2 p = (gl_FragCoord.xy - center) / radius;
  float d = length(p);
  vec3 east = normalize(vec3(view.z, 0., -view.x));
  vec3 north = cross(view,east);
  vec3 tangent = p.x*east + p.y*north;
  float sunAtEdge = dot(tangent,sun) / max(d, .001);
  float key = smoothstep(-.25,.66,sunAtEdge);
  float dusk = 1. - smoothstep(.0,.28,abs(sunAtEdge));
  vec3 sky = mix(vec3(.065,.185,.55), vec3(.24,.68,1.), key);
  sky = mix(sky,vec3(1.,.48,.18),dusk*.68);

  if (d > 1.) {
    float height = d - 1.;
    float haze = (.31*exp(-height*12.) + .72*exp(-height*64.) + .65*exp(-height*270.))
                 * (.29 + .71*key + .25*dusk);
    float inset = min(center.x - abs(gl_FragCoord.x-center.x), center.y - abs(gl_FragCoord.y-center.y));
    haze *= smoothstep(0., max(1., .09*radius), inset);
    color = vec4(sky + vec3(.46,.29,.10)*exp(-height*170.), min(1., haze));
    return;
  }

  float z = sqrt(max(0.,1.-d*d));
  vec3 normal = normalize(tangent + z*view);
  vec2 uv = vec2(.5 + atan(normal.x,normal.z)/(2.*PI), .5 - asin(clamp(normal.y,-1.,1.))/PI);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  dx.x -= round(dx.x);
  dy.x -= round(dy.x);

  float light = dot(normal, sun);
  float daylight = smoothstep(-.115,.145,light);
  float twilight = 1.-smoothstep(.0,.17,abs(light));
  float exposure = .58 + .42 * sqrt(max(0.,light));
  vec3 earth = textureGrad(dayMap, uv, dx, dy).rgb;
  vec2 map = textureGrad(atlas, uv, dx, dy).rg;
  float lights = textureGrad(nightMap, uv, dx, dy).r;
  float relief = earth.r - textureLod(dayMap, uv, 2.4).r;
  vec3 ocean = vec3(.012,.10,.21) + vec3(.17,.42,.63)*earth.b;
  if (atmosphere && map.r < .98) ocean += vec3(.82,.96,1.)*oceanGlint(normal, light);
  vec3 land = earth * vec3(.73,.80,.81) + vec3(.042,.113,.16) + .37*relief;
  vec3 lit = mix(ocean,land,map.r) * exposure;
  vec3 dark = vec3(.007,.021,.054) + map.r * (vec3(.012,.036,.064)+.08*earth.g);
  vec3 surface = mix(dark,lit,daylight);
  surface += map.g * mix(vec3(.046,.073,.115),vec3(.16,.20,.21),daylight);

  // Street lights become visible as twilight deepens.
  float glow = max(0.,textureLod(nightMap,uv,2.).r-.075);
  vec3 lamps = vec3(1.,.65,.28)*max(0., lights-.05)*2.62 + vec3(.97,.45,.115)*glow;
  surface += lamps * (1.-smoothstep(-.23,.055,light));

  if (atmosphere) {
    // Drift cloud cover at different rates across latitudes. Slight parallax
    // and a displaced shadow separate the deck from the underlying terrain.
    float belt = sin(10.*normal.y);
    vec2 flow = vec2(-seconds/720. + .008*sin(seconds*.13 + 3.*belt), .002*cos(seconds*.21 + uv.x*8.*PI));
    vec3 deck = normalize(normal + view * (.007 / (z+.10)));
    vec2 cloudUV = vec2(.5+atan(deck.x,deck.z)/(2.*PI),.5-asin(clamp(deck.y,-1.,1.))/PI)+flow;
    float density = textureGrad(clouds, cloudUV, dx, dy).r;
    float shadow = textureGrad(clouds, cloudUV + .0035*vec2(dot(sun,east),-dot(sun,north)), dx, dy).r;
    surface *= 1. - .28*daylight*shadow;
    vec3 vapor = mix(vec3(.13,.20,.32), vec3(.94,.97,1.)*(.35+.65*exposure),daylight);
    vapor = mix(vapor, vec3(1.,.68,.42), .63 * twilight);
    float opacity = pow(density,1.15) * (.45+.51*daylight);
    surface = mix(surface, vapor, opacity);
  }

  // Warm, thin sunset band and a cooler, dimmer limb on the night side.
  surface += vec3(.125,.046,.009)*twilight;
  surface += sky * pow(1.-z,2.7) * (.36 + .48*key);
  surface += mix(sky,vec3(1.),.54) * pow(1.-z,14.) * (.32 + .71*key);
  color = vec4(surface,1.);
}`

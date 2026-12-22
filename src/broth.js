// The soup uses a planar UV projection 690 units wide. Coordinates and the
// view direction are local to the bowl even after glTF mesh quantization.
const vertexBasis = `
  soupEye = normalize(vec3(modelViewMatrix[0].z, modelViewMatrix[1].z, modelViewMatrix[2].z));
  soupRight = normalize(vec2(modelViewMatrix[0].x, modelViewMatrix[2].x));
`;

const surface = `
  vec2 p = (vMapUv - .5) * 690.;
  vec2 db = p - vec2(248.,85.);
  vec2 ds = p - vec2(23.36,-203.);
  float rb = length(db), rs = length(ds);
  float rimDistance = 333. - length(p);
  float wet = smoothstep(0.,16.,rimDistance);
  float phase = 1.34 * soupTime;
  float ballY = 7. + 1.8 * sin(phase);
  float waterline = sqrt(58.7*58.7 - ballY*ballY);
  float d = rb - waterline;
  float leafDist = length((p-vec2(-171.,-2.))*vec2(1.,.69));
  float fade = mix(.14,1.,smoothstep(54.,116.,leafDist)) * smoothstep(0.,20.,d) * smoothstep(5.,24.,rs) * wet;
  vec2 convection = vec2(sin(.71*soupTime + p.y*.028), cos(.62*soupTime + p.x*.018));
  vec2 swell = vec2(sin(.025*p.x+.012*p.y-.82*soupTime), sin(.026*p.y-.017*p.x+.73*soupTime));
  vec2 shift = (convection*.57 + swell*1.46) * fade;
  vec2 slope = (swell*.009 + convection*.004) * wet;
  float slosh = cos(.033*p.x+.017*p.y-3.4*soupTime);
  slope += vec2(.033,.017)*wet*soupSway*slosh;

  // Capillary waves die away rapidly outside each contact line.
  slope += db/max(rb,1.) * (.12*exp(-abs(d)*.23) + .031*cos(.34*d-phase*2.)*exp(-abs(d)*.033));
  slope += ds/max(rs,1.) * (.13*exp(-abs(rs-6.)*.23) + .022*cos(.55*rs-1.22*soupTime)*exp(-rs*.07));
  slope += p/333. * .014 * cos(.37*rimDistance-1.1*soupTime) * exp(-abs(rimDistance)*.071);
  vec2 lens = (texture2D(normalMap,vNormalMapUv + shift/690.).xy * 2. - 1.) * normalScale;
  vec3 waterN = normalize(vec3(lens + slope,1.));
  vec3 nLocal = waterN.xzy;
  vec3 reflected = reflect(-soupEye,nLocal);
  vec3 through = refract(-soupEye,nLocal,.7502);

  // Sample the suspended particles at two optical depths. The surface
  // remains sharp, the deeper layer is attenuated and refracted.
  vec2 underUV = vMapUv + (shift + fade * (through.xz * 15. + slope * 43.)) / 690.;
  vec3 stock = texture2D(map, underUV).rgb;
  vec3 deep = texture2D(map, underUV+through.xz*wet*.041, 2.).rgb;
  stock = mix(stock, deep, .32*fade);
  float across = dot(p,soupRight);
  vec2 away = vec2(-soupRight.y,soupRight.x);
  float nearSide = dot(p,away);
  stock *= mix(vec3(.761,.648,.42),vec3(1.086,1.15,1.11),smoothstep(-290.,220.,across+nearSide*.45));
  vec2 contactOffset = db-vec2(30.,15.);
  stock *= 1.-.146*exp(-dot(contactOffset,contactOffset)/4790.);

  // Refract the submerged portion of the knedel along the viewing ray.
  vec3 ballCentre = vec3(-db.x,ballY,-db.y);
  float trace = max(0.,dot(through,ballCentre));
  float b2 = max(0.,dot(ballCentre,ballCentre)-trace*trace);
  float intercept = max(0.,trace-sqrt(max(0.,3445.-b2)));
  float submerged = (1.-smoothstep(48.,66.,sqrt(b2))) * smoothstep(-5.,14.,trace);
  stock = mix(stock,vec3(.46,.229,.032),submerged*.68*exp(-.034*intercept));
  diffuseColor.rgb *= stock;
`;

const optics = `
  float nv = clamp(dot(soupEye,nLocal),0.,1.);
  float fresnel = .0204 + .9796*pow(1.-nv,5.);
  vec2 ray = reflected.xz / max(.16,reflected.y);
  float wall = smoothstep(318.,350.,length(p+ray*48.));
  float focus = min(2.,.73+fresnel*9.);
  vec3 bounce = vec3(.95,.81,.57) * wall * (.085 + .116*max(0.,across/333.));
  float glint = min(1.,length(lens+slope)*5.2);

  // Broad studio reflections break into glints on the oil lenses, and
  // follow the key light instead of turning with the plate.
  float u = across + 16.*keyOffset + 129.*dot(nLocal.xz,soupRight);
  float v = nearSide + 126.*dot(nLocal.xz,away);
  float left = u + 246. - v*v*.00067;
  float right = u - 284. + v*v*.00087;
  float shine = (1.-smoothstep(21.,47.,abs(left+18.))) * exp(-pow(abs((v-14.)*.0061),2.));
  float strip = (1.-smoothstep(4.,26.,abs(right))) * exp(-pow(abs((v+90.)*.0062),2.));
  float hot = clamp(.84 - .32*soupEye.y + .34*glint,0.,1.);
  bounce += vec3(1.,.95,.83) * (.397*shine + .145*strip) * hot;
  bounce += vec3(1.,.88,.59)*glint*glint*(.22*shine+.19*wall+.051);
  float windowLight = smoothstep(.7,.93,abs(dot(nLocal.xz / max(.0002,length(nLocal.xz)),soupRight)));
  float leafEdge = 1.-smoothstep(52.,111.,leafDist);
  bounce += vec3(1.,.968,.916)*windowLight*glint*(.081*leafEdge+.165*wall+.23*shine);
  bounce *= smoothstep(.5,9.,rimDistance);

  // Reflect the tilted skewer and the exposed part of the floating ball.
  vec2 axis = ray - vec2(.184,0.);
  float h = clamp(-dot(ds,axis)/max(.0001,dot(axis,axis)),0.,245.);
  float pole = (1.-smoothstep(0.,6.+h*.048,length(ds+h*axis))) * exp(-h*.016);
  float segment = max(0.,dot(ballCentre,reflected));
  float radius = length(ballCentre - segment*reflected);
  float mirror = (1.-smoothstep(42.,64.+segment*.105,radius))*exp(-segment*.016);
  bounce *= 1.-.83*mirror;
  bounce += vec3(1.,.84,.62)*(.169*pole+.081*mirror);
  float crest = exp(-abs(d-2.2+sin(.12*db.x)*.6)*.56)*(.61+.39*dot(db/max(rb,1.),soupRight));
  float ring = exp(-abs(rs-7.3)*.58) + .5*exp(-abs(rimDistance-2.8)*.75);
  bounce += vec3(1.,.88,.66)*(.42*crest+.23*ring);
  vec3 brothRadiance = totalDiffuse + totalEmissiveRadiance;
  float seam = exp(-abs(d-4.8)*.38);
  brothRadiance *= vec3(1.-.102*seam,1.-.154*seam,1.-.31*seam);
  outgoingLight = brothRadiance*(1.-min(.28,.62*fresnel)) +
    totalSpecular/(1.+totalSpecular*1.75) + bounce*focus;
`;

// The bowl shadows the stoneware even as the spoon and flag revolve.
// Leave the tight occlusion under the foot and utensil in the asset.
function shadowSaucer(saucer,keyOffset) {
  saucer.customProgramCacheKey = ()=>'bowl-penumbra-v1';
  saucer.onBeforeCompile = shader=>{
    shader.uniforms.keyOffset = keyOffset;
    const vary = 'varying vec2 plateRight; uniform float keyOffset;\n';
    shader.vertexShader = vary + shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      plateRight = normalize(vec2(modelViewMatrix[0].x, modelViewMatrix[2].x));
    `);
    shader.fragmentShader = vary + shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 bowlOffset = (vMapUv-.5)*1020.-vec2(-6.,92.);
      vec2 shadowAxis = plateRight*(146.-keyOffset*24.)+vec2(-plateRight.y,plateRight.x)*122.;
      float penumbra = 1.-smoothstep(130.,433.,length(bowlOffset-shadowAxis));
      diffuseColor.rgb *= 1.-vec3(.667,.742,.79)*penumbra;
    `);
  };
}

// Keep the GLB usable in standard PBR viewers. Inside the site the same
// material can show the liquid without a second render pass or framebuffer.
export function animateBroth(pivot) {
  const keyOffset = {value:0};
  const sway = {value:0};
  shadowSaucer(pivot.getObjectByName('Stoneware_saucer').material,keyOffset);
  const mesh = pivot.getObjectByName('Golden_chicken_broth');
  const broth = mesh.material;
  const ball = pivot.getObjectByName('Knedel');
  const height = ball.position.y;
  const time = {value:0};
  broth.normalMap.anisotropy = 4;
  broth.roughness = .246;
  broth.customProgramCacheKey = ()=>'chicken-broth-v1';
  broth.onBeforeCompile = shader=>{
    shader.uniforms.soupTime = time;
    shader.uniforms.keyOffset = keyOffset;
    shader.uniforms.soupSway = sway;
    shader.uniforms.soupUnit = {value:1/(1168*mesh.scale.y)};
    const basis = 'varying vec3 soupEye; varying vec2 soupRight;\n';
    const dynamics = 'uniform float soupTime,soupSway,keyOffset;\n';
    shader.vertexShader = basis + dynamics + 'uniform float soupUnit;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        ${vertexBasis}
        vec2 loc = (vMapUv-.5)*690.;
        float freeSurface = 1.-smoothstep(280.,328.,length(loc));
        transformed.y += soupUnit*soupSway*freeSurface*sin(dot(loc,vec2(.033,.017))-3.4*soupTime);
      `);
    shader.fragmentShader = basis + dynamics + shader.fragmentShader
      .replace('#include <map_fragment>',surface)
      .replace('#include <normal_fragment_maps>','normal = normalize(tbn * waterN);')
      .replace('#include <opaque_fragment>',optics+'\n#include <opaque_fragment>');
  };
  return (t,dt,x,speed)=>{
    time.value=t;
    keyOffset.value=x+.195*Math.sin(t*.74);
    const target=Math.min(.82,.09+.103*Math.abs(speed));
    sway.value+=(target-sway.value)*(1-Math.exp(-dt*(target>sway.value?6:1.75)));
    ball.position.y=height+1.8/1168*Math.sin(1.34*t);
  };
}

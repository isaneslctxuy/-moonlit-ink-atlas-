import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Texture,
  DoubleSide,
  FogExp2,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  NormalBlending,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer
} from "three";
import type { AtlasTheme, GraphData, GraphNode, NodeStyle } from "./types";
import { isAtmosphereV2Active } from "./themes";

const NODE_STYLE_CODE: Record<NodeStyle, number> = {
  "celestial-star": 0,
  "ink-drop": 1,
  "mineral-gem": 2,
  "woodblock-dot": 3
};

const MANSION_WIDTHS = [12, 9, 15, 5, 5, 18, 11, 10, 12, 17, 7, 11, 9, 16, 5, 8, 15, 9, 16, 10, 18, 9, 16, 10, 17, 12, 9, 11];
const MANSION_NAMES = "角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸";
const DIRECTION_NAMES = ["子", "卯", "午", "酉"];
const POSTER_TIME = 12.0;

const NODE_VERT = /* glsl */ `attribute float aSize;attribute float aTime;attribute float aHighlight;attribute float aTier;attribute float aSeed;attribute vec3 aColor;uniform float uPixelRatio;uniform float uCutoff;uniform float uRevealWindow;uniform float uScaleMult;uniform float uV2;varying vec3 vColor;varying float vAlpha;varying float vReveal;varying float vHighlight;varying float vTier;varying float vSeed;varying float vAge;void main(){float vis=step(aTime,uCutoff+0.0001);float age=max(0.0,uCutoff-aTime);float fadeIn=smoothstep(0.0,max(0.015,uRevealWindow),age);vReveal=vis*(1.0-fadeIn);vAlpha=vis*mix(0.25,1.0,fadeIn);if(uV2>0.5&&aTier<0.5)vAlpha*=0.72;vColor=aColor;vHighlight=aHighlight;vTier=aTier;vSeed=aSeed;vAge=age;vec4 mvPos=modelViewMatrix*vec4(position,1.0);float dist=max(35.0,-mvPos.z);float boost=mix(1.0,1.55,aHighlight)+vReveal*0.65;float hubBoost=(uV2>0.5&&aTier>1.5)?1.6 : 1.0;float maxSize=(uV2>0.5&&aTier>1.5)?96.0 : 68.0;gl_PointSize=clamp(aSize*uScaleMult*boost*hubBoost*uPixelRatio*(260.0/dist),3.0,maxSize)*vis;gl_Position=projectionMatrix*mvPos;}`;

const NODE_FRAG = /* glsl */ `uniform int uNodeStyle;uniform vec3 uHaloColor;uniform float uHaloOpacity;uniform vec3 uRevealColor;uniform float uIsLight;uniform float uV2;uniform float uRipple;uniform float uRippleSpan;uniform vec3 uRippleColor;varying vec3 vColor;varying float vAlpha;varying float vReveal;varying float vHighlight;varying float vTier;varying float vSeed;varying float vAge;void main(){if(vAlpha<=0.005)discard;vec2 p=gl_PointCoord-vec2(0.5);float r=length(p)*2.0;if(r>1.0)discard;float core=0.0;float halo=0.0;if(uNodeStyle==0){core=smoothstep(0.42,0.08,r);float spike=exp(-abs(p.x)*14.0)*exp(-abs(p.y)*4.5)+exp(-abs(p.y)*14.0)*exp(-abs(p.x)*4.5);core=clamp(core+spike*0.35,0.0,1.0);if(uV2>0.5){float flare=exp(-abs(p.x)*22.0)*smoothstep(1.0,0.1,abs(p.y))+exp(-abs(p.y)*22.0)*smoothstep(1.0,0.1,abs(p.x));core=clamp(core+flare*(vTier>1.5?0.85 : 0.25),0.0,1.0);}halo=smoothstep(1.0,0.18,r)*uHaloOpacity;}else if(uNodeStyle==1){float rr=r;if(uV2>0.5){float ang=atan(p.y,p.x);float wob=0.06*sin(ang*5.0+vSeed)+0.04*sin(ang*9.0-vSeed*1.7);rr=r/(1.0+wob);core=smoothstep(0.56,0.14,rr);halo=smoothstep(1.0,0.35,rr)*0.18+smoothstep(1.0,0.6,rr)*0.10;halo+=smoothstep(1.0,0.25,rr)*(uHaloOpacity*0.55);}else{core=smoothstep(0.56,0.14,r);halo=smoothstep(1.0,0.25,r)*(uHaloOpacity*0.85);}}else if(uNodeStyle==2){float diamond=(abs(p.x)+abs(p.y))*2.0;core=smoothstep(0.62,0.18,diamond);halo=smoothstep(1.0,0.22,r)*uHaloOpacity;}else{core=smoothstep(0.48,0.22,r);float ring=smoothstep(0.84,0.72,r)*smoothstep(0.58,0.70,r);halo=ring*0.55+smoothstep(1.0,0.45,r)*(uHaloOpacity*0.5);}vec3 col=mix(uHaloColor,vColor,clamp(core*1.15,0.0,1.0));col=mix(col,uRevealColor,clamp(vReveal*0.85,0.0,1.0));if(vHighlight>0.5){col=mix(col,uIsLight>0.5?vec3(0.08,0.13,0.18): vec3(0.96,0.98,1.0),0.35);}float alpha=clamp(max(core,halo),0.0,1.0)*vAlpha;if(uV2>0.5&&uRipple>0.5){float t=clamp(vAge/max(0.01,uRippleSpan),0.0,1.0);float radius=mix(0.18,0.98,t);float ring=smoothstep(0.10,0.0,abs(r-radius))*(1.0-t);float ring2=smoothstep(0.07,0.0,abs(r-radius*0.62))*(1.0-t)*0.5;col=mix(col,uRippleColor,clamp(ring+ring2,0.0,1.0)*0.8);alpha=max(alpha,(ring+ring2)*vAlpha*0.9);}gl_FragColor=vec4(col,alpha);}`;

const LINK_VERT = /* glsl */ `attribute float aTime;attribute float aHighlight;attribute float aT;uniform float uCutoff;uniform float uBaseOpacity;uniform float uHighlightOpacity;uniform float uV2;uniform float uTime;uniform float uTravel;varying float vAlpha;varying float vHighlight;varying float vT;void main(){float vis=step(aTime,uCutoff+0.0001);vHighlight=aHighlight;vT=aT;float taper=(uV2>0.5)?mix(0.7,1.0,sin(aT*3.14159265)): 1.0;float travel=1.0;if(uTravel>0.5&&aHighlight>0.5){float pulse=fract(uTime*0.18);travel=0.82+0.28*smoothstep(0.12,0.0,abs(aT-pulse));}vAlpha=vis*mix(uBaseOpacity,uHighlightOpacity,aHighlight)*taper*travel;if(aHighlight>0.5&&uV2>0.5)vAlpha=min(1.0,vAlpha*1.08);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;

const LINK_FRAG = /* glsl */ `uniform vec3 uColor;uniform vec3 uHighlightColor;varying float vAlpha;varying float vHighlight;void main(){if(vAlpha<=0.003)discard;vec3 col=mix(uColor,uHighlightColor,vHighlight);gl_FragColor=vec4(col,vAlpha);}`;

const MOON_VERT = /* glsl */ `varying vec2 vUv;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(0.0,0.0,0.0,1.0);mv.xy+=position.xy*63.0;gl_Position=projectionMatrix*mv;}`;

const MOON_FRAG = /* glsl */ `uniform vec3 uMoonColor;uniform vec3 uHaloColor;uniform float uOpacity;uniform float uTime;uniform float uStyle;varying vec2 vUv;void main(){vec2 p=(vUv-0.5)*2.0;float r=length(p);float disc=smoothstep(0.30,0.285,length(p-vec2(-0.03,0.0)));float cut=smoothstep(0.275,0.26,length(p-vec2(0.075,0.052)));float moon=disc*(1.0-cut);if(uStyle>0.5){moon=smoothstep(0.30,0.285,r);}float halo=smoothstep(0.44,0.08,r)*(0.28+0.03*sin(uTime*0.25));float ring1=smoothstep(0.010,0.0,abs(r-0.34))*0.16;float ring2=smoothstep(0.008,0.0,abs(r-0.40))*0.08;float edge=smoothstep(0.45,0.30,r);vec3 col=mix(uHaloColor,uMoonColor,moon);float a=max(moon,halo+ring1+ring2)*uOpacity*edge;if(r>=0.45||a<0.003)discard;gl_FragColor=vec4(col,a);}`;

const QUAD_VERT = /* glsl */ `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;

const MIST_FRAG = /* glsl */ `uniform float uTime;uniform float uOpacity;uniform float uOctaves;uniform vec3 uColorA;uniform vec3 uColorB;varying vec2 vUv;float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),u.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),u.x),u.y);}float fbm(vec2 p){float s=0.0;float a=0.5;for(int i=0;i<3;i++){if(float(i)>=uOctaves)break;s+=a*vnoise(p);p=p*2.07+vec2(1.7,9.2);a*=0.5;}return s;}void main(){vec2 uv=vUv;vec2 warp=vec2(uv.x+uTime*0.01,uv.y);float n=fbm(warp*3.4);n=fbm(warp*2.2+n);float band=smoothstep(0.62,0.08,uv.y)*(0.55+0.45*smoothstep(0.0,0.22,uv.x)*smoothstep(1.0,0.78,uv.x));float a=n*band*uOpacity;if(a<0.01)discard;vec3 col=mix(uColorA,uColorB,n);gl_FragColor=vec4(col,a);}`;


const MOUNTAIN_FRAG = /* glsl */ `uniform vec3 uColor;uniform float uAlpha;uniform float uSeed;uniform float uBase;uniform float uAmp;uniform float uSharp;uniform float uSoft;uniform float uParallax;uniform float uMistY;uniform float uMistAmt;uniform vec3 uWash;uniform float uWashAmt;uniform vec3 uMistColor;varying vec2 vUv;float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),u.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),u.x),u.y);}float ridge(float x,float seed){float s=0.0,amp=0.5,fr=1.0,norm=0.0;for(int i=0;i<5;i++){float n=vnoise(vec2(x*fr+seed*0.1,seed*0.37));n=1.0-abs(2.0*n-1.0);s+=amp*n*n;norm+=amp;amp*=0.5;fr*=2.1;}return s/norm;}void main(){float env=smoothstep(0.0,0.12,vUv.x)*smoothstep(1.0,0.88,vUv.x);float ridgeY=uBase-pow(ridge(vUv.x*6.0+uParallax,uSeed),uSharp)*uAmp*env;float body=1.0-smoothstep(ridgeY,ridgeY+uSoft,vUv.y);float fade=smoothstep(0.0,0.18,vUv.y);float a=body*fade*uAlpha;vec3 col=mix(uColor,uWash,uWashAmt);if(uMistAmt>0.0){float band=smoothstep(0.045,0.0,abs(vUv.y-uMistY));a=max(a,band*uMistAmt*0.72);col=mix(col,uMistColor,band*0.85);}if(a<0.01)discard;gl_FragColor=vec4(col,a);}`;

const GLYPH_VERT = /* glsl */ `attribute vec2 aCorner;uniform float uSize;varying vec2 vUv;varying float vKind;attribute float aKind;void main(){vUv=uv;vKind=aKind;vec4 mv=modelViewMatrix*vec4(position,1.0);mv.xy+=aCorner*uSize;gl_Position=projectionMatrix*mv;}`;

const GLYPH_FRAG = /* glsl */ `uniform sampler2D uAtlas;uniform vec3 uColor;varying vec2 vUv;varying float vKind;void main(){vec4 tex=texture2D(uAtlas,vUv);float a=tex.a*(vKind>0.5?0.60 : 0.46);if(a<0.02)discard;gl_FragColor=vec4(uColor,a);}`;

export interface SceneCallbacks {
  onHoverNode?: (node: GraphNode | null) => void;
  onSelectNode?: (node: GraphNode | null) => void;
}

export interface SceneOptions {
  lowPowerMode: boolean;
  showHubLabels: boolean;
  maxHubLabels: number;
  showLinks: boolean;
  guofengV2Atmosphere?: boolean;
}

function applyCssProps(el: HTMLElement, props: Record<string, string>): void {
  el.setCssProps(props);
}

function hash01(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function makeQuad(width: number, height: number): BufferGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array([-hw, -hh, 0, hw, -hh, 0, hw, hh, 0, -hw, hh, 0]), 3));
  geo.setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  return geo;
}

export class AtlasWebGLScene {
  private container: HTMLElement;
  private labelLayer: HTMLElement;
  private renderer: WebGLRenderer;
  private scene: Scene;
  private camera: PerspectiveCamera;
  private data: GraphData;
  private theme: AtlasTheme;
  private callbacks: SceneCallbacks;
  private options: SceneOptions;

  private nodePoints: Points | null = null;
  private nodeMat: ShaderMaterial | null = null;
  private nodeGeo: BufferGeometry | null = null;
  private nodeHighlightAttr: BufferAttribute | null = null;

  private linkLines: LineSegments | null = null;
  private linkMat: ShaderMaterial | null = null;
  private linkGeo: BufferGeometry | null = null;
  private linkHighlightAttr: BufferAttribute | null = null;
  private linkVertsPerLink = 2;

  private celestialGroup: Group | null = null;
  private dustPoints: Points | null = null;
  private inkMountainGroup: Group | null = null;
  private glyphTexture: Texture | null = null;
  private moonMat: ShaderMaterial | null = null;
  private moonMesh: Mesh | null = null;
  private backdropTexture: CanvasTexture | null = null;
  private mistMat: ShaderMaterial | null = null;
  private mountainMats: ShaderMaterial[] = [];
  private dustMat: ShaderMaterial | null = null;

  private cutoffTime = 1.0;
  private hoveredIndex = -1;
  private selectedIndex = -1;
  private sceneTime = 0;
  private lastTick = 0;
  private posterFrozen = false;

  private target = new Vector3(0, 0, 0);
  private desiredTarget = new Vector3(0, 0, 0);
  private theta = 0.65;
  private phi = 1.18;
  private radius = 420;
  private desiredTheta = 0.65;
  private desiredPhi = 1.18;
  private desiredRadius = 420;

  private isDragging = false;
  private isPanning = false;
  private dragMoved = false;
  private lastX = 0;
  private lastY = 0;

  private rafId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private labelEls: Map<number, HTMLElement> = new Map();
  private topHubIndices: number[] = [];
  private boundListeners: Array<() => void> = [];

  constructor(
    container: HTMLElement,
    data: GraphData,
    theme: AtlasTheme,
    options: SceneOptions,
    callbacks: SceneCallbacks = {}
  ) {
    this.container = container;
    this.data = data;
    this.theme = theme;
    this.options = options;
    this.callbacks = callbacks;

    const canvas = this.container.createEl("canvas", { cls: "mia-canvas" });
    const low = options.lowPowerMode;
    const gl = canvas.getContext("webgl2", {
      antialias: !low,
      alpha: true,
      powerPreference: low ? "low-power" : "high-performance"
    });
    if (!gl) throw new Error("WebGL2 unavailable.");

    this.renderer = new WebGLRenderer({ canvas, context: gl, antialias: !low, alpha: true });
    this.applyPixelRatio();

    this.labelLayer = this.container.createEl("div", { cls: "mia-label-layer" });

    this.scene = new Scene();
    this.camera = new PerspectiveCamera(48, 1, 1, 4000);

    this.computeTopHubs();
    this.applySceneBackdrop();
    this.applyLabelTheme();
    this.buildCelestialAndDust();
    this.buildInkMountains();
    this.buildGraphGeometry();
    this.resetCamera(true);
    this.handleResize();
    this.bindEvents();
    this.startLoop();
  }

  private v2On(): boolean {
    return isAtmosphereV2Active(this.theme, this.options.guofengV2Atmosphere !== false);
  }

  private applyPixelRatio(): void {
    const mountainsOn = this.v2On() && Boolean(this.theme.v2?.mountains.enabled);
    const cap = this.options.lowPowerMode ? 1.25 : mountainsOn ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  }

  private computeTopHubs(): void {
    const indices = this.data.nodes.map((_, i) => i);
    indices.sort((a, b) => this.data.nodes[b].degree - this.data.nodes[a].degree);
    this.topHubIndices = indices.slice(0, Math.max(0, this.options.maxHubLabels));
  }

  private applySceneBackdrop(): void {
    const { scene: sc } = this.theme;
    const bgProps = {
      "--mia-bg-top": sc.backgroundTop,
      "--mia-bg-bottom": sc.backgroundBottom,
      "--mia-slider-accent": this.theme.mode === "light" ? "#5C564C" : "#9BC4CB"
    };
    applyCssProps(this.container, bgProps);
    const host = this.container.parentElement;
    if (host) applyCssProps(host, bgProps);
    this.renderer.setClearColor(new Color(sc.backgroundBottom), 1);
    this.scene.background = this.buildBackdropTexture(sc.backgroundTop, sc.backgroundBottom);
    this.scene.fog = new FogExp2(new Color(sc.fogColor).getHex(), sc.fogDensity);
  }

  private buildBackdropTexture(top: string, bottom: string): CanvasTexture {
    const canvas = createEl("canvas");
    canvas.width = 2;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, top);
      grad.addColorStop(1, bottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 2, 256);
    }
    this.backdropTexture?.dispose();
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.needsUpdate = true;
    this.backdropTexture = tex;
    return tex;
  }

  private applyLabelTheme(): void {
    const { labels } = this.theme;
    const fontStack =
      labels.fontFamily === "serif"
        ? "Georgia, 'Songti SC', 'Noto Serif CJK SC', serif"
        : "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    applyCssProps(this.labelLayer, {
      "--mia-label-color": labels.textColor,
      "--mia-label-bg": labels.pillBg,
      "--mia-label-border": labels.pillBorder,
      "--mia-label-font": fontStack
    });
  }

  private disposeMaterial(mat: unknown): void {
    if (!mat || typeof mat !== "object") return;
    if ("map" in mat) {
      const map = mat.map;
      if (map && typeof map === "object" && "dispose" in map && typeof map.dispose === "function") {
        map.dispose();
      }
    }
    if ("dispose" in mat && typeof mat.dispose === "function") {
      mat.dispose();
    }
  }

  private addLines(group: Group, positions: number[], color: string, opacity: number): void {
    if (positions.length === 0) return;
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
    group.add(
      new LineSegments(
        geo,
        new LineBasicMaterial({
          color: new Color(color),
          transparent: true,
          opacity,
          depthWrite: false
        })
      )
    );
  }

  private disposeGroup(group: Group | null): void {
    if (!group) return;
    group.traverse((obj) => {
      if ("geometry" in obj && obj.geometry instanceof BufferGeometry) obj.geometry.dispose();
      if ("material" in obj && obj.material) this.disposeMaterial(obj.material);
    });
    this.scene.remove(group);
  }

  private disposeCelestial(): void {
    this.glyphTexture?.dispose();
    this.glyphTexture = null;
    this.moonMat = null;
    this.moonMesh = null;
    this.mistMat = null;
    this.dustMat = null;
    this.disposeGroup(this.celestialGroup);
    this.celestialGroup = null;
    if (this.dustPoints) {
      this.dustPoints.geometry.dispose();
      (this.dustPoints.material as ShaderMaterial).dispose();
      this.scene.remove(this.dustPoints);
      this.dustPoints = null;
    }
  }

  private disposeInkMountains(): void {
    this.mountainMats = [];
    this.disposeGroup(this.inkMountainGroup);
    this.inkMountainGroup = null;
  }

  private ringY(radius: number, plane: "floor" | "dome"): number {
    if (plane !== "dome") return -42;
    const t = Math.min(1, radius / 330);
    return -42 + 36 * (1 - t * t);
  }

  private pushCircle(
    out: number[],
    radius: number,
    y: number,
    segs: number,
    tiltX = 0,
    yLift = 0
  ): void {
    const cx = Math.cos(tiltX);
    const sx = Math.sin(tiltX);
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * Math.PI * 2;
      const a1 = ((s + 1) / segs) * Math.PI * 2;
      const p0x = Math.cos(a0) * radius;
      const p0z = Math.sin(a0) * radius;
      const p1x = Math.cos(a1) * radius;
      const p1z = Math.sin(a1) * radius;
      out.push(p0x, y + p0z * sx + yLift, p0z * cx);
      out.push(p1x, y + p1z * sx + yLift, p1z * cx);
    }
  }

  private buildArmillary(group: Group): void {
    const v2 = this.theme.v2;
    if (!v2?.armillary.enabled) return;
    const plane = v2.armillary.plane;
    const pos: number[] = [];
    const R = [330, 306, 272, 246];
    this.pushCircle(pos, R[0], this.ringY(R[0], plane), 180);
    this.pushCircle(pos, R[1], this.ringY(R[1], plane), 180);
    this.pushCircle(pos, R[2], this.ringY(R[2], plane), 160);
    this.pushCircle(pos, R[3], this.ringY(R[3], plane), 140);
    for (let deg = 0; deg < 360; deg++) {
      const a = (deg / 360) * Math.PI * 2;
      const inner = deg % 15 === 0 ? R[1] : deg % 5 === 0 ? R[1] + 10 : R[1] + 16;
      pos.push(Math.cos(a) * inner, this.ringY(inner, plane), Math.sin(a) * inner);
      pos.push(Math.cos(a) * R[0], this.ringY(R[0], plane), Math.sin(a) * R[0]);
    }
    const widthSum = MANSION_WIDTHS.reduce((s, n) => s + n, 0);
    let acc = 0;
    for (let i = 0; i < 28; i++) {
      const a = (acc / widthSum) * Math.PI * 2;
      pos.push(Math.cos(a) * R[2], this.ringY(R[2], plane), Math.sin(a) * R[2]);
      pos.push(Math.cos(a) * R[1], this.ringY(R[1], plane), Math.sin(a) * R[1]);
      acc += MANSION_WIDTHS[i];
    }
    const merCount = Math.max(0, Math.min(24, this.theme.celestial.meridianCount || 12));
    for (let m = 0; m < merCount; m++) {
      const a = (m / merCount) * Math.PI * 2;
      pos.push(Math.cos(a) * R[3], this.ringY(R[3], plane), Math.sin(a) * R[3]);
      pos.push(Math.cos(a) * R[2], this.ringY(R[2], plane), Math.sin(a) * R[2]);
    }

    // Inclined equatorial and ecliptic rings of the armillary sphere.
    this.pushCircle(pos, 292, -8, 128, 0.18, 18);
    this.pushCircle(pos, 268, 6, 128, 0.41, 28);

    this.addLines(group, pos, this.theme.celestial.ringColor, Math.min(0.72, this.theme.celestial.ringOpacity + 0.18));
  }

  private buildGlyphAtlas(): Texture {
    const canvas = createEl("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, 512, 256);
      ctx.fillStyle = "#DCE6F0";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "42px 'Songti SC', 'Noto Serif CJK SC', serif";
      const labels = MANSION_NAMES + DIRECTION_NAMES.join("");
      for (let i = 0; i < 32; i++) ctx.fillText(labels[i] ?? "", (i % 8) * 64 + 32, Math.floor(i / 8) * 64 + 34);
    }
    const tex = new Texture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  private buildGlyphs(group: Group): void {
    const v2 = this.theme.v2;
    if (!v2?.armillary.enabled || (!v2.armillary.mansionLabels && !v2.armillary.directionLabels)) return;
    this.glyphTexture = this.buildGlyphAtlas();
    const nGlyph = (v2.armillary.mansionLabels ? 28 : 0) + (v2.armillary.directionLabels ? 4 : 0);
    const positions = new Float32Array(nGlyph * 12);
    const uvs = new Float32Array(nGlyph * 8);
    const corners = new Float32Array(nGlyph * 8);
    const kinds = new Float32Array(nGlyph * 4);
    const indices: number[] = [];
    const widthSum = MANSION_WIDTHS.reduce((s, n) => s + n, 0);
    const plane = v2.armillary.plane;
    let g = 0;
    const addGlyph = (angle: number, cell: number, kind: number, radius: number): void => {
      const cx = Math.cos(angle) * radius;
      const cz = Math.sin(angle) * radius;
      const cy = this.ringY(radius, plane) + (kind > 0.5 ? 10 : 6);
      const u0 = (cell % 8) / 8;
      const v1 = 1 - Math.floor(cell / 8) / 4;
      const u1 = u0 + 0.125;
      const v0 = v1 - 0.25;
      const q = [
        [-0.5, -0.5, u0, v0],
        [0.5, -0.5, u1, v0],
        [0.5, 0.5, u1, v1],
        [-0.5, 0.5, u0, v1]
      ];
      for (let i = 0; i < 4; i++) {
        const o = g * 4 + i;
        positions[o * 3] = cx;
        positions[o * 3 + 1] = cy;
        positions[o * 3 + 2] = cz;
        uvs[o * 2] = q[i][2];
        uvs[o * 2 + 1] = q[i][3];
        corners[o * 2] = q[i][0];
        corners[o * 2 + 1] = q[i][1];
        kinds[o] = kind;
      }
      const vert = g * 4;
      indices.push(vert, vert + 1, vert + 2, vert, vert + 2, vert + 3);
      g += 1;
    };
    if (v2.armillary.mansionLabels) {
      let acc = 0;
      for (let i = 0; i < 28; i++) {
        addGlyph(((acc + MANSION_WIDTHS[i] * 0.5) / widthSum) * Math.PI * 2, i, 0, 289);
        acc += MANSION_WIDTHS[i];
      }
    }
    if (v2.armillary.directionLabels) {
      for (let i = 0; i < 4; i++) addGlyph((i / 4) * Math.PI * 2, 28 + i, 1, 348);
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(positions, 3));
    geo.setAttribute("uv", new BufferAttribute(uvs, 2));
    geo.setAttribute("aCorner", new BufferAttribute(corners, 2));
    geo.setAttribute("aKind", new BufferAttribute(kinds, 1));
    geo.setIndex(indices);
    const ring = new Color(this.theme.celestial.ringColor).lerp(new Color("#DCE6F0"), 0.55);
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uAtlas: { value: this.glyphTexture },
        uColor: { value: ring },
        uSize: { value: 16 }
      },
      vertexShader: GLYPH_VERT,
      fragmentShader: GLYPH_FRAG
    });
    group.add(new Mesh(geo, mat));
  }

  private buildSilverMoon(group: Group): void {
    const v2 = this.theme.v2;
    if (!v2?.silverMoon || this.theme.mode !== "dark") return;
    const geo = makeQuad(1, 1);
    const style = this.theme.celestial.moonEmblem.style;
    this.moonMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uMoonColor: { value: new Color("#EBF2F7") },
        uHaloColor: { value: new Color("#C9D9E6") },
        uOpacity: { value: this.theme.celestial.moonEmblem.opacity },
        uTime: { value: 0 },
        uStyle: { value: style === "full-halo" || style === "seal-ring" ? 1 : 0 }
      },
      vertexShader: MOON_VERT,
      fragmentShader: MOON_FRAG
    });
    const mesh = new Mesh(geo, this.moonMat);
    mesh.renderOrder = -2;
    this.moonMesh = mesh;
    group.add(mesh);
  }

  private buildCloudMist(group: Group): void {
    const v2 = this.theme.v2;
    if (!v2?.cloudMist.enabled) return;
    const geo = makeQuad(980, 280);
    this.mistMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: Math.min(0.55, v2.cloudMist.opacity) },
        uOctaves: { value: this.options.lowPowerMode ? 2 : 3 },
        uColorA: { value: new Color("#31465F") },
        uColorB: { value: new Color("#4A6584") }
      },
      vertexShader: QUAD_VERT,
      fragmentShader: MIST_FRAG
    });
    const mesh = new Mesh(geo, this.mistMat);
    mesh.position.set(0, -70, -40);
    mesh.renderOrder = -3;
    group.add(mesh);
  }

  private buildCelestialAndDust(): void {
    this.disposeCelestial();
    const { celestial } = this.theme;
    const v2 = this.v2On();
    const useShaderMoon = v2 && Boolean(this.theme.v2?.silverMoon) && this.theme.mode === "dark";

    if (celestial.enabled) {
      const group = new Group();
      const ringPositions: number[] = [];
      const ringCount = Math.max(0, Math.min(8, celestial.ringCount));
      for (let r = 1; r <= ringCount; r++) this.pushCircle(ringPositions, 75 * r, -42, 96);
      this.addLines(group, ringPositions, celestial.ringColor, celestial.ringOpacity);

      const merCount = Math.max(0, Math.min(24, celestial.meridianCount));
      if (merCount > 0 && ringCount > 0) {
        const maxR = 75 * ringCount;
        const merPos: number[] = [];
        for (let m = 0; m < merCount; m++) {
          const a = (m / merCount) * Math.PI * 2;
          merPos.push(Math.cos(a) * 40, -42, Math.sin(a) * 40);
          merPos.push(Math.cos(a) * maxR, -42, Math.sin(a) * maxR);
        }
        this.addLines(group, merPos, celestial.ringColor, celestial.meridianOpacity);
      }

      if (!useShaderMoon && celestial.moonEmblem.enabled && celestial.moonEmblem.style !== "none") {
        const moonPos: number[] = [];
        const addMoonRing = (ox: number, oy: number, rad: number): void => {
          for (let s = 0; s < 64; s++) {
            const a0 = (s / 64) * Math.PI * 2;
            const a1 = ((s + 1) / 64) * Math.PI * 2;
            moonPos.push(ox + Math.cos(a0) * rad, 195 + oy + Math.sin(a0) * rad, -290);
            moonPos.push(ox + Math.cos(a1) * rad, 195 + oy + Math.sin(a1) * rad, -290);
          }
        };
        addMoonRing(0, 0, 24);
        if (celestial.moonEmblem.style === "crescent") addMoonRing(8, 3, 24 * 0.86);
        else if (celestial.moonEmblem.style === "full-halo" || celestial.moonEmblem.style === "seal-ring") addMoonRing(0, 0, 24 * 1.38);
        this.addLines(group, moonPos, celestial.moonEmblem.color, celestial.moonEmblem.opacity * 0.7);
      }

      if (v2) {
        this.buildArmillary(group);
        this.buildGlyphs(group);
        this.buildSilverMoon(group);
        this.buildCloudMist(group);
      }

      this.celestialGroup = group;
      this.scene.add(group);
    } else if (v2) {
      const group = new Group();
      this.buildSilverMoon(group);
      this.buildCloudMist(group);
      this.celestialGroup = group;
      this.scene.add(group);
    }

    this.buildParticles();
  }

  private buildParticles(): void {
    const { celestial } = this.theme;
    const v2 = this.v2On() ? this.theme.v2 : undefined;
    const kind = v2?.particles.kind ?? "dust";
    if (kind === "none") return;
    if (!v2 && (!celestial.dustParticles.enabled || celestial.dustParticles.count <= 0)) return;

    let count = Math.min(this.options.lowPowerMode ? 120 : 600, celestial.dustParticles.count);
    if (v2) {
      const dens = v2.particles.density;
      count = kind === "snow" ? Math.round(220 * dens) : kind === "mist" ? Math.round(6 * Math.max(0.4, dens)) : kind === "tide-spark" ? Math.round(160 * dens) : Math.round(Math.min(600, celestial.dustParticles.count) * Math.max(0.2, dens / 0.5));
      if (this.options.lowPowerMode) count = Math.max(1, Math.round(count * 0.5));
    }
    count = Math.max(0, Math.min(600, count));
    if (count <= 0) return;

    const pos = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const s1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453;
      const s2 = Math.sin(i * 78.233 + 4.56) * 43758.5453;
      const s3 = Math.sin(i * 39.425 + 7.89) * 43758.5453;
      const rx = s1 - Math.floor(s1);
      const ry = s2 - Math.floor(s2);
      const rz = s3 - Math.floor(s3);
      const angle = rx * Math.PI * 2;
      const dist = 120 + rz * 420;
      pos[i * 3] = Math.cos(angle) * dist;
      pos[i * 3 + 1] = (ry - 0.5) * 260;
      pos[i * 3 + 2] = Math.sin(angle) * dist;
      phase[i] = rx * Math.PI * 2;
    }
    const dGeo = new BufferGeometry();
    dGeo.setAttribute("position", new BufferAttribute(pos, 3));
    dGeo.setAttribute("aPhase", new BufferAttribute(phase, 1));
    const kindCode = kind === "snow" ? 1 : kind === "mist" ? 2 : kind === "tide-spark" ? 3 : 0;
    const sizeBase = kind === "mist" ? 28 : celestial.dustParticles.size * (this.renderer.getPixelRatio() || 1);
    this.dustMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uColor: { value: new Color(celestial.dustParticles.color) },
        uOpacity: { value: kind === "mist" ? Math.min(0.08, celestial.dustParticles.opacity) : celestial.dustParticles.opacity },
        uSize: { value: sizeBase },
        uTime: { value: 0 },
        uKind: { value: kindCode },
        uLow: { value: this.options.lowPowerMode ? 1 : 0 }
      },
      vertexShader: /* glsl */ `attribute float aPhase;uniform float uSize;uniform float uTime;uniform int uKind;uniform float uLow;void main(){vec3 p=position;if(uLow<0.5){if(uKind==1){p.y-=mod(uTime*8.0+aPhase*12.0,220.0);p.x+=sin(uTime*0.35+aPhase)*10.0;}else if(uKind==3){p.y+=mod(uTime*6.0+aPhase*9.0,180.0)-40.0;}}vec4 mv=modelViewMatrix*vec4(p,1.0);float twinkle=(uKind==3&&uLow<0.5)?(0.6+0.4*sin(uTime+aPhase)): 1.0;float maxS=uKind==2?42.0 : 6.0;gl_PointSize=clamp(uSize*twinkle*(280.0/max(60.0,-mv.z)),1.2,maxS);gl_Position=projectionMatrix*mv;}`,
      fragmentShader: /* glsl */ `uniform vec3 uColor;uniform float uOpacity;void main(){float r=length(gl_PointCoord-vec2(0.5))*2.0;if(r>1.0)discard;gl_FragColor=vec4(uColor,smoothstep(1.0,0.1,r)*uOpacity);}`
    });
    this.dustPoints = new Points(dGeo, this.dustMat);
    this.scene.add(this.dustPoints);
  }

  private buildInkMountains(): void {
    this.disposeInkMountains();
    if (!this.v2On() || !this.theme.v2?.mountains.enabled || this.theme.mode !== "light") return;

    const group = new Group();
    const layersWanted = this.options.lowPowerMode ? 2 : Math.max(1, Math.min(4, this.theme.v2.mountains.layers));
    const palette = [
      ["#8C9AA3", 0.22, -900, 1.7, 0.28, 0.16, 1.18, "#8C9AA3", 0],
      ["#6E8189", 0.3, -700, 3.1, 0.26, 0.18, 1.22, "#2D5970", 0.06],
      ["#4F6570", 0.4, -520, 5.4, 0.24, 0.2, 1.26, "#2E6A62", 0.07],
      ["#2C3A47", 0.52, -360, 8.2, 0.22, 0.22, 1.3, "#2C3A47", 0]
    ] as const;
    const used = this.options.lowPowerMode ? [palette[0], palette[3]] : palette.slice(0, layersWanted);
    this.mountainMats = [];
    const addLayer = (layer: readonly [string, number, number, number, number, number, number, string, number], mistY: number, mistAmt: number, y: number, order: number): void => {
      const mat = new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: NormalBlending,
        uniforms: {
          uColor: { value: new Color(layer[0]) },
          uAlpha: { value: layer[1] },
          uSeed: { value: layer[3] },
          uBase: { value: layer[4] },
          uAmp: { value: layer[5] },
          uSharp: { value: layer[6] },
          uSoft: { value: 0.045 },
          uParallax: { value: 0 },
          uMistY: { value: mistY },
          uMistAmt: { value: mistAmt },
          uWash: { value: new Color(layer[7]) },
          uWashAmt: { value: layer[8] },
          uMistColor: { value: new Color("#FBF8F1") }
        },
        vertexShader: QUAD_VERT,
        fragmentShader: MOUNTAIN_FRAG
      });
      const mesh = new Mesh(makeQuad(7200, 640), mat);
      mesh.position.set(0, y, layer[2]);
      mesh.renderOrder = order;
      group.add(mesh);
      this.mountainMats.push(mat);
    };
    for (let i = 0; i < used.length; i++) addLayer(used[i], 0.22 + i * 0.03, 0, -90, -10 + i);
    if (this.theme.v2.mountains.mistBands && !this.options.lowPowerMode) {
      addLayer(["#FBF8F1", 0, -610, 0.2, 2, 0, 1, "#FBF8F1", 1], 0.3, 0.82, -70, -8);
    }

    this.inkMountainGroup = group;
    this.scene.add(group);
  }

  private disposeGraphGeometry(): void {
    if (this.nodePoints) {
      this.scene.remove(this.nodePoints);
      this.nodePoints = null;
    }
    this.nodeGeo?.dispose();
    this.nodeGeo = null;
    this.nodeMat?.dispose();
    this.nodeMat = null;
    this.nodeHighlightAttr = null;

    if (this.linkLines) {
      this.scene.remove(this.linkLines);
      this.linkLines = null;
    }
    this.linkGeo?.dispose();
    this.linkGeo = null;
    this.linkMat?.dispose();
    this.linkMat = null;
    this.linkHighlightAttr = null;
  }

  private buildGraphGeometry(): void {
    this.disposeGraphGeometry();
    const { nodes, links } = this.data;
    const { nodes: nTheme, links: lTheme, timeline } = this.theme;
    const isLight = this.theme.mode === "light";
    const v2 = this.v2On();
    const v2cfg = this.theme.v2;

    const count = nodes.length;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const times = new Float32Array(count);
    const highlights = new Float32Array(count);
    const tiers = new Float32Array(count);
    const seeds = new Float32Array(count);

    const hubCol = new Color(nTheme.hubColor);
    const orphanCol = new Color(nTheme.orphanColor);
    const clusterCols = nTheme.clusterPalette.map((hex) => new Color(hex));
    const maxDeg = Math.max(1, ...nodes.map((n) => n.degree));

    for (let i = 0; i < count; i++) {
      const node = nodes[i];
      positions[i * 3] = node.x;
      positions[i * 3 + 1] = node.y;
      positions[i * 3 + 2] = node.z;

      const c =
        node.isHub
          ? hubCol
          : node.degree === 0
            ? orphanCol
            : clusterCols[node.clusterIndex % clusterCols.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;

      const degRatio = Math.sqrt(node.degree / maxDeg);
      const scale = 1.0 + degRatio * (nTheme.hubScaleMax - 1.0);
      sizes[i] = nTheme.baseSize * 2.2 * scale;
      times[i] = node.normTime;
      highlights[i] = 0;
      tiers[i] = node.isHub ? 2 : node.degree === 0 ? 0 : 1;
      seeds[i] = hash01(i + 1) * 6.28318;
    }

    this.nodeGeo = new BufferGeometry();
    this.nodeGeo.setAttribute("position", new BufferAttribute(positions, 3));
    this.nodeGeo.setAttribute("aColor", new BufferAttribute(colors, 3));
    this.nodeGeo.setAttribute("aSize", new BufferAttribute(sizes, 1));
    this.nodeGeo.setAttribute("aTime", new BufferAttribute(times, 1));
    this.nodeGeo.setAttribute("aTier", new BufferAttribute(tiers, 1));
    this.nodeGeo.setAttribute("aSeed", new BufferAttribute(seeds, 1));
    this.nodeHighlightAttr = new BufferAttribute(highlights, 1);
    this.nodeGeo.setAttribute("aHighlight", this.nodeHighlightAttr);

    this.nodeMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: isLight ? NormalBlending : AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uCutoff: { value: this.cutoffTime },
        uRevealWindow: { value: 0.06 },
        uScaleMult: { value: 1.0 },
        uNodeStyle: { value: NODE_STYLE_CODE[nTheme.style] ?? 0 },
        uHaloColor: { value: new Color(nTheme.haloColor) },
        uHaloOpacity: { value: nTheme.haloOpacity },
        uRevealColor: { value: new Color(timeline.revealGlowColor) },
        uIsLight: { value: isLight ? 1.0 : 0.0 },
        uV2: { value: v2 && v2cfg?.nodesTiered ? 1 : 0 },
        uRipple: { value: v2 && v2cfg?.ripple.enabled ? 1 : 0 },
        uRippleSpan: { value: v2cfg?.ripple.span ?? 0.05 },
        uRippleColor: { value: new Color(timeline.revealGlowColor) }
      },
      vertexShader: NODE_VERT,
      fragmentShader: NODE_FRAG
    });

    this.nodePoints = new Points(this.nodeGeo, this.nodeMat);
    this.scene.add(this.nodePoints);

    const linkCount = links.length;
    const curved = Boolean(v2 && v2cfg?.links.curved);
    let segments = curved ? (v2cfg?.links.segments ?? 8) : 1;
    if (curved && linkCount > 20000) segments = 4;
    this.linkVertsPerLink = segments * 2;
    const bend = v2cfg?.links.bend ?? 0.1;

    const lPos = new Float32Array(linkCount * this.linkVertsPerLink * 3);
    const lTime = new Float32Array(linkCount * this.linkVertsPerLink);
    const lHi = new Float32Array(linkCount * this.linkVertsPerLink);
    const lT = new Float32Array(linkCount * this.linkVertsPerLink);

    const up = new Vector3(0, 1, 0);
    const aV = new Vector3();
    const bV = new Vector3();
    const dir = new Vector3();
    const perp = new Vector3();
    const ctrl = new Vector3();

    for (let i = 0; i < linkCount; i++) {
      const l = links[i];
      const a = nodes[l.sourceIndex];
      const b = nodes[l.targetIndex];
      aV.set(a.x, a.y, a.z);
      bV.set(b.x, b.y, b.z);
      dir.subVectors(bV, aV);
      const len = Math.max(0.001, dir.length());
      perp.crossVectors(dir, up);
      if (perp.lengthSq() < 1e-6) perp.set(1, 0, 0);
      else perp.normalize();
      const sign = hash01(i + 3) > 0.5 ? 1 : -1;
      ctrl.copy(aV).add(bV).multiplyScalar(0.5).addScaledVector(perp, sign * bend * len);

      for (let s = 0; s <= segments; s++) {
        const t = s / segments;
        const u = 1 - t;
        const x = curved ? u * u * aV.x + 2 * u * t * ctrl.x + t * t * bV.x : aV.x + (bV.x - aV.x) * t;
        const y = curved ? u * u * aV.y + 2 * u * t * ctrl.y + t * t * bV.y : aV.y + (bV.y - aV.y) * t;
        const z = curved ? u * u * aV.z + 2 * u * t * ctrl.z + t * t * bV.z : aV.z + (bV.z - aV.z) * t;
        const push = (slot: number): void => {
          const idx = i * this.linkVertsPerLink + slot;
          lPos[idx * 3] = x;
          lPos[idx * 3 + 1] = y;
          lPos[idx * 3 + 2] = z;
          lTime[idx] = l.normTime;
          lT[idx] = t;
        };
        if (s > 0) push(s * 2 - 1);
        if (s < segments) push(s * 2);
      }
    }

    this.linkGeo = new BufferGeometry();
    this.linkGeo.setAttribute("position", new BufferAttribute(lPos, 3));
    this.linkGeo.setAttribute("aTime", new BufferAttribute(lTime, 1));
    this.linkGeo.setAttribute("aT", new BufferAttribute(lT, 1));
    this.linkHighlightAttr = new BufferAttribute(lHi, 1);
    this.linkGeo.setAttribute("aHighlight", this.linkHighlightAttr);

    this.linkMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uCutoff: { value: this.cutoffTime },
        uColor: { value: new Color(lTheme.color) },
        uHighlightColor: { value: new Color(lTheme.highlightColor) },
        uBaseOpacity: { value: curved ? Math.min(0.5, lTheme.opacity * 1.45) : lTheme.opacity },
        uHighlightOpacity: { value: lTheme.highlightOpacity },
        uV2: { value: curved ? 1 : 0 },
        uTime: { value: 0 },
        uTravel: { value: curved && !this.options.lowPowerMode ? 1 : 0 }
      },
      vertexShader: LINK_VERT,
      fragmentShader: LINK_FRAG
    });

    this.linkLines = new LineSegments(this.linkGeo, this.linkMat);
    this.linkLines.visible = this.options.showLinks;
    this.scene.add(this.linkLines);
  }

  public setTheme(theme: AtlasTheme): void {
    this.theme = theme;
    this.applyPixelRatio();
    this.applySceneBackdrop();
    this.applyLabelTheme();
    this.buildCelestialAndDust();
    this.buildInkMountains();
    this.buildGraphGeometry();
    this.updateHighlights();
    this.clearLabelDom();
  }

  public setGuofengV2Atmosphere(enabled: boolean): void {
    this.options.guofengV2Atmosphere = enabled;
    this.setTheme(this.theme);
  }

  public setCutoffTime(normTime: number): void {
    this.cutoffTime = Math.max(0, Math.min(1, normTime));
    if (this.nodeMat) this.nodeMat.uniforms.uCutoff.value = this.cutoffTime;
    if (this.linkMat) this.linkMat.uniforms.uCutoff.value = this.cutoffTime;
  }

  public setShowLinks(show: boolean): void {
    this.options.showLinks = show;
    if (this.linkLines) this.linkLines.visible = show;
  }

  public resetCamera(immediate = false): void {
    this.desiredTarget.set(0, 0, 0);
    this.desiredTheta = 0.65;
    this.desiredPhi = 1.18;
    const n = Math.max(10, this.data.nodes.length);
    this.desiredRadius = Math.min(620, Math.max(260, Math.sqrt(n) * 18 + 140)) * 0.82;
    if (immediate) {
      this.target.copy(this.desiredTarget);
      this.theta = this.desiredTheta;
      this.phi = this.desiredPhi;
      this.radius = this.desiredRadius;
      this.updateCameraTransform();
    }
  }

  public focusNodeByIndex(index: number): void {
    const node = this.data.nodes[index];
    if (!node) return;
    this.selectedIndex = index;
    this.desiredTarget.set(node.x, node.y, node.z);
    this.desiredRadius = Math.min(this.desiredRadius, 155);
    this.updateHighlights();
    this.callbacks.onSelectNode?.(node);
  }

  public focusNodeById(id: string): boolean {
    const idx = this.data.nodes.findIndex((n) => n.id === id);
    if (idx < 0) return false;
    this.focusNodeByIndex(idx);
    return true;
  }

  private updateHighlights(): void {
    if (!this.nodeHighlightAttr || !this.linkHighlightAttr) return;
    const active = this.hoveredIndex >= 0 ? this.hoveredIndex : this.selectedIndex;
    const nArr = this.nodeHighlightAttr.array as Float32Array;
    const lArr = this.linkHighlightAttr.array as Float32Array;
    nArr.fill(0);
    lArr.fill(0);

    if (active >= 0) {
      nArr[active] = 1;
      const stride = this.linkVertsPerLink;
      for (let i = 0; i < this.data.links.length; i++) {
        const l = this.data.links[i];
        if (l.sourceIndex === active || l.targetIndex === active) {
          for (let k = 0; k < stride; k++) lArr[i * stride + k] = 1;
          nArr[l.sourceIndex] = 1;
          nArr[l.targetIndex] = 1;
        }
      }
    }
    this.nodeHighlightAttr.needsUpdate = true;
    this.linkHighlightAttr.needsUpdate = true;
  }

  private pickNodeAtScreen(clientX: number, clientY: number): number {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return -1;
    const mx = clientX - rect.left;
    const my = clientY - rect.top;

    let bestIdx = -1;
    let bestDistSq = 18 * 18;
    const proj = new Vector3();

    for (let i = 0; i < this.data.nodes.length; i++) {
      const node = this.data.nodes[i];
      if (node.normTime > this.cutoffTime + 0.0001) continue;
      proj.set(node.x, node.y, node.z).project(this.camera);
      if (proj.z < -1 || proj.z > 1) continue;
      const sx = (proj.x * 0.5 + 0.5) * rect.width;
      const sy = (-proj.y * 0.5 + 0.5) * rect.height;
      const dx = sx - mx;
      const dy = sy - my;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private bindEvents(): void {
    const el = this.renderer.domElement;

    const onDown = (e: PointerEvent): void => {
      this.isDragging = true;
      this.isPanning = e.button === 2 || e.shiftKey;
      this.dragMoved = false;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      el.setPointerCapture(e.pointerId);
    };

    const onMove = (e: PointerEvent): void => {
      if (this.isDragging) {
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) this.dragMoved = true;
        this.lastX = e.clientX;
        this.lastY = e.clientY;

        if (this.isPanning) {
          const panScale = this.desiredRadius * 0.0014;
          const right = new Vector3(Math.cos(this.theta), 0, -Math.sin(this.theta));
          this.desiredTarget.addScaledVector(right, -dx * panScale);
          this.desiredTarget.y += dy * panScale;
        } else {
          this.desiredTheta -= dx * 0.006;
          this.desiredPhi = Math.max(0.18, Math.min(Math.PI - 0.18, this.desiredPhi - dy * 0.006));
        }
        return;
      }

      const idx = this.pickNodeAtScreen(e.clientX, e.clientY);
      if (idx !== this.hoveredIndex) {
        this.hoveredIndex = idx;
        el.classList.toggle("is-hover-node", idx >= 0);
        this.updateHighlights();
        this.callbacks.onHoverNode?.(idx >= 0 ? this.data.nodes[idx] : null);
      }
    };

    const onUp = (e: PointerEvent): void => {
      if (!this.isDragging) return;
      this.isDragging = false;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      if (!this.dragMoved) {
        const idx = this.pickNodeAtScreen(e.clientX, e.clientY);
        if (idx >= 0) {
          this.focusNodeByIndex(idx);
        } else {
          this.selectedIndex = -1;
          this.updateHighlights();
          this.callbacks.onSelectNode?.(null);
        }
      }
    };

    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      const factor = Math.exp(e.deltaY * 0.0012);
      this.desiredRadius = Math.max(60, Math.min(1400, this.desiredRadius * factor));
    };

    const onContext = (e: MouseEvent): void => e.preventDefault();

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("contextmenu", onContext);

    this.boundListeners.push(
      () => el.removeEventListener("pointerdown", onDown),
      () => el.removeEventListener("pointermove", onMove),
      () => el.removeEventListener("pointerup", onUp),
      () => el.removeEventListener("wheel", onWheel),
      () => el.removeEventListener("contextmenu", onContext)
    );

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
  }

  public handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private updateCameraTransform(): void {
    const sinPhi = Math.sin(this.phi);
    this.camera.position.set(
      this.target.x + this.radius * sinPhi * Math.sin(this.theta),
      this.target.y + this.radius * Math.cos(this.phi),
      this.target.z + this.radius * sinPhi * Math.cos(this.theta)
    );
    this.camera.lookAt(this.target);
  }

  private syncAnimatedUniforms(): void {
    const t = this.posterFrozen ? POSTER_TIME : this.options.lowPowerMode ? 0 : this.sceneTime;
    for (const mat of [this.moonMat, this.mistMat, this.dustMat, this.linkMat]) {
      if (mat) mat.uniforms.uTime.value = t;
    }
    const parallax = this.theme.v2?.mountains.parallax ?? 1;
    const factors = [0.04, 0.08, 0.14, 0.22, 0.1];
    for (let i = 0; i < this.mountainMats.length; i++) {
      this.mountainMats[i].uniforms.uParallax.value = (this.theta - 0.65) * (factors[i] ?? 0.1) * parallax;
    }
    if (this.inkMountainGroup) {
      this.inkMountainGroup.position.y = (this.phi - 1.18) * 5.4;
      this.inkMountainGroup.rotation.y = this.theta;
    }
    if (this.moonMesh) {
      this.camera.getWorldDirection(this.moonMesh.position).multiplyScalar(420).add(this.camera.position);
      this.moonMesh.position.y += 140;
      this.moonMesh.position.x += 176;
    }
    this.celestialGroup?.traverse((obj) => {
      if (obj instanceof Mesh && obj.material === this.mistMat) obj.quaternion.copy(this.camera.quaternion);
    });
  }

  private clearLabelDom(): void {
    for (const el of this.labelEls.values()) el.remove();
    this.labelEls.clear();
  }

  private updateLabels(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w <= 0 || h <= 0) return;

    const wanted = new Set<number>();
    if (this.options.showHubLabels) {
      for (const idx of this.topHubIndices) {
        if (this.data.nodes[idx]?.normTime <= this.cutoffTime + 0.0001) wanted.add(idx);
      }
    }
    if (this.selectedIndex >= 0) wanted.add(this.selectedIndex);
    if (this.hoveredIndex >= 0) wanted.add(this.hoveredIndex);

    for (const [idx, el] of this.labelEls.entries()) {
      if (!wanted.has(idx)) {
        el.remove();
        this.labelEls.delete(idx);
      }
    }

    const proj = new Vector3();

    for (const idx of wanted) {
      const node = this.data.nodes[idx];
      if (!node) continue;
      proj.set(node.x, node.y, node.z).project(this.camera);
      let el = this.labelEls.get(idx);
      if (proj.z < -1 || proj.z > 1) {
        if (el) el.classList.add("is-offscreen");
        continue;
      }
      if (!el) {
        el = this.labelLayer.createEl("div", { cls: "mia-node-label", text: node.title });
        this.labelEls.set(idx, el);
      }
      const sx = (proj.x * 0.5 + 0.5) * w;
      const sy = (-proj.y * 0.5 + 0.5) * h;
      el.classList.remove("is-offscreen");
      applyCssProps(el, {
        transform: `translate3d(${sx.toFixed(1)}px, ${(sy - 14).toFixed(1)}px, 0) translate(-50%, -100%)`
      });
      el.classList.toggle("is-active", idx === this.hoveredIndex || idx === this.selectedIndex);
    }
  }

  private startLoop(): void {
    this.lastTick = performance.now();
    const tick = (now: number): void => {
      if (this.disposed) return;
      this.rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - this.lastTick) / 1000);
      this.lastTick = now;
      if (!this.options.lowPowerMode && !this.posterFrozen) this.sceneTime += dt;

      if (!this.isDragging && this.selectedIndex < 0 && !this.options.lowPowerMode) {
        this.desiredTheta += 0.00045;
      }

      const damp = 0.1;
      this.theta += (this.desiredTheta - this.theta) * damp;
      this.phi += (this.desiredPhi - this.phi) * damp;
      this.radius += (this.desiredRadius - this.radius) * damp;
      this.target.lerp(this.desiredTarget, damp);

      this.updateCameraTransform();
      this.syncAnimatedUniforms();
      this.renderer.render(this.scene, this.camera);
      this.updateLabels();
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public renderOffscreenFrame(width: number, height: number): HTMLCanvasElement {
    const prevW = this.container.clientWidth || 1280;
    const prevH = this.container.clientHeight || 720;
    const prevPR = this.renderer.getPixelRatio();
    const prevScale = this.nodeMat ? (this.nodeMat.uniforms.uScaleMult.value as number) : 1.0;
    const prevFrozen = this.posterFrozen;
    this.posterFrozen = true;

    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.nodeMat) {
      this.nodeMat.uniforms.uPixelRatio.value = 1;
      this.nodeMat.uniforms.uScaleMult.value = Math.max(1.2, width / 1280);
    }

    this.syncAnimatedUniforms();
    this.renderer.render(this.scene, this.camera);

    const out = createEl("canvas");
    out.width = width;
    out.height = height;
    const ctx = out.getContext("2d");
    if (ctx) {
      ctx.drawImage(this.renderer.domElement, 0, 0, width, height);
    }

    this.posterFrozen = prevFrozen;
    this.renderer.setPixelRatio(prevPR);
    this.renderer.setSize(prevW, prevH, false);
    this.camera.aspect = prevW / Math.max(1, prevH);
    this.camera.updateProjectionMatrix();
    if (this.nodeMat) {
      this.nodeMat.uniforms.uPixelRatio.value = prevPR;
      this.nodeMat.uniforms.uScaleMult.value = prevScale;
    }
    this.syncAnimatedUniforms();
    this.renderer.render(this.scene, this.camera);
    return out;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);

    for (const off of this.boundListeners) off();
    this.boundListeners = [];
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.clearLabelDom();
    this.labelLayer.remove();

    this.disposeGraphGeometry();
    this.disposeCelestial();
    this.disposeInkMountains();
    this.backdropTexture?.dispose();
    this.backdropTexture = null;
    this.scene.background = null;

    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

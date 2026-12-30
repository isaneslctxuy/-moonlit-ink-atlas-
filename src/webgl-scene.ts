import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  FogExp2,
  Group,
  LineBasicMaterial,
  LineSegments,
  NormalBlending,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer
} from "three";
import type { AtlasTheme, GraphData, GraphNode, NodeStyle } from "./types";

const NODE_STYLE_CODE: Record<NodeStyle, number> = {
  "celestial-star": 0,
  "ink-drop": 1,
  "mineral-gem": 2,
  "woodblock-dot": 3
};

const NODE_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aTime;
  attribute float aHighlight;
  attribute vec3 aColor;

  uniform float uPixelRatio;
  uniform float uCutoff;
  uniform float uRevealWindow;
  uniform float uScaleMult;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vReveal;
  varying float vHighlight;

  void main() {
    float vis = step(aTime, uCutoff + 0.0001);
    float age = max(0.0, uCutoff - aTime);
    float fadeIn = smoothstep(0.0, max(0.015, uRevealWindow), age);
    vReveal = vis * (1.0 - fadeIn);
    vAlpha = vis * mix(0.25, 1.0, fadeIn);
    vColor = aColor;
    vHighlight = aHighlight;

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float dist = max(35.0, -mvPos.z);
    float boost = mix(1.0, 1.55, aHighlight) + vReveal * 0.65;
    gl_PointSize = clamp(aSize * uScaleMult * boost * uPixelRatio * (260.0 / dist), 3.0, 68.0) * vis;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const NODE_FRAG = /* glsl */ `
  uniform int uNodeStyle;
  uniform vec3 uHaloColor;
  uniform float uHaloOpacity;
  uniform vec3 uRevealColor;
  uniform float uIsLight;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vReveal;
  varying float vHighlight;

  void main() {
    if (vAlpha <= 0.005) discard;
    vec2 p = gl_PointCoord - vec2(0.5);
    float r = length(p) * 2.0;
    if (r > 1.0) discard;

    float core = 0.0;
    float halo = 0.0;

    if (uNodeStyle == 0) {
      // celestial-star: crisp star core + subtle four-point diffraction glint + soft halo
      core = smoothstep(0.42, 0.08, r);
      float spike = exp(-abs(p.x) * 14.0) * exp(-abs(p.y) * 4.5) + exp(-abs(p.y) * 14.0) * exp(-abs(p.x) * 4.5);
      core = clamp(core + spike * 0.35, 0.0, 1.0);
      halo = smoothstep(1.0, 0.18, r) * uHaloOpacity;
    } else if (uNodeStyle == 1) {
      // ink-drop: organic soft pine-soot ink bloom
      core = smoothstep(0.56, 0.14, r);
      halo = smoothstep(1.0, 0.25, r) * (uHaloOpacity * 0.85);
    } else if (uNodeStyle == 2) {
      // mineral-gem: faceted diamond-like pigment dot
      float diamond = (abs(p.x) + abs(p.y)) * 2.0;
      core = smoothstep(0.62, 0.18, diamond);
      halo = smoothstep(1.0, 0.22, r) * uHaloOpacity;
    } else {
      // woodblock-dot: clean engraved seal ring + crisp center
      core = smoothstep(0.48, 0.22, r);
      float ring = smoothstep(0.84, 0.72, r) * smoothstep(0.58, 0.70, r);
      halo = ring * 0.55 + smoothstep(1.0, 0.45, r) * (uHaloOpacity * 0.5);
    }

    vec3 col = mix(uHaloColor, vColor, clamp(core * 1.15, 0.0, 1.0));
    col = mix(col, uRevealColor, clamp(vReveal * 0.85, 0.0, 1.0));
    if (vHighlight > 0.5) {
      col = mix(col, uIsLight > 0.5 ? vec3(0.08, 0.13, 0.18) : vec3(0.96, 0.98, 1.0), 0.35);
    }
    float alpha = clamp(max(core, halo), 0.0, 1.0) * vAlpha;
    gl_FragColor = vec4(col, alpha);
  }
`;

const LINK_VERT = /* glsl */ `
  attribute float aTime;
  attribute float aHighlight;

  uniform float uCutoff;
  uniform float uBaseOpacity;
  uniform float uHighlightOpacity;

  varying float vAlpha;
  varying float vHighlight;

  void main() {
    float vis = step(aTime, uCutoff + 0.0001);
    vHighlight = aHighlight;
    vAlpha = vis * mix(uBaseOpacity, uHighlightOpacity, aHighlight);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const LINK_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uHighlightColor;

  varying float vAlpha;
  varying float vHighlight;

  void main() {
    if (vAlpha <= 0.003) discard;
    vec3 col = mix(uColor, uHighlightColor, vHighlight);
    gl_FragColor = vec4(col, vAlpha);
  }
`;

export interface SceneCallbacks {
  onHoverNode?: (node: GraphNode | null) => void;
  onSelectNode?: (node: GraphNode | null) => void;
}

export interface SceneOptions {
  lowPowerMode: boolean;
  showHubLabels: boolean;
  maxHubLabels: number;
  showLinks: boolean;
}

function applyCssProps(el: HTMLElement, props: Record<string, string>): void {
  el.setCssProps(props);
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

  private celestialGroup: Group | null = null;
  private dustPoints: Points | null = null;

  private cutoffTime = 1.0;
  private hoveredIndex = -1;
  private selectedIndex = -1;

  // Spherical camera orbit state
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
    const gl = canvas.getContext("webgl2", {
      antialias: !options.lowPowerMode,
      alpha: true,
      powerPreference: options.lowPowerMode ? "low-power" : "high-performance"
    });
    if (!gl) {
      throw new Error("WebGL 2 context unavailable.");
    }

    this.renderer = new WebGLRenderer({
      canvas,
      context: gl,
      antialias: !options.lowPowerMode,
      alpha: true
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, options.lowPowerMode ? 1.25 : 2));

    this.labelLayer = this.container.createEl("div", { cls: "mia-label-layer" });

    this.scene = new Scene();
    this.camera = new PerspectiveCamera(48, 1, 1, 4000);

    this.computeTopHubs();
    this.applySceneBackdrop();
    this.applyLabelTheme();
    this.buildCelestialAndDust();
    this.buildGraphGeometry();
    this.resetCamera(true);
    this.handleResize();
    this.bindEvents();
    this.startLoop();
  }

  private computeTopHubs(): void {
    const indices = this.data.nodes.map((_, i) => i);
    indices.sort((a, b) => this.data.nodes[b].degree - this.data.nodes[a].degree);
    this.topHubIndices = indices.slice(0, Math.max(0, this.options.maxHubLabels));
  }

  private applySceneBackdrop(): void {
    const { scene: sc } = this.theme;
    applyCssProps(this.container, {
      "--mia-bg-top": sc.backgroundTop,
      "--mia-bg-bottom": sc.backgroundBottom
    });
    this.scene.fog = new FogExp2(new Color(sc.fogColor).getHex(), sc.fogDensity);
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

  private disposeCelestial(): void {
    if (this.celestialGroup) {
      this.celestialGroup.traverse((obj) => {
        if ("geometry" in obj && obj.geometry instanceof BufferGeometry) obj.geometry.dispose();
        if ("material" in obj && obj.material) {
          const mat = obj.material as { dispose?: () => void };
          if (typeof mat.dispose === "function") mat.dispose();
        }
      });
      this.scene.remove(this.celestialGroup);
      this.celestialGroup = null;
    }
    if (this.dustPoints) {
      this.dustPoints.geometry.dispose();
      (this.dustPoints.material as ShaderMaterial).dispose();
      this.scene.remove(this.dustPoints);
      this.dustPoints = null;
    }
  }

  private buildCelestialAndDust(): void {
    this.disposeCelestial();
    const { celestial } = this.theme;

    if (celestial.enabled) {
      const group = new Group();
      const ringPositions: number[] = [];
      const ringCount = Math.max(0, Math.min(8, celestial.ringCount));
      const segs = 96;
      for (let r = 1; r <= ringCount; r++) {
        const rad = 75 * r;
        for (let s = 0; s < segs; s++) {
          const a0 = (s / segs) * Math.PI * 2;
          const a1 = ((s + 1) / segs) * Math.PI * 2;
          ringPositions.push(Math.cos(a0) * rad, -42, Math.sin(a0) * rad);
          ringPositions.push(Math.cos(a1) * rad, -42, Math.sin(a1) * rad);
        }
      }
      if (ringPositions.length > 0) {
        const geo = new BufferGeometry();
        geo.setAttribute("position", new BufferAttribute(new Float32Array(ringPositions), 3));
        const mat = new LineBasicMaterial({
          color: new Color(celestial.ringColor),
          transparent: true,
          opacity: celestial.ringOpacity,
          depthWrite: false
        });
        group.add(new LineSegments(geo, mat));
      }

      const merCount = Math.max(0, Math.min(24, celestial.meridianCount));
      if (merCount > 0 && ringCount > 0) {
        const maxR = 75 * ringCount;
        const merPos: number[] = [];
        for (let m = 0; m < merCount; m++) {
          const a = (m / merCount) * Math.PI * 2;
          merPos.push(Math.cos(a) * 40, -42, Math.sin(a) * 40);
          merPos.push(Math.cos(a) * maxR, -42, Math.sin(a) * maxR);
        }
        const mGeo = new BufferGeometry();
        mGeo.setAttribute("position", new BufferAttribute(new Float32Array(merPos), 3));
        const mMat = new LineBasicMaterial({
          color: new Color(celestial.ringColor),
          transparent: true,
          opacity: celestial.meridianOpacity,
          depthWrite: false
        });
        group.add(new LineSegments(mGeo, mMat));
      }

      // Procedural silver-moon emblem (crescent / full-halo / seal-ring; never vermilion sun)
      if (celestial.moonEmblem.enabled && celestial.moonEmblem.style !== "none") {
        const moonPos: number[] = [];
        const cx = 0;
        const cy = 195;
        const cz = -290;
        const mr = 24;
        const steps = 64;
        for (let s = 0; s < steps; s++) {
          const a0 = (s / steps) * Math.PI * 2;
          const a1 = ((s + 1) / steps) * Math.PI * 2;
          moonPos.push(cx + Math.cos(a0) * mr, cy + Math.sin(a0) * mr, cz);
          moonPos.push(cx + Math.cos(a1) * mr, cy + Math.sin(a1) * mr, cz);
        }
        if (celestial.moonEmblem.style === "crescent") {
          for (let s = 0; s < steps; s++) {
            const a0 = (s / steps) * Math.PI * 2;
            const a1 = ((s + 1) / steps) * Math.PI * 2;
            moonPos.push(cx + 8 + Math.cos(a0) * (mr * 0.86), cy + 3 + Math.sin(a0) * (mr * 0.86), cz);
            moonPos.push(cx + 8 + Math.cos(a1) * (mr * 0.86), cy + 3 + Math.sin(a1) * (mr * 0.86), cz);
          }
        } else if (celestial.moonEmblem.style === "full-halo" || celestial.moonEmblem.style === "seal-ring") {
          const outer = mr * 1.38;
          for (let s = 0; s < steps; s++) {
            const a0 = (s / steps) * Math.PI * 2;
            const a1 = ((s + 1) / steps) * Math.PI * 2;
            moonPos.push(cx + Math.cos(a0) * outer, cy + Math.sin(a0) * outer, cz);
            moonPos.push(cx + Math.cos(a1) * outer, cy + Math.sin(a1) * outer, cz);
          }
        }
        const moonGeo = new BufferGeometry();
        moonGeo.setAttribute("position", new BufferAttribute(new Float32Array(moonPos), 3));
        const moonMat = new LineBasicMaterial({
          color: new Color(celestial.moonEmblem.color),
          transparent: true,
          opacity: celestial.moonEmblem.opacity * 0.7,
          depthWrite: false
        });
        group.add(new LineSegments(moonGeo, moonMat));
      }

      this.celestialGroup = group;
      this.scene.add(group);
    }

    if (celestial.dustParticles.enabled && celestial.dustParticles.count > 0) {
      const count = this.options.lowPowerMode
        ? Math.min(120, celestial.dustParticles.count)
        : Math.min(600, celestial.dustParticles.count);
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        // Deterministic pseudo-random distribution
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
      }
      const dGeo = new BufferGeometry();
      dGeo.setAttribute("position", new BufferAttribute(pos, 3));
      const dMat = new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uColor: { value: new Color(celestial.dustParticles.color) },
          uOpacity: { value: celestial.dustParticles.opacity },
          uSize: { value: celestial.dustParticles.size * (this.renderer.getPixelRatio() || 1) }
        },
        vertexShader: /* glsl */ `
          uniform float uSize;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp(uSize * (280.0 / max(60.0, -mv.z)), 1.2, 6.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uOpacity;
          void main() {
            float r = length(gl_PointCoord - vec2(0.5)) * 2.0;
            if (r > 1.0) discard;
            gl_FragColor = vec4(uColor, smoothstep(1.0, 0.1, r) * uOpacity);
          }
        `
      });
      this.dustPoints = new Points(dGeo, dMat);
      this.scene.add(this.dustPoints);
    }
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

    // 1. Batched nodes (single draw call)
    const count = nodes.length;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const times = new Float32Array(count);
    const highlights = new Float32Array(count);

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
    }

    this.nodeGeo = new BufferGeometry();
    this.nodeGeo.setAttribute("position", new BufferAttribute(positions, 3));
    this.nodeGeo.setAttribute("aColor", new BufferAttribute(colors, 3));
    this.nodeGeo.setAttribute("aSize", new BufferAttribute(sizes, 1));
    this.nodeGeo.setAttribute("aTime", new BufferAttribute(times, 1));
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
        uIsLight: { value: isLight ? 1.0 : 0.0 }
      },
      vertexShader: NODE_VERT,
      fragmentShader: NODE_FRAG
    });

    this.nodePoints = new Points(this.nodeGeo, this.nodeMat);
    this.scene.add(this.nodePoints);

    // 2. Batched links (single draw call)
    const linkCount = links.length;
    const lPos = new Float32Array(linkCount * 6);
    const lTime = new Float32Array(linkCount * 2);
    const lHi = new Float32Array(linkCount * 2);

    for (let i = 0; i < linkCount; i++) {
      const l = links[i];
      const a = nodes[l.sourceIndex];
      const b = nodes[l.targetIndex];
      lPos[i * 6] = a.x;
      lPos[i * 6 + 1] = a.y;
      lPos[i * 6 + 2] = a.z;
      lPos[i * 6 + 3] = b.x;
      lPos[i * 6 + 4] = b.y;
      lPos[i * 6 + 5] = b.z;
      lTime[i * 2] = l.normTime;
      lTime[i * 2 + 1] = l.normTime;
      lHi[i * 2] = 0;
      lHi[i * 2 + 1] = 0;
    }

    this.linkGeo = new BufferGeometry();
    this.linkGeo.setAttribute("position", new BufferAttribute(lPos, 3));
    this.linkGeo.setAttribute("aTime", new BufferAttribute(lTime, 1));
    this.linkHighlightAttr = new BufferAttribute(lHi, 1);
    this.linkGeo.setAttribute("aHighlight", this.linkHighlightAttr);

    this.linkMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uCutoff: { value: this.cutoffTime },
        uColor: { value: new Color(lTheme.color) },
        uHighlightColor: { value: new Color(lTheme.highlightColor) },
        uBaseOpacity: { value: lTheme.opacity },
        uHighlightOpacity: { value: lTheme.highlightOpacity }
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
    this.applySceneBackdrop();
    this.applyLabelTheme();
    this.buildCelestialAndDust();
    this.buildGraphGeometry();
    this.updateHighlights();
    this.clearLabelDom();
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
    this.desiredRadius = Math.min(620, Math.max(260, Math.sqrt(n) * 18 + 140));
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
      for (let i = 0; i < this.data.links.length; i++) {
        const l = this.data.links[i];
        if (l.sourceIndex === active || l.targetIndex === active) {
          lArr[i * 2] = 1;
          lArr[i * 2 + 1] = 1;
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
    const tick = (): void => {
      if (this.disposed) return;
      this.rafId = window.requestAnimationFrame(tick);

      // Gentle ambient rotation when idle
      if (!this.isDragging && this.selectedIndex < 0 && !this.options.lowPowerMode) {
        this.desiredTheta += 0.00045;
      }

      const damp = 0.1;
      this.theta += (this.desiredTheta - this.theta) * damp;
      this.phi += (this.desiredPhi - this.phi) * damp;
      this.radius += (this.desiredRadius - this.radius) * damp;
      this.target.lerp(this.desiredTarget, damp);

      this.updateCameraTransform();
      this.renderer.render(this.scene, this.camera);
      this.updateLabels();
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  /**
   * Renders a crisp single offscreen frame at target poster resolution without
   * keeping preserveDrawingBuffer enabled during interactive browsing.
   */
  public renderOffscreenFrame(width: number, height: number): HTMLCanvasElement {
    const prevW = this.container.clientWidth || 1280;
    const prevH = this.container.clientHeight || 720;
    const prevPR = this.renderer.getPixelRatio();
    const prevScale = this.nodeMat ? (this.nodeMat.uniforms.uScaleMult.value as number) : 1.0;

    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.nodeMat) {
      this.nodeMat.uniforms.uPixelRatio.value = 1;
      this.nodeMat.uniforms.uScaleMult.value = Math.max(1.2, width / 1280);
    }

    this.renderer.render(this.scene, this.camera);

    const out = createEl("canvas");
    out.width = width;
    out.height = height;
    const ctx = out.getContext("2d");
    if (ctx) {
      ctx.drawImage(this.renderer.domElement, 0, 0, width, height);
    }

    // Restore interactive viewport immediately
    this.renderer.setPixelRatio(prevPR);
    this.renderer.setSize(prevW, prevH, false);
    this.camera.aspect = prevW / Math.max(1, prevH);
    this.camera.updateProjectionMatrix();
    if (this.nodeMat) {
      this.nodeMat.uniforms.uPixelRatio.value = prevPR;
      this.nodeMat.uniforms.uScaleMult.value = prevScale;
    }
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

    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

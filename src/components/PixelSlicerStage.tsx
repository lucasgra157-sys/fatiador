import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { AspectFormat, SequenceSlide } from '../types/studio';
import { GRID_SIZE, JELLY_FLAVORS } from '../utils/presets';
import { playCutSound, playRevealFanfare } from '../utils/soundFx';
import { evaluateSlideTime, NUM_CUT_STAGES, SLIDE_DURATION, STAGES } from '../utils/timeline';

export interface PixelSlicerStageHandle {
  captureFrame: () => string | null;
  getCanvas: () => HTMLCanvasElement | null;
}

interface PixelSlicerStageProps {
  slides: SequenceSlide[];
  activeSlideIndex: number;
  onActiveSlideChange: (idx: number) => void;
  format: AspectFormat;
  channelHandle: string;
  playing: boolean;
  onPlayingChange: (playing: boolean) => void;
  playAllSequence: boolean;
  speed: number;
  soundEnabled: boolean;
  globalTime: number;
  onTimeUpdate: (time: number) => void;
  seekTrigger: number;
  zenMode?: boolean;
}

interface StageMap {
  colMap: Uint8Array;
  rowMap: Uint8Array;
  ex: Uint8Array;
  ey: Uint8Array;
  offX: Float32Array;
  offZ: Float32Array;
  cols: number;
  rows: number;
}

const SLAB_W = 4.2;
const CELL_S = SLAB_W / GRID_SIZE;
const SLAB_H = 0.62;
const CAP_H = 0.065;
const GAP_FACTOR = 0.14;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const easeIO = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

function buildStageMaps(): StageMap[] {
  return STAGES.map((st) => {
    const colMap = new Uint8Array(GRID_SIZE);
    const rowMap = new Uint8Array(GRID_SIZE);
    const ex = new Uint8Array(GRID_SIZE);
    const ey = new Uint8Array(GRID_SIZE);

    const fillMap = (n: number, map: Uint8Array, edge: Uint8Array) => {
      for (let i = 0; i < GRID_SIZE; i++) {
        const p = Math.floor((i * n) / GRID_SIZE);
        map[i] = p;
        const first = Math.ceil((p * GRID_SIZE) / n);
        const last = Math.ceil(((p + 1) * GRID_SIZE) / n) - 1;
        edge[i] = Math.min(i - first, last - i);
      }
    };

    fillMap(st.cols, colMap, ex);
    fillMap(st.rows, rowMap, ey);

    const gx = (GAP_FACTOR * SLAB_W) / st.cols;
    const gz = (GAP_FACTOR * SLAB_W) / st.rows;
    const offX = new Float32Array(GRID_SIZE);
    const offZ = new Float32Array(GRID_SIZE);

    for (let i = 0; i < GRID_SIZE; i++) {
      offX[i] = (colMap[i] - (st.cols - 1) / 2) * gx;
      offZ[i] = (rowMap[i] - (st.rows - 1) / 2) * gz;
    }

    return { colMap, rowMap, ex, ey, offX, offZ, cols: st.cols, rows: st.rows };
  });
}

const STAGE_MAPS = buildStageMaps();
const BASE_X = new Float32Array(GRID_SIZE);
const BASE_Z = new Float32Array(GRID_SIZE);
for (let i = 0; i < GRID_SIZE; i++) {
  BASE_X[i] = (i + 0.5) * CELL_S - SLAB_W / 2;
  BASE_Z[i] = (i + 0.5) * CELL_S - SLAB_W / 2;
}

const _tempColor = new THREE.Color();

export const PixelSlicerStage = forwardRef<PixelSlicerStageHandle, PixelSlicerStageProps>(
  function PixelSlicerStage(
    {
      slides,
      activeSlideIndex,
      onActiveSlideChange,
      format,
      channelHandle,
      playing,
      onPlayingChange,
      playAllSequence,
      speed,
      soundEnabled,
      globalTime,
      onTimeUpdate,
      seekTrigger,
      zenMode = false,
    },
    ref
  ) {
    const stageRef = useRef<HTMLDivElement | null>(null);
    const mountRef = useRef<HTMLDivElement | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

    const [contextLost, setContextLost] = useState(false);
    const [hudState, setHudState] = useState({
      cuts: 0,
      pixels: 1,
      isReveal: false,
      showPill: false,
      title: slides[activeSlideIndex]?.titleIntro || 'ADIVINHA QUEM É?',
      revealName: slides[activeSlideIndex]?.revealName || 'SURPRESA!',
      slideNumber: activeSlideIndex + 1,
      totalSlides: slides.length,
    });

    // Mutable refs so the WebGL loop never tears down on React state changes
    const stateRef = useRef({
      slides,
      activeSlideIndex,
      format,
      playing,
      playAllSequence,
      speed,
      soundEnabled,
      uGlobal: globalTime,
      dirty: true,
      forceColor: true,
    });

    const callbacksRef = useRef({
      onActiveSlideChange,
      onPlayingChange,
      onTimeUpdate,
    });

    useEffect(() => {
      callbacksRef.current = { onActiveSlideChange, onPlayingChange, onTimeUpdate };
    }, [onActiveSlideChange, onPlayingChange, onTimeUpdate]);

    useEffect(() => {
      const prev = stateRef.current;
      const slideChanged = prev.slides !== slides || prev.activeSlideIndex !== activeSlideIndex;
      stateRef.current.slides = slides;
      stateRef.current.activeSlideIndex = activeSlideIndex;
      stateRef.current.format = format;
      stateRef.current.playing = playing;
      stateRef.current.playAllSequence = playAllSequence;
      stateRef.current.speed = speed;
      stateRef.current.soundEnabled = soundEnabled;
      if (slideChanged) {
        stateRef.current.forceColor = true;
      }
      stateRef.current.dirty = true;
    }, [slides, activeSlideIndex, format, playing, playAllSequence, speed, soundEnabled]);

    useEffect(() => {
      stateRef.current.uGlobal = globalTime;
      stateRef.current.dirty = true;
    }, [seekTrigger]);

    useImperativeHandle(ref, () => ({
      captureFrame: () => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!renderer || !scene || !camera) return null;
        renderer.render(scene, camera);
        try {
          return renderer.domElement.toDataURL('image/png');
        } catch {
          return null;
        }
      },
      getCanvas: () => rendererRef.current?.domElement || null,
    }));

    useEffect(() => {
      const mount = mountRef.current;
      const container = stageRef.current;
      if (!mount || !container) return;

      // Software WebGL guard
      const isSoftwareGl = (() => {
        try {
          const probe = document.createElement('canvas').getContext('webgl2');
          if (!probe) return true;
          const ext = probe.getExtension('WEBGL_debug_renderer_info');
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
          const gpu = String(probe.getParameter(param));
          probe.getExtension('WEBGL_lose_context')?.loseContext();
          return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        } catch {
          return false;
        }
      })();

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NeutralToneMapping;
      renderer.toneMappingExposure = 1.0;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';

      mount.innerHTML = '';
      mount.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const onLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const onRestored = () => {
        setContextLost(false);
        stateRef.current.dirty = true;
      };
      renderer.domElement.addEventListener('webglcontextlost', onLost);
      renderer.domElement.addEventListener('webglcontextrestored', onRestored);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xf6a96b);
      scene.fog = new THREE.Fog(0xf6a96b, 26, 48);
      sceneRef.current = scene;

      const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 100);
      cameraRef.current = camera;

      // Mandatory studio environment reflection
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
      scene.environment = envTex;
      roomEnv.dispose();
      pmremGenerator.dispose();

      // 3-point warm/cool studio lighting calibrated to prevent highlight washout
      const hemi = new THREE.HemisphereLight(0xfff7ed, 0x9a5b3c, 0.42);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfffbeb, 0.64);
      keyLight.position.set(-3.5, 9.5, 4.5);
      if (!isSoftwareGl) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.left = -6;
        keyLight.shadow.camera.right = 6;
        keyLight.shadow.camera.top = 6;
        keyLight.shadow.camera.bottom = -6;
        keyLight.shadow.bias = -0.0005;
        keyLight.shadow.normalBias = 0.02;
      }
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xfbcfe8, 0.22);
      rimLight.position.set(4.5, 3, -3.5);
      scene.add(rimLight);

      // Procedural warm kid-friendly studio tabletop
      const tableCanvas = document.createElement('canvas');
      tableCanvas.width = 1024;
      tableCanvas.height = 1024;
      const tg = tableCanvas.getContext('2d')!;
      const tGrad = tg.createLinearGradient(0, 0, 0, 1024);
      tGrad.addColorStop(0, '#f39c6b');
      tGrad.addColorStop(0.5, '#e58654');
      tGrad.addColorStop(1, '#d97745');
      tg.fillStyle = tGrad;
      tg.fillRect(0, 0, 1024, 1024);

      let seed = 11;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      for (let i = 0; i < 240; i++) {
        tg.strokeStyle =
          rand() < 0.5
            ? `rgba(140, 62, 28, ${0.04 + rand() * 0.08})`
            : `rgba(255, 226, 195, ${0.05 + rand() * 0.09})`;
        tg.lineWidth = 0.8 + rand() * 2.4;
        const y = rand() * 1024;
        tg.beginPath();
        tg.moveTo(0, y);
        for (let x = 0; x <= 1024; x += 64) {
          tg.lineTo(x, y + (rand() - 0.5) * 4);
        }
        tg.stroke();
      }
      for (let i = 0; i < 6; i++) {
        tg.fillStyle = 'rgba(110, 45, 18, 0.16)';
        tg.fillRect(0, i * 170, 1024, 2);
      }

      const tableTex = new THREE.CanvasTexture(tableCanvas);
      tableTex.colorSpace = THREE.SRGBColorSpace;
      tableTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

      const tableGeo = new THREE.PlaneGeometry(36, 36);
      const tableMat = new THREE.MeshStandardMaterial({
        map: tableTex,
        roughness: 0.82,
        metalness: 0.02,
        envMapIntensity: 0.25,
      });
      const tableMesh = new THREE.Mesh(tableGeo, tableMat);
      tableMesh.rotation.x = -Math.PI / 2;
      tableMesh.receiveShadow = true;
      scene.add(tableMesh);

      // Soft contact shadow plane
      const shadowCanvas = document.createElement('canvas');
      shadowCanvas.width = shadowCanvas.height = 256;
      const sg = shadowCanvas.getContext('2d')!;
      const sGrad = sg.createRadialGradient(128, 128, 30, 128, 128, 128);
      sGrad.addColorStop(0, 'rgba(45, 16, 4, 0.45)');
      sGrad.addColorStop(1, 'rgba(45, 16, 4, 0)');
      sg.fillStyle = sGrad;
      sg.fillRect(0, 0, 256, 256);
      const shadowTex = new THREE.CanvasTexture(shadowCanvas);
      const shadowGeo = new THREE.PlaneGeometry(SLAB_W * 1.55, SLAB_W * 1.55);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      });
      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.y = 0.02;
      scene.add(shadowMesh);

      // Instanced gelatin slab (base + glossy top cap)
      const COUNT = GRID_SIZE * GRID_SIZE;
      const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
      const baseMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.25,
        metalness: 0.02,
        clearcoat: 0.65,
        clearcoatRoughness: 0.15,
        envMapIntensity: 0.55,
      });
      const capMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.22,
        metalness: 0.0,
        clearcoat: 0.65,
        clearcoatRoughness: 0.14,
        envMapIntensity: 0.55,
      });

      const baseMesh = new THREE.InstancedMesh(unitBoxGeo, baseMat, COUNT);
      const capMesh = new THREE.InstancedMesh(unitBoxGeo, capMat, COUNT);
      baseMesh.frustumCulled = false;
      capMesh.frustumCulled = false;
      scene.add(baseMesh);
      scene.add(capMesh);

      // Composite 4-part kid-friendly rounded toy slicer knife
      const knifeWrap = new THREE.Group();
      const knife = new THREE.Group();
      knifeWrap.add(knife);

      const L = SLAB_W * 1.22;
      const kh = 0.72;
      const kr = 0.22;
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(0, 0);
      bladeShape.lineTo(L - kr, 0);
      bladeShape.quadraticCurveTo(L + 0.05, 0, L + 0.05, kr);
      bladeShape.lineTo(L + 0.05, kh - kr * 0.6);
      bladeShape.quadraticCurveTo(L + 0.05, kh, L - kr, kh);
      bladeShape.lineTo(0, kh);
      bladeShape.closePath();

      const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
        depth: 0.09,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.035,
        bevelSegments: 4,
        curveSegments: 12,
      });
      bladeGeo.translate(-L / 2, 0, -0.045);

      const bladeMat = new THREE.MeshPhysicalMaterial({
        color: 0x2dd4bf,
        roughness: 0.16,
        metalness: 0.08,
        clearcoat: 0.9,
      });
      const handleMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        roughness: 0.42,
        metalness: 0.05,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        roughness: 0.35,
        metalness: 0.05,
      });

      const bladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
      knife.add(bladeMesh);

      const handleGeo = new THREE.CylinderGeometry(0.17, 0.17, 1.32, 24);
      handleGeo.rotateZ(Math.PI / 2);
      const handleMesh = new THREE.Mesh(handleGeo, handleMat);
      handleMesh.position.set(-L / 2 - 0.62, kh * 0.62, 0);
      handleMesh.scale.set(1, 1.48, 1.1);
      knife.add(handleMesh);

      const pommelGeo = new THREE.SphereGeometry(0.21, 24, 16);
      const pommelMesh = new THREE.Mesh(pommelGeo, accentMat);
      pommelMesh.position.set(-L / 2 - 1.28, kh * 0.62, 0);
      pommelMesh.scale.set(0.75, 1.48, 1.1);
      knife.add(pommelMesh);

      const guardGeo = new THREE.BoxGeometry(0.13, kh * 0.96, 0.22);
      const guardMesh = new THREE.Mesh(guardGeo, accentMat);
      guardMesh.position.set(-L / 2 - 0.02, kh * 0.5, 0);
      knife.add(guardMesh);

      knifeWrap.visible = false;
      scene.add(knifeWrap);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      const ox = new Float32Array(GRID_SIZE);
      const oz = new Float32Array(GRID_SIZE);
      const sr = new Float32Array(GRID_SIZE * GRID_SIZE);
      const sgArr = new Float32Array(GRID_SIZE * GRID_SIZE);
      const sb = new Float32Array(GRID_SIZE * GRID_SIZE);
      const cn = new Float32Array(GRID_SIZE * GRID_SIZE);

      let lastColorKey = -1;
      let lastColorSlideId = '';
      let lastMatKey = '';
      let lastCutSoundKey = -1;
      let lastRevealPlayedSlide = '';
      let lastHudKey = '';
      let lastNotifiedSlide = stateRef.current.activeSlideIndex;
      let lastTimeEmit = 0;

      // Camera smooth damping state
      let camY = stateRef.current.format === '16:9' ? 13.0 : 19.2;
      let camZ = stateRef.current.format === '16:9' ? 5.1 : 7.6;
      let lookZ = stateRef.current.format === '16:9' ? 0.14 : 0.35;

      function applyFlavorBase(flavorId: SequenceSlide['flavor']) {
        const fl = JELLY_FLAVORS[flavorId] || JELLY_FLAVORS.uva;
        _tempColor.setRGB(fl.baseRgb[0], fl.baseRgb[1], fl.baseRgb[2], THREE.SRGBColorSpace);
        for (let i = 0; i < COUNT; i++) {
          baseMesh.setColorAt(i, _tempColor);
        }
        if (baseMesh.instanceColor) baseMesh.instanceColor.needsUpdate = true;
      }

      function applyCapColors(k: number, slide: SequenceSlide) {
        const m = STAGE_MAPS[k];
        const st = STAGES[k];
        const np = st.cols * st.rows;
        const pix = slide.pixelData;
        const fl = JELLY_FLAVORS[slide.flavor] || JELLY_FLAVORS.uva;
        const [jr, jg, jb] = fl.topRgb;

        sr.fill(0, 0, np);
        sgArr.fill(0, 0, np);
        sb.fill(0, 0, np);
        cn.fill(0, 0, np);

        for (let j = 0; j < GRID_SIZE; j++) {
          const rj = m.rowMap[j] * st.cols;
          for (let i = 0; i < GRID_SIZE; i++) {
            const p = rj + m.colMap[i];
            const q = (j * GRID_SIZE + i) * 3;
            sr[p] += pix[q];
            sgArr[p] += pix[q + 1];
            sb[p] += pix[q + 2];
            cn[p]++;
          }
        }

        const kk = k === NUM_CUT_STAGES ? 1 : Math.pow(k / NUM_CUT_STAGES, 0.85) * 0.96;
        const bevel = Math.max(1, Math.round((0.11 / CELL_S) * (1 - 0.7 * kk)));

        for (let j = 0; j < GRID_SIZE; j++) {
          const rj = m.rowMap[j] * st.cols;
          for (let i = 0; i < GRID_SIZE; i++) {
            const p = rj + m.colMap[i];
            const n = cn[p] || 1;
            let r = sr[p] / n;
            let g = sgArr[p] / n;
            let b = sb[p] / n;
            if (k === NUM_CUT_STAGES) {
              const q = (j * GRID_SIZE + i) * 3;
              r = pix[q];
              g = pix[q + 1];
              b = pix[q + 2];
            }
            const jj = jr + (j / GRID_SIZE - 0.5) * 0.06;
            let R = lerp(jj, r, kk);
            let G = lerp(jg, g, kk);
            let B = lerp(jb, b, kk);
            const e = Math.min(m.ex[i], m.ey[j]);
            if (e < bevel && kk < 1) {
              const f = (1 - e / bevel) * 0.28 * (1 - kk);
              R += (1 - R) * f;
              G += (1 - G) * f;
              B += (1 - B) * f;
            }
            _tempColor.setRGB(R, G, B, THREE.SRGBColorSpace);
            capMesh.setColorAt(j * GRID_SIZE + i, _tempColor);
          }
        }
        if (capMesh.instanceColor) capMesh.instanceColor.needsUpdate = true;
      }

      function applyMatrices(kPrev: number, kNew: number, e: number, gs: number, hs: number) {
        const a = STAGE_MAPS[kPrev];
        const b = STAGE_MAPS[kNew];
        for (let i = 0; i < GRID_SIZE; i++) {
          ox[i] = lerp(a.offX[i], b.offX[i], e) * gs;
          oz[i] = lerp(a.offZ[i], b.offZ[i], e) * gs;
        }
        const bh = SLAB_H * hs;
        const sc = CELL_S * 1.02;
        const ba = baseMesh.instanceMatrix.array as Float32Array;
        const ca = capMesh.instanceMatrix.array as Float32Array;

        let o = 0;
        for (let j = 0; j < GRID_SIZE; j++) {
          const z = BASE_Z[j] + oz[j];
          for (let i = 0; i < GRID_SIZE; i++) {
            const x = BASE_X[i] + ox[i];
            ba[o] = sc; ba[o + 1] = 0; ba[o + 2] = 0; ba[o + 3] = 0;
            ba[o + 4] = 0; ba[o + 5] = bh; ba[o + 6] = 0; ba[o + 7] = 0;
            ba[o + 8] = 0; ba[o + 9] = 0; ba[o + 10] = sc; ba[o + 11] = 0;
            ba[o + 12] = x; ba[o + 13] = bh / 2 + 0.025; ba[o + 14] = z; ba[o + 15] = 1;

            ca[o] = sc; ca[o + 1] = 0; ca[o + 2] = 0; ca[o + 3] = 0;
            ca[o + 4] = 0; ca[o + 5] = CAP_H; ca[o + 6] = 0; ca[o + 7] = 0;
            ca[o + 8] = 0; ca[o + 9] = 0; ca[o + 10] = sc; ca[o + 11] = 0;
            ca[o + 12] = x; ca[o + 13] = bh + CAP_H / 2 + 0.025; ca[o + 14] = z; ca[o + 15] = 1;
            o += 16;
          }
        }
        baseMesh.instanceMatrix.needsUpdate = true;
        capMesh.instanceMatrix.needsUpdate = true;
      }

      function resize() {
        if (!container) return;
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        stateRef.current.dirty = true;
      }

      const ro = new ResizeObserver(resize);
      ro.observe(container);
      resize();

      let frameId = 0;
      let disposed = false;
      let lastNow = performance.now();

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      function renderScene(dt: number) {
        const st = stateRef.current;
        const slideCount = Math.max(1, st.slides.length);
        const totalDur = st.playAllSequence ? slideCount * SLIDE_DURATION : SLIDE_DURATION;

        if (st.uGlobal > totalDur) st.uGlobal = totalDur;
        if (st.uGlobal < 0) st.uGlobal = 0;

        let slideIdx = st.activeSlideIndex;
        let localU = st.uGlobal;

        if (st.playAllSequence) {
          slideIdx = Math.min(slideCount - 1, Math.floor(st.uGlobal / SLIDE_DURATION));
          localU = st.uGlobal - slideIdx * SLIDE_DURATION;
          if (slideIdx !== lastNotifiedSlide) {
            lastNotifiedSlide = slideIdx;
            callbacksRef.current.onActiveSlideChange(slideIdx);
          }
        } else {
          slideIdx = clamp(st.activeSlideIndex, 0, slideCount - 1);
          localU = clamp(st.uGlobal, 0, SLIDE_DURATION);
        }

        const slide = st.slides[slideIdx] || st.slides[0];
        if (!slide) return;

        const ev = evaluateSlideTime(localU);

        // Sound effects during active playback
        if (st.playing && st.soundEnabled) {
          if (ev.k >= 1 && ev.r === 0 && ev.k !== lastCutSoundKey) {
            lastCutSoundKey = ev.k;
            playCutSound(ev.k, NUM_CUT_STAGES);
          } else if (ev.k === 0) {
            lastCutSoundKey = -1;
          }
          if (ev.r > 0.35 && lastRevealPlayedSlide !== `${slide.id}-${slideIdx}`) {
            lastRevealPlayedSlide = `${slide.id}-${slideIdx}`;
            playRevealFanfare();
          } else if (ev.r === 0) {
            lastRevealPlayedSlide = '';
          }
        }

        if (lastColorSlideId !== slide.id || st.forceColor) {
          applyFlavorBase(slide.flavor);
          lastColorSlideId = slide.id;
          lastColorKey = -1;
          st.forceColor = false;
        }

        const matKey = `${slide.id}|${ev.k}|${ev.e.toFixed(3)}|${ev.re.toFixed(3)}`;
        if (matKey !== lastMatKey) {
          lastMatKey = matKey;
          if (lastColorKey !== ev.kAssign) {
            applyCapColors(ev.kAssign, slide);
            lastColorKey = ev.kAssign;
          }
          applyMatrices(ev.kPrev, ev.k, ev.e, ev.gs, ev.hs);
        } else if (lastColorKey !== ev.kAssign) {
          applyCapColors(ev.kAssign, slide);
          lastColorKey = ev.kAssign;
        }

        // Smoothly remove glossy overhead glare as pixels reveal the crisp artwork
        const cutProgress = ev.kAssign / NUM_CUT_STAGES;
        const glareFade = Math.max(ev.re, cutProgress * 0.45);
        capMat.envMapIntensity = lerp(0.55, 0.04, glareFade);
        capMat.clearcoat = lerp(0.65, 0.0, ev.re);
        capMat.roughness = lerp(0.22, 0.82, ev.re);

        // Knife animation
        const cutting = ev.k >= 1 && ev.r === 0 && ev.local < 0.78;
        knifeWrap.visible = cutting;
        if (cutting) {
          const vertical = ev.k % 2 === 1;
          const dir = ev.k % 4 < 2 ? 1 : -1;
          const t = easeIO(clamp(ev.local / 0.72, 0, 1));
          const reach = SLAB_W * 0.95;
          const p = lerp(-reach, reach, dir > 0 ? t : 1 - t);
          const dip = Math.sin(Math.PI * clamp(ev.local / 0.72, 0, 1));
          const y = lerp(0.58, -0.04, Math.pow(dip, 0.6));
          knifeWrap.position.set(vertical ? p : -SLAB_W * 0.08, y, vertical ? -SLAB_W * 0.08 : p);
          knifeWrap.rotation.y = vertical ? Math.PI / 2 : 0;
          knife.rotation.z = (vertical ? -1 : 1) * (1 - dip) * 0.12 * dir;
        }

        // Camera framing for 16:9 Horizontal YouTube Kids vs 9:16 Shorts
        const isHorizontal = st.format === '16:9';
        const targetCamY = isHorizontal ? lerp(12.8, 12.2, ev.re) : lerp(19.2, 18.6, ev.re);
        const targetCamZ = isHorizontal ? lerp(5.0, 2.9, ev.re) : lerp(7.6, 4.2, ev.re);
        const targetLookZ = isHorizontal ? lerp(0.14, 0.1, ev.re) : lerp(0.35, 0.3, ev.re);

        camY = THREE.MathUtils.damp(camY, targetCamY, 10, dt);
        camZ = THREE.MathUtils.damp(camZ, targetCamZ, 10, dt);
        lookZ = THREE.MathUtils.damp(lookZ, targetLookZ, 10, dt);

        camera.position.set(0, camY, camZ);
        camera.lookAt(0, 0, lookZ);
        camera.updateMatrixWorld();

        renderer.render(scene, camera);

        // Sync HUD text cleanly
        const stageInfo = STAGES[ev.kAssign];
        const px = stageInfo.cols * stageInfo.rows;
        const isReveal = ev.r > 0.35;
        const showPill = ev.r > 0.85;
        const nextHudKey = `${stageInfo.c}|${px}|${isReveal}|${showPill}|${slide.id}|${slideIdx}|${slideCount}`;
        if (nextHudKey !== lastHudKey) {
          lastHudKey = nextHudKey;
          setHudState({
            cuts: stageInfo.c,
            pixels: px,
            isReveal,
            showPill,
            title: slide.titleIntro,
            revealName: slide.revealName,
            slideNumber: slideIdx + 1,
            totalSlides: slideCount,
          });
        }
      }

      function tick() {
        if (disposed) return;
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastNow) / 1000);
        lastNow = now;

        const st = stateRef.current;
        const slideCount = Math.max(1, st.slides.length);
        const totalDur = st.playAllSequence ? slideCount * SLIDE_DURATION : SLIDE_DURATION;

        if (st.playing) {
          st.uGlobal += dt * st.speed;
          if (st.uGlobal >= totalDur) {
            st.uGlobal = totalDur;
            st.playing = false;
            callbacksRef.current.onPlayingChange(false);
          }
          st.dirty = true;
          if (now - lastTimeEmit > 60 || !st.playing) {
            lastTimeEmit = now;
            callbacksRef.current.onTimeUpdate(st.uGlobal);
          }
        }

        const settlingCam =
          Math.abs(camY - (st.format === '16:9' ? 12.8 : 19.2)) > 0.02 && st.dirty;

        if (st.dirty || settlingCam) {
          st.dirty = false;
          renderScene(dt || 0.016);
        }

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      }

      // Initial draw
      renderScene(0.016);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        ro.disconnect();
        renderer.domElement.removeEventListener('webglcontextlost', onLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
        unitBoxGeo.dispose();
        baseMat.dispose();
        capMat.dispose();
        tableGeo.dispose();
        tableMat.dispose();
        tableTex.dispose();
        shadowGeo.dispose();
        shadowMat.dispose();
        shadowTex.dispose();
        bladeGeo.dispose();
        bladeMat.dispose();
        handleGeo.dispose();
        handleMat.dispose();
        pommelGeo.dispose();
        accentMat.dispose();
        guardGeo.dispose();
        envTex.dispose();
        renderer.dispose();
      };
    }, []);

    const isHorizontal = format === '16:9';

    return (
      <div
        ref={stageRef}
        className={`relative overflow-hidden rounded-3xl bg-[#f6a96b] shadow-xl border-4 border-white select-none mx-auto transition-transform duration-200 ${
          isHorizontal
            ? zenMode
              ? 'w-full max-w-[1100px] aspect-video'
              : 'w-full aspect-video'
            : zenMode
              ? 'w-full max-w-[420px] aspect-[9/16]'
              : 'w-full max-w-[360px] aspect-[9/16]'
        }`}
      >
        {/* Dedicated empty WebGL mount container */}
        <div ref={mountRef} className="absolute inset-0" />

        {/* Fallback if WebGL context is lost */}
        {contextLost && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-amber-100 p-6 text-center text-indigo-950">
            <p className="font-display text-2xl font-bold">Recarregando palco 3D...</p>
            <p className="mt-2 text-sm">A placa de vídeo reiniciou o desenho.</p>
          </div>
        )}

        {/* Measured subtle stage vignette */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(120% 80% at 50% 48%, rgba(0,0,0,0) 48%, rgba(45,12,0,0.38) 100%), linear-gradient(to bottom, rgba(35,10,0,0.42) 0%, rgba(0,0,0,0) 24%, rgba(0,0,0,0) 76%, rgba(35,10,0,0.45) 100%)',
          }}
        />

        {/* Semantic HUD Overlays */}
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-4 sm:p-6">
          {/* Top Title & Slide Indicator */}
          <div className="flex flex-col items-center text-center pt-1 sm:pt-2">
            {hudState.totalSlides > 1 && (
              <span className="mb-1 text-xs font-extrabold uppercase tracking-wider text-white/90 drop-shadow">
                Desafio {hudState.slideNumber} de {hudState.totalSlides}
              </span>
            )}
            <h2
              className={`font-display font-bold uppercase tracking-tight leading-none transition-colors duration-200 ${
                isHorizontal ? 'text-2xl sm:text-4xl md:text-5xl' : 'text-2xl sm:text-3xl'
              } ${hudState.isReveal ? 'text-[#FDE047]' : 'text-white'}`}
              style={{
                textShadow: '0 4px 0 rgba(76, 29, 149, 0.55), 0 8px 20px rgba(0,0,0,0.35)',
                WebkitTextStroke: isHorizontal ? '2px rgba(49, 16, 95, 0.5)' : '1.5px rgba(49, 16, 95, 0.5)',
                paintOrder: 'stroke fill',
              }}
            >
              {hudState.isReveal ? `${hudState.revealName}!` : hudState.title}
            </h2>
          </div>

          {/* Bottom Channel & Pixel Counter */}
          <div className="flex flex-col items-center text-center gap-1.5 pb-1">
            {hudState.showPill ? (
              <div className="rounded-full border-2 border-[#EC4899] bg-[#1E1B4B] px-4 py-1 text-xs sm:text-sm font-display font-bold uppercase text-white shadow-lg">
                INSCREVA-SE <span className="text-[#F472B6]">{channelHandle || '@CanalKids'}</span>
              </div>
            ) : (
              <span className="text-xs sm:text-sm font-bold text-white/80 drop-shadow">
                {channelHandle || '@CanalKids'}
              </span>
            )}

            <div className="flex items-baseline gap-3 text-white drop-shadow">
              <span className="font-mono-num text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-100">
                {hudState.cuts.toLocaleString('pt-BR')} {hudState.cuts === 1 ? 'corte' : 'cortes'}
              </span>
              <span aria-hidden="true" className="text-white/60">
                ·
              </span>
              <span
                className={`font-display font-bold uppercase ${
                  isHorizontal ? 'text-xl sm:text-3xl' : 'text-lg sm:text-2xl'
                } text-white`}
                style={{ textShadow: '0 3px 0 rgba(76, 29, 149, 0.55)' }}
              >
                {hudState.pixels.toLocaleString('pt-BR')} {hudState.pixels === 1 ? 'pixel' : 'pixels'}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }
);

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import {
  projectileState,
  type Apparatus,
  type ProjectileParams,
  type RecordedMark,
} from '../experiment/projectile';
import { APPARATUS_SPECS, MATERIALS } from '../experiment/projectileSpec';

interface Props {
  params: ProjectileParams;
  theme: M3ThemeTokens;
  recordedMarks?: RecordedMark[];
  /** 斜槽滚下阶段进度 0..1；1 表示球已到达槽口 */
  rollProgress?: number;
}

type CamPreset = 'front' | 'studio' | 'chute';

function makeWoodTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c8a67d';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) {
    g.strokeStyle = i % 2 ? 'rgba(92,58,28,0.14)' : 'rgba(255,235,205,0.10)';
    g.lineWidth = 1 + (i % 4);
    g.beginPath();
    const y = (i * 3.3) % 512;
    g.moveTo(0, y);
    g.bezierCurveTo(170, y + ((i % 7) - 3) * 3, 340, y - ((i % 5) - 2) * 3, 512, y);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeGridTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 560;
  c.height = 720;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f8f7f2';
  g.fillRect(0, 0, 560, 720);
  // 细密方格（0.05 m）与主方格（0.2 m）
  g.strokeStyle = 'rgba(15, 23, 42, 0.08)';
  g.lineWidth = 1;
  for (let i = 0; i <= 28; i++) {
    const x = (i * 560) / 28;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 720);
    g.stroke();
  }
  for (let i = 0; i <= 36; i++) {
    const y = (i * 720) / 36;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(560, y);
    g.stroke();
  }
  g.strokeStyle = 'rgba(2, 132, 199, 0.34)';
  g.lineWidth = 1.6;
  for (let i = 0; i <= 7; i++) {
    const x = (i * 560) / 7;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 720);
    g.stroke();
  }
  for (let i = 0; i <= 9; i++) {
    const y = (i * 720) / 9;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(560, y);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildMaterials(theme: M3ThemeTokens) {
  const s = MATERIALS;
  const woodTex = makeWoodTex();
  const gridTex = makeGridTex();
  const std = (
    hex: string,
    metalness: number,
    roughness: number,
    extra: THREE.MeshStandardMaterialParameters = {}
  ) =>
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex),
      metalness,
      roughness,
      ...extra,
    });

  return {
    chute: std('#b8c2cc', s.chute.metalness, s.chute.roughness),
    rail: std('#334155', s.rail.metalness, s.rail.roughness),
    board: std('#c9a67d', s.board.metalness, s.board.roughness, { map: woodTex }),
    paper: std('#f8f7f2', s.paper.metalness, s.paper.roughness, { map: gridTex }),
    carbon: std('#1d4ed8', s.carbon.metalness, s.carbon.roughness),
    ball: std('#e2e8f0', s.ball.metalness, s.ball.roughness),
    ballB: std('#f59e0b', 0.85, 0.16),
    plumb: std('#d97706', s.plumb.metalness, s.plumb.roughness),
    stop: std('#94a3b8', s.stop.metalness, s.stop.roughness, { side: THREE.DoubleSide }),
    camera: std('#1e293b', s.camera.metalness, s.camera.roughness),
    glow: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fef08a'),
      emissive: new THREE.Color('#facc15'),
      emissiveIntensity: 1.0,
      roughness: 0.35,
    }),
    spring: std('#cbd5e1', s.spring.metalness, s.spring.roughness, { side: THREE.DoubleSide }),
    hammer: std('#b47a44', s.hammer.metalness, s.hammer.roughness, { map: woodTex }),
    glass: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#bae6fd'),
      transparent: true,
      opacity: 0.45,
      roughness: 0.06,
      transmission: 0.6,
      side: THREE.DoubleSide,
    }),
    ghost: new THREE.MeshStandardMaterial({
      color: new THREE.Color(theme.primary),
      transparent: true,
      opacity: 0.36,
      roughness: 0.2,
      metalness: 0.5,
    }),
    desk: std(theme.isDark ? '#172030' : '#e2e8f0', 0.04, 0.88),
    _textures: [woodTex, gridTex],
  };
}

/**
 * 3D PBR 虚拟物理实验室：
 * - RoomEnvironment IBL 环境反射 + 三点工作室布光 + 软阴影
 * - 背板倾斜/末端倾角/挡板 N 升降/小锤挥动弹性金属片/频闪曝光残影全部与 projectile.ts 同步
 */
export const ProjectileLab3D: React.FC<Props> = ({ params, theme, recordedMarks = [], rollProgress = 1 }) => {
  const host = useRef<HTMLDivElement>(null);
  const data = useRef({ params, theme, recordedMarks, rollProgress });
  data.current = { params, theme, recordedMarks, rollProgress };

  const [ready, setReady] = useState(false);
  const [err, setErr] = useState('');
  const [camPreset, setCamPreset] = useState<CamPreset>('studio');
  const camTargetRef = useRef<{ pos: THREE.Vector3; look: THREE.Vector3 } | null>(null);

  const pickCamPreset = (preset: CamPreset) => {
    setCamPreset(preset);
    if (preset === 'front') {
      camTargetRef.current = { pos: new THREE.Vector3(0.65, 1.08, 2.75), look: new THREE.Vector3(0.65, 1.0, 0.02) };
    } else if (preset === 'studio') {
      camTargetRef.current = { pos: new THREE.Vector3(1.55, 1.60, 2.55), look: new THREE.Vector3(0.55, 1.08, 0.06) };
    } else {
      camTargetRef.current = { pos: new THREE.Vector3(-0.35, 1.80, 1.28), look: new THREE.Vector3(0.02, 1.68, 0.12) };
    }
  };

  useEffect(() => {
    const el = host.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const sc = new THREE.Scene();
    sc.background = new THREE.Color(theme.isDark ? '#0b111a' : '#eef2f6');
    sc.fog = new THREE.FogExp2(theme.isDark ? '#0b111a' : '#eef2f6', 0.06);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    sc.environment = envTex;
    sc.environmentIntensity = theme.isDark ? 0.65 : 0.9;

    const camera = new THREE.PerspectiveCamera(40, 1.5, 0.08, 40);
    camera.position.set(1.55, 1.60, 2.55);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0.55, 1.08, 0.06);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxDistance = 7;
    controls.minDistance = 0.7;
    controls.maxPolarAngle = Math.PI * 0.52;

    // 三点布光：暖主光 + 冷填充 + 轮廓背光
    const keyLight = new THREE.DirectionalLight('#fff8eb', 2.0);
    keyLight.position.set(2.4, 3.8, 3.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 12;
    keyLight.shadow.camera.left = -2;
    keyLight.shadow.camera.right = 2.5;
    keyLight.shadow.camera.top = 2.5;
    keyLight.shadow.camera.bottom = -0.5;
    sc.add(keyLight);

    const hemi = new THREE.HemisphereLight('#e0f2fe', '#94a3b8', 0.75);
    sc.add(hemi);

    const rimLight = new THREE.DirectionalLight('#7dd3fc', 0.65);
    rimLight.position.set(-2.5, 2.2, -2.0);
    sc.add(rimLight);

    const M = buildMaterials(theme);

    const shadowed = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };
    const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) => {
      const m = shadowed(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      return m;
    };

    // 实验桌台面
    const desk = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.14, 3.2), M.desk);
    desk.position.set(0.6, -0.07, 0.35);
    desk.receiveShadow = true;
    sc.add(desk);

    // 铁架台立柱与底座（固定保持竖直）
    const standGroup = new THREE.Group();
    const railL = box(0.06, 2.08, 0.09, M.rail, -0.09, 1.04, 0);
    const railR = box(0.06, 2.08, 0.09, M.rail, 1.49, 1.04, 0);
    const footL = box(0.24, 0.04, 0.38, M.rail, -0.09, 0.02, 0.08);
    const footR = box(0.24, 0.04, 0.38, M.rail, 1.49, 0.02, 0.08);
    standGroup.add(railL, railR, footL, footR);
    sc.add(standGroup);

    // 可随背板竖直校准状态一起偏转的背板组（枢轴在槽口原点 (0.02, 1.85, 0)）
    const boardPivot = new THREE.Group();
    boardPivot.position.set(0.02, 1.85, 0);
    sc.add(boardPivot);

    const board = box(1.5, 1.9, 0.055, M.board, 0.68, -0.9, -0.025);
    const paper = box(1.4, 1.8, 0.004, M.paper, 0.68, -0.9, 0.006);
    boardPivot.add(board, paper);

    // ── 装置 1：斜槽描迹 ──
    const chute = new THREE.Group();
    // 末端落在槽口原点 (0.02, 1.85)，与坐标纸原点、平抛轨迹起点三者重合
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.66, 2.06, 0.14),
      new THREE.Vector3(-0.46, 1.99, 0.14),
      new THREE.Vector3(-0.24, 1.90, 0.14),
      new THREE.Vector3(0.02, 1.85, 0.14),
    ]);
    // 槽体采用真实 U 形双侧边轨
    const troughBase = shadowed(new THREE.TubeGeometry(curve, 40, 0.036, 12, false), M.chute);
    const edgeFront = shadowed(new THREE.TubeGeometry(curve, 40, 0.011, 8, false), M.chute);
    edgeFront.position.z = 0.042;
    const edgeBack = edgeFront.clone();
    edgeBack.position.z = -0.042;

    // 可随 tiltDeg 转动的水平末端段
    const endPivot = new THREE.Group();
    endPivot.position.set(-0.08, 1.85, 0.14);
    const endFloor = box(0.12, 0.016, 0.09, M.chute, 0.05, -0.03, 0);
    const endWallF = box(0.12, 0.032, 0.012, M.chute, 0.05, -0.015, 0.042);
    const endWallB = box(0.12, 0.032, 0.012, M.chute, 0.05, -0.015, -0.042);
    endPivot.add(endFloor, endWallF, endWallB);

    // 倾斜挡板 N + 复写纸条（组内可随 stopY 上下平移）
    const stopGroup = new THREE.Group();
    const stopPlate = box(0.42, 0.018, 0.22, M.stop, 0, 0, 0.08);
    stopPlate.rotation.z = -0.18;
    const carbonStrip = box(0.4, 0.004, 0.18, M.carbon, 0, 0.011, 0.08);
    carbonStrip.rotation.z = -0.18;
    stopGroup.add(stopPlate, carbonStrip);

    // 黄铜铅垂线（固定保持真实竖直，不随 boardPivot 偏转）
    const plumbLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(1.42, 1.88, 0.05),
        new THREE.Vector3(1.42, 0.18, 0.05),
      ]),
      new THREE.LineBasicMaterial({ color: '#d97706' })
    );
    const plumbCone = shadowed(new THREE.ConeGeometry(0.032, 0.1, 18), M.plumb);
    plumbCone.position.set(1.42, 0.13, 0.05);
    plumbCone.rotation.z = Math.PI;

    chute.add(troughBase, edgeFront, edgeBack, endPivot, stopGroup, plumbLine, plumbCone);
    sc.add(chute);

    // ── 装置 2：频闪照相 ──
    const flash = new THREE.Group();
    const camBody = box(0.28, 0.2, 0.22, M.camera, 0.06, 1.15, 0.92);
    const lensBarrel = shadowed(new THREE.CylinderGeometry(0.068, 0.074, 0.14, 24), M.rail);
    lensBarrel.rotation.x = Math.PI / 2;
    lensBarrel.position.set(0.06, 1.15, 0.76);
    const lensGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.015, 24), M.glass);
    lensGlass.rotation.x = Math.PI / 2;
    lensGlass.position.set(0.06, 1.15, 0.69);
    const flashRing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 10, 28), M.glow);
    flashRing.position.set(0.06, 1.15, 0.73);
    const tripodLeg1 = shadowed(new THREE.CylinderGeometry(0.012, 0.01, 1.12, 8), M.rail);
    tripodLeg1.position.set(0.06, 0.54, 0.92);
    flash.add(camBody, lensBarrel, lensGlass, flashRing, tripodLeg1);
    sc.add(flash);

    // ── 装置 3：对比实验（弹性金属片 + 转动木柄小锤 + 升降落地垫） ──
    const compare = new THREE.Group();
    const springPivot = new THREE.Group();
    springPivot.position.set(-0.08, 1.85, 0.14);
    const springBlade = box(0.016, 0.34, 0.09, M.spring, 0, 0.04, 0);
    springPivot.add(springBlade);

    const hammerPivot = new THREE.Group();
    hammerPivot.position.set(-0.34, 1.82, 0.14);
    const hammerHandle = shadowed(new THREE.CylinderGeometry(0.015, 0.015, 0.38, 10), M.hammer);
    hammerHandle.position.set(0, 0.19, 0);
    const hammerHead = box(0.12, 0.075, 0.095, M.plumb, 0.03, 0.38, 0);
    hammerPivot.add(hammerHandle, hammerHead);

    const comparePad = box(1.5, 0.04, 0.45, M.rail, 0.62, 0.05, 0.12);
    // A/B 等高水平连线
    const syncGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.16, 1.85, 0.14),
      new THREE.Vector3(0.02, 1.85, 0.14),
    ]);
    const syncLine = new THREE.Line(
      syncGeo,
      new THREE.LineDashedMaterial({ color: '#10b981', dashSize: 0.04, gapSize: 0.025 })
    );
    compare.add(springPivot, hammerPivot, comparePad, syncLine);
    sc.add(compare);

    // 钢球 A（镀铬）与对比自由落体球 B（琥珀钛金）
    const ball = shadowed(new THREE.SphereGeometry(0.038, 28, 22), M.ball);
    const ballB = shadowed(new THREE.SphereGeometry(0.038, 28, 22), M.ballB);
    sc.add(ball, ballB);

    // 轨迹曲线引导线
    const trajGeo = new THREE.BufferGeometry();
    const trajMat = new THREE.LineBasicMaterial({ color: new THREE.Color(theme.primary) });
    const trajLine = new THREE.Line(trajGeo, trajMat);
    sc.add(trajLine);

    // 复写印迹 / 频闪曝光残影（InstancedMesh）
    const markGeo = new THREE.SphereGeometry(0.015, 10, 8);
    const marksMesh = new THREE.InstancedMesh(markGeo, M.carbon, 32);
    const ghostGeo = new THREE.SphereGeometry(0.032, 16, 12);
    const ghostMesh = new THREE.InstancedMesh(ghostGeo, M.ghost, 20);
    sc.add(marksMesh, ghostMesh);

    el.appendChild(renderer.domElement);
    setReady(true);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setErr('WebGL 上下文暂停，正在恢复…');
    };
    const onContextRestored = () => {
      setErr('');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    let raf = 0;
    let frame = 0;
    const resize = () => {
      const w = Math.max(320, el.clientWidth);
      const h = Math.max(260, el.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    const dummy = new THREE.Object3D();
    const tick = () => {
      frame++;
      const { params: pr, recordedMarks: rec, rollProgress: rp0 } = data.current;
      const S = projectileState(pr);
      const a: Apparatus = pr.apparatus;
      const rp = Math.max(0, Math.min(1, rp0));
      const spec = APPARATUS_SPECS[a];

      chute.visible = a === 'chute';
      flash.visible = a === 'flash';
      compare.visible = a === 'compare';

      // 背板竖直偏差实时体现
      boardPivot.rotation.z = pr.checks.vertical ? 0 : (6 * Math.PI) / 180;
      // 末端斜槽转动体现 tiltDeg
      endPivot.rotation.z = (S.tilt * Math.PI) / 180;

      // 挡板 N 位置跟随 stopY 与预计命中水平坐标
      const stopWorldY = 1.85 - pr.stopY;
      const stopWorldX = S.stopHit ? 0.02 + S.stopHit.x : 0.65;
      stopGroup.position.set(stopWorldX, stopWorldY, 0.04);

      // 频闪氙灯随周期 T 闪烁
      if (a === 'flash') {
        const phase = Math.abs(Math.sin((S.kinematics.t / Math.max(0.02, pr.T)) * Math.PI));
        M.glow.emissiveIntensity = 0.4 + 2.2 * Math.pow(phase, 4);
      }

      // 对比法小锤挥动 + 弹性金属片弹跳 + 落地垫位置随 release (H) 移动
      if (a === 'compare') {
        hammerPivot.rotation.z = pr.t < 0.04 ? -0.42 * (1 - pr.t / 0.04) : 0;
        springPivot.rotation.z = pr.t < 0.08 ? Math.sin((pr.t / 0.08) * Math.PI) * 0.28 : 0;
        comparePad.position.y = 1.85 - S.boardHeight - 0.02;
      }

      // 钢球位置同步（y 向下 ⇒ 3D 用 1.85 - y）
      // 斜槽模式前段：球沿 U 形槽由静止加速滚下，末端与飞出点 (0.02, 1.85) 连续
      const rolling = a === 'chute' && rp < 1;
      const releaseU3 = 0.75 - 0.7 * Math.max(0, Math.min(1, (pr.release - 0.05) / 0.5));
      const chuteU = releaseU3 + (1 - releaseU3) * rp * rp;
      const onRail = rolling ? curve.getPoint(chuteU) : null;
      const bx = onRail ? onRail.x : 0.02 + S.px;
      const by = onRail ? onRail.y + 0.038 : 1.85 - S.py;
      ball.position.set(bx, by, 0.14);

      if (a === 'compare') {
        ballB.visible = true;
        ballB.position.set(-0.16, by, 0.14);
        syncGeo.setFromPoints([
          new THREE.Vector3(-0.16, by, 0.14),
          new THREE.Vector3(bx, by, 0.14),
        ]);
        syncLine.computeLineDistances();
      } else {
        ballB.visible = false;
      }

      // 轨迹线刷新
      if (S.path.length > 1) {
        const pts3 = S.path.map((pt) => new THREE.Vector3(0.02 + pt.x, 1.85 - pt.y, 0.08));
        trajGeo.setFromPoints(pts3);
      }

      // 复写印迹点（chute 模式下显示手动留痕 + 参考点；flash 下隐去小蓝点改用半透明残影球）
      const markSrc = a === 'chute' ? (rec.length ? rec : S.marks) : [];
      for (let i = 0; i < 32; i++) {
        const mk = markSrc[i];
        if (!mk) dummy.position.set(0, -10, 0);
        else dummy.position.set(0.02 + mk.x, 1.85 - mk.y, 0.028);
        dummy.updateMatrix();
        marksMesh.setMatrixAt(i, dummy.matrix);
      }
      marksMesh.instanceMatrix.needsUpdate = true;

      // 频闪残影球（flash 模式）
      for (let i = 0; i < 20; i++) {
        const mk = a === 'flash' ? S.marks[i] : undefined;
        if (!mk) dummy.position.set(0, -10, 0);
        else dummy.position.set(0.02 + mk.x, 1.85 - mk.y, 0.14);
        dummy.updateMatrix();
        ghostMesh.setMatrixAt(i, dummy.matrix);
      }
      ghostMesh.instanceMatrix.needsUpdate = true;

      // 相机预设平滑插值
      if (camTargetRef.current) {
        camera.position.lerp(camTargetRef.current.pos, 0.1);
        controls.target.lerp(camTargetRef.current.look, 0.1);
        if (camera.position.distanceTo(camTargetRef.current.pos) < 0.015) {
          camTargetRef.current = null;
        }
      }

      if (frame === 1 || frame % 6 === 0) {
        el.dataset.apparatus = a;
        el.dataset.materials = spec.parts.join(',');
        el.dataset.ball = `${bx.toFixed(3)},${by.toFixed(3)}`;
      }

      controls.update();
      renderer.render(sc, camera);
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      trajGeo.dispose();
      trajMat.dispose();
      markGeo.dispose();
      ghostGeo.dispose();
      envTex.dispose();
      pmrem.dispose();
      M._textures.forEach((t) => t.dispose());
      Object.entries(M).forEach(([k, m]) => {
        if (k !== '_textures' && m && typeof (m as THREE.Material).dispose === 'function') {
          (m as THREE.Material).dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement);
    };
  }, [theme.primary, theme.isDark]);

  const spec = APPARATUS_SPECS[params.apparatus];

  return (
    <div
      ref={host}
      className="lab-canvas lab-3d"
      data-three={ready ? 'ready' : err ? 'error' : 'loading'}
      data-three-revision={THREE.REVISION}
      data-apparatus={params.apparatus}
      aria-label="平抛实验 3D PBR 虚拟实验室"
    >
      {!ready && (
        <div className="lab-3d-hint">
          {err ? `3D 视图提示：${err}` : '正在构建 3D 工作室虚拟实验台…'}
        </div>
      )}

      {ready && (
        <>
          <div className="lab-3d-cams">
            {(
              [
                ['front', '正视标定'],
                ['studio', '斜俯全景'],
                ['chute', '槽口特写'],
              ] as [CamPreset, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`cam-pill-btn${camPreset === id ? ' on' : ''}`}
                onClick={() => pickCamPreset(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="lab-3d-legend" aria-hidden="true">
            <span>
              <i style={{ background: '#b8c2cc' }} />
              拉丝金属
            </span>
            <span>
              <i style={{ background: '#c9a67d' }} />
              桦木背板
            </span>
            <span>
              <i style={{ background: '#f8f7f2' }} />
              标准方格纸
            </span>
            <span>
              <i style={{ background: '#e2e8f0' }} />
              镀铬钢球
            </span>
            <em>{spec.label} · 拖拽旋转 · 滚轮缩放</em>
          </div>
        </>
      )}
    </div>
  );
};

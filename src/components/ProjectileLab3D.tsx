import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import { projectileState, type ProjectileParams, type Apparatus } from '../experiment/projectile';
import { APPARATUS_SPECS, MATERIALS } from '../experiment/projectileSpec';

interface Props { params: ProjectileParams; theme: M3ThemeTokens }

/** 程序纹理：木纹 / 纸纹 / 方格坐标纸，切换装置时各自对应真实材质。 */
function makeTexture(kind: 'wood' | 'paper' | 'grid', light: string, line: string): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d')!;
  g.fillStyle = light; g.fillRect(0, 0, 256, 256);
  if (kind === 'wood') {
    for (let i = 0; i < 42; i++) {
      const y = i * 6.2 + Math.sin(i * 2.7) * 2;
      g.strokeStyle = `rgba(90,60,35,${0.05 + (i % 4) * 0.025})`;
      g.lineWidth = 1 + (i % 3) * 0.6;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin(x * 0.04 + i) * 2.2);
      g.stroke();
    }
  } else if (kind === 'paper') {
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(120,120,120,${0.02 + (i % 3) * 0.012})`;
      g.fillRect((i * 37) % 256, (i * 91) % 256, 1, 1);
    }
  } else {
    g.strokeStyle = line; g.lineWidth = 0.7;
    for (let i = 0; i <= 256; i += 32) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
    }
    g.lineWidth = 1.6; g.strokeStyle = line;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(256, 0); g.moveTo(0, 0); g.lineTo(0, 256); g.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** 材质库：按 MATERIALS 契约逐项给出 metalness / roughness，不用纯色占位。 */
function makeMaterials(theme: M3ThemeTokens) {
  const woodTex = makeTexture('wood', '#c9a981', '#8a6748');
  const paperTex = makeTexture('paper', '#f4f2ea', '#b9b3a5');
  const gridTex = makeTexture('grid', '#f4f2ea', 'rgba(90,110,120,0.34)');
  const M: Record<string, THREE.Material> = {};
  const std = (color: string, m: number, r: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color: new THREE.Color(color), metalness: m, roughness: r, ...extra });
  const s = MATERIALS;
  M.chute = std('#b9c0c6', s.chute.metalness, s.chute.roughness, { side: THREE.DoubleSide });
  M.rail = std(theme.outlineVariant, s.rail.metalness, s.rail.roughness);
  M.board = std('#ffffff', s.board.metalness, s.board.roughness, { map: woodTex });
  M.paper = std('#ffffff', s.paper.metalness, s.paper.roughness, { map: paperTex });
  M.grid = std('#ffffff', s.paper.metalness, s.paper.roughness, { map: gridTex });
  M.carbon = std('#28374f', s.carbon.metalness, s.carbon.roughness);
  M.ball = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#d8dde2'), metalness: s.ball.metalness,
    roughness: s.ball.roughness, clearcoat: 0.5, clearcoatRoughness: 0.08 });
  M.plumb = std('#9aa3ad', s.plumb.metalness, s.plumb.roughness);
  M.stop = std('#aeb7be', s.stop.metalness, s.stop.roughness, { side: THREE.DoubleSide });
  M.camera = std('#2c3138', s.camera.metalness, s.camera.roughness);
  M.glow = new THREE.MeshStandardMaterial({ color: new THREE.Color(theme.primaryContainer),
    emissive: new THREE.Color(theme.primary), emissiveIntensity: 1.1, roughness: 0.4 });
  M.spring = std('#c3cad0', s.spring.metalness, s.spring.roughness, { side: THREE.DoubleSide });
  M.hammer = std('#b98a55', s.hammer.metalness, s.hammer.roughness, { map: woodTex });
  M.glass = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(theme.primaryContainer),
    transparent: true, opacity: 0.3, roughness: 0.08, transmission: 0.55, side: THREE.DoubleSide });
  M.desk = std('#e3ded5', 0.02, 0.9);
  return M;
}

/**
 * 3D 虚拟实验：替代「课堂里做不了实物实验」。
 * 三种装置各有独立部件与材质；切换时只显示当前装置，并同步更新材质清单，
 * 避免上一套装置的金属/木纹/纸面材质串到新装置上。
 */
export const ProjectileLab3D: React.FC<Props> = ({ params, theme }) => {
  const host = useRef<HTMLDivElement>(null);
  const data = useRef({ params, theme });
  data.current = { params, theme };
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch (e) { setErr(String(e)); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene();
    sc.background = new THREE.Color(theme.surfaceContainerLow);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 60);
    camera.position.set(1.15, 1.35, 2.9);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.target.set(0.35, 0.85, 0);

    // 三点光 + 软阴影，让金属高光、木纹与纸面质感可辨
    sc.add(new THREE.AmbientLight(0xffffff, 0.85));
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(2.2, 3.4, 2.6); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -3; key.shadow.camera.right = 3;
    key.shadow.camera.top = 3; key.shadow.camera.bottom = -3;
    sc.add(key);
    const fill = new THREE.DirectionalLight(new THREE.Color(theme.primaryContainer), 0.9);
    fill.position.set(-2.4, 1.6, 1.4); sc.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 0.6);
    rim.position.set(-1, 1, -2.6); sc.add(rim);

    const M = makeMaterials(theme);
    const shadowed = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m;
    };
    const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) => {
      const m = shadowed(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m;
    };

    // 通用台面（木质桌面接受阴影）
    const desk = shadowed(new THREE.PlaneGeometry(4.4, 3.2), M.desk);
    desk.rotation.x = -Math.PI / 2; desk.position.set(0.2, 0, 0); sc.add(desk);

    // 背板 / 坐标纸 / 复写纸：三种装置共用，材质各自不同
    const board = box(1.5, 1.9, 0.06, M.board, 0.7, 0.95, -0.02);
    const paper = box(1.4, 1.8, 0.004, M.paper, 0.7, 0.95, 0.015);
    const grid = box(1.4, 1.8, 0.004, M.grid, 0.7, 0.95, 0.016);
    // 复写纸只在倾斜挡板 N 上贴一小片（教材里是叠在白纸上的薄层），
    // 避免整块深蓝盖住方格坐标纸；钢球挤压它才在白纸上留印迹
    const carbon = box(0.5, 0.2, 0.003, M.carbon, 0.55, 0.9, 0.026);
    carbon.rotation.z = -0.22;
    carbon.visible = false; grid.visible = false;
    sc.add(board, paper, grid, carbon);
    const railL = box(0.07, 2.1, 0.1, M.rail, -0.08, 1.02, 0);
    const railR = box(0.07, 2.1, 0.1, M.rail, 1.48, 1.02, 0);
    sc.add(railL, railR);

    // ── 装置 1：斜槽描迹 ──
    const chute = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.62, 1.72, 0.2), new THREE.Vector3(-0.42, 1.52, 0.2),
      new THREE.Vector3(-0.24, 1.42, 0.2), new THREE.Vector3(-0.06, 1.39, 0.2),
    ]);
    const trough = shadowed(new THREE.TubeGeometry(curve, 36, 0.055, 10, false), M.chute);
    // 开槽：用两条细金属边模拟斜槽两侧导轨，比实心管更接近实验器材
    const edge = shadowed(new THREE.TubeGeometry(curve, 36, 0.012, 6, false), M.chute);
    edge.position.z = 0.055;
    const edge2 = edge.clone(); edge2.position.z = -0.055;
    chute.add(trough, edge, edge2);
    const endRail = box(0.26, 0.018, 0.11, M.chute, -0.02, 1.39, 0.2);
    chute.add(endRail);
    const stop = box(0.5, 0.02, 0.22, M.stop, 0.55, 0.9, 0.13);
    stop.rotation.z = -0.22; chute.add(stop);
    const plumbLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(1.43, 1.86, 0.06), new THREE.Vector3(1.43, 0.16, 0.06)]),
      new THREE.LineBasicMaterial({ color: new THREE.Color(theme.onSurfaceVariant) }));
    const plumb = shadowed(new THREE.ConeGeometry(0.035, 0.11, 12), M.plumb);
    plumb.position.set(1.43, 0.12, 0.06); plumb.rotation.z = Math.PI;
    chute.add(plumbLine, plumb);
    sc.add(chute);

    // ── 装置 2：频闪照相 ──
    const flash = new THREE.Group();
    const cam = box(0.3, 0.22, 0.24, M.camera, 0.1, 1.15, 0.85);
    const lens = shadowed(new THREE.CylinderGeometry(0.075, 0.075, 0.13, 16), M.ball);
    lens.rotation.x = Math.PI / 2; lens.position.set(0.1, 1.15, 0.68);
    const glow = box(0.16, 0.1, 0.02, M.glow, 0.1, 1.34, 0.75);
    flash.add(cam, lens, glow);
    sc.add(flash);

    // ── 装置 3：对比法 ──
    const compare = new THREE.Group();
    const spring = box(0.05, 0.34, 0.1, M.spring, -0.12, 1.72, 0.18);
    spring.rotation.z = 0.16;
    const hammerHandle = shadowed(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 10), M.hammer);
    hammerHandle.position.set(-0.42, 1.6, 0.18); hammerHandle.rotation.z = 0.9;
    const hammerHead = box(0.13, 0.09, 0.11, M.plumb, -0.24, 1.76, 0.18);
    compare.add(spring, hammerHandle, hammerHead);
    sc.add(compare);

    // 钢球（镀铬）与对比用的自由落体球
    const ball = shadowed(new THREE.SphereGeometry(0.042, 24, 18), M.ball);
    const ballB = shadowed(new THREE.SphereGeometry(0.042, 24, 18), M.ball);
    sc.add(ball, ballB);
    // 印迹点：复写纸留下的深色小点（材质同复写层）
    const markGeo = new THREE.SphereGeometry(0.014, 8, 6);
    const marks = new THREE.InstancedMesh(markGeo, M.carbon, 16);
    marks.castShadow = false; sc.add(marks);

    el.appendChild(renderer.domElement);
    setReady(true);
    let raf = 0, frame = 0;
    const resize = () => {
      const w = Math.max(320, el.clientWidth), h = Math.max(260, el.clientHeight);
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    const dummy = new THREE.Object3D();

    const tick = () => {
      frame++;
      const { params } = data.current;
      const S = projectileState(params);
      const a: Apparatus = params.apparatus;
      const spec = APPARATUS_SPECS[a];
      chute.visible = a === 'chute';
      flash.visible = a === 'flash';
      compare.visible = a === 'compare';
      grid.visible = a === 'flash' || a === 'chute';
      carbon.visible = a === 'chute';
      paper.visible = a === 'chute' || a === 'flash';
      board.visible = true;
      // 材质清单随装置切换，供静态与浏览器核查「不串场」
      if (frame === 1 || frame % 6 === 0) {
        el.dataset.apparatus = a;
        el.dataset.materials = spec.parts.join(',');
        el.dataset.metalRough = spec.parts.map(k => `${k}:${MATERIALS[k].metalness}/${MATERIALS[k].roughness}`).join(' ');
        el.dataset.shadows = String(renderer.shadowMap.enabled);
      }

      // 末端倾角：安装检查未通过时末端金属段跟着倾斜，肉眼可见「切线不水平」
      endRail.rotation.z = (S.tilt * Math.PI / 180);
      spring.visible = a === 'compare';
      // 球沿同一份 physics 轨迹运动；y 向下 ⇒ 3D 用 1.85 - y
      const bx = 0.02 + S.px, by = 1.85 - S.py;
      ball.position.set(bx, by, 0.09);
      if (a === 'compare') {
        ballB.position.set(-0.16, 1.85 - S.py, 0.2);
        ballB.visible = true;
      } else ballB.visible = false;
      // 描迹印迹：按 marks 摆放，故障态的散点也如实显示
      const n = Math.min(16, S.marks.length);
      for (let i = 0; i < 16; i++) {
        const mk = S.marks[i];
        if (!mk || i >= n || (a !== 'chute' && a !== 'flash')) dummy.position.set(0, -10, 0);
        else dummy.position.set(0.02 + mk.x, 1.85 - mk.y, 0.036);
        dummy.updateMatrix(); marks.setMatrixAt(i, dummy.matrix);
      }
      marks.instanceMatrix.needsUpdate = true;
      if (frame === 1 || frame % 6 === 0) {
        el.dataset.ball = `${bx.toFixed(3)},${by.toFixed(3)}`;
        el.dataset.ballInside = (bx >= -0.1 && bx <= spec.world.halfX + 0.2 && by >= 0 && by <= spec.world.halfY + 0.2) ? '1' : '0';
        el.dataset.tilt = S.tilt.toFixed(2);
      }
      // 装置切换时给一点材质/亮度的过渡感（不改契约里的 metalness/roughness）
      const target = a === 'flash' ? 1.25 : 1.05;
      renderer.toneMappingExposure += (target - renderer.toneMappingExposure) * 0.06;
      controls.update(); renderer.render(sc, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      Object.values(M).forEach(m => m.dispose()); renderer.dispose();
      if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement);
    };
  // 主题色变化时重建材质
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme.primary, theme.primaryContainer, theme.outlineVariant, theme.onSurfaceVariant, theme.surfaceContainerLow]);

  // 切换装置即刻同步材质清单（不依赖 rAF 帧率，后台标签页也能核查）
  useEffect(() => {
    const el = host.current; if (!el) return;
    const s = APPARATUS_SPECS[params.apparatus];
    el.dataset.apparatus = params.apparatus;
    el.dataset.materials = s.parts.join(',');
    el.dataset.metalRough = s.parts.map(k => `${k}:${MATERIALS[k].metalness}/${MATERIALS[k].roughness}`).join(' ');
  }, [params.apparatus]);

  const spec = APPARATUS_SPECS[params.apparatus];
  return (
    <div ref={host} className="lab-canvas lab-3d" data-three={ready ? 'ready' : err ? 'error' : 'loading'}
      data-three-revision={THREE.REVISION} data-apparatus={params.apparatus}
      aria-label="平抛实验 3D 虚拟装置">
      {!ready && <div className="lab-3d-hint">{err ? `3D 初始化失败：${err}` : '正在准备 3D 虚拟实验…'}</div>}
      {ready && (
        <div className="lab-3d-legend" aria-hidden="true">
          <span><i style={{ background: '#b9c0c6' }} />拉丝金属</span>
          <span><i style={{ background: '#c9a981' }} />木质背板</span>
          <span><i style={{ background: '#f4f2ea' }} />坐标纸</span>
          <span><i style={{ background: '#d8dde2' }} />镀铬钢球</span>
          <em>{spec.label} · 拖动旋转 · 滚轮缩放</em>
        </div>
      )}
    </div>
  );
};

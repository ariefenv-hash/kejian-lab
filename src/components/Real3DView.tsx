import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import { riverState, waxState, type RiverParams, type WaxParams } from '../physics';
import type { Scene } from './LabCanvas';

interface Props {
  scene: Scene;
  wax: WaxParams;
  river: RiverParams;
  theme: M3ThemeTokens;
}

/**
 * 实物实验替代视图（3D 虚拟实验）
 *
 * 说明：这里解决的不是"网页加载不了 Three.js"——Three.js 正常加载、WebGL 真渲染；
 * 解决的是**课堂里做不了实物实验**（没有水槽、玻璃管、可测速小船）时，
 * 用可旋转、可反复观察的 3D 虚拟装置把动手环节补上。与 2D 示意共用 physics.ts
 * 的同一组参数；两个场景各自有对应装置（蜡块玻璃管 / 渡河小船）。
 */
export const Real3DView: React.FC<Props> = ({ scene, wax, river, theme }) => {
  const host = useRef<HTMLDivElement>(null);
  const data = useRef({ scene, wax, river, theme });
  data.current = { scene, wax, river, theme };
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch (e) {
      setErr(String(e)); return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const scene3 = new THREE.Scene();
    scene3.background = new THREE.Color(theme.surfaceContainerLow);
    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 500);
    camera.position.set(19, 23, 28);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 1, 0);

    scene3.add(new THREE.AmbientLight(0xffffff, 1.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(18, 32, 20); scene3.add(sun);
    const mkColor = (hex: string) => new THREE.Color(hex);

    // ── 场景 A：蜡块玻璃管（对应"合运动与分运动"实物） ──
    const waxGroup = new THREE.Group();
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 14, 20, 1, true),
      new THREE.MeshPhysicalMaterial({ color: mkColor(theme.primaryContainer), transparent: true, opacity: 0.32, roughness: 0.1, side: THREE.DoubleSide })
    );
    tube.position.set(-12, 7, 0); waxGroup.add(tube);
    const waxBlock = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 20, 14),
      new THREE.MeshStandardMaterial({ color: mkColor(theme.primary), roughness: 0.35 })
    );
    waxGroup.add(waxBlock);
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.35, 1.2),
      new THREE.MeshStandardMaterial({ color: mkColor(theme.outlineVariant) })
    );
    rail.position.set(0, 0.1, 0); waxGroup.add(rail);
    scene3.add(waxGroup);

    // ── 场景 B：渡河水池与岸 ──
    const riverGroup = new THREE.Group();
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 40),
      new THREE.MeshStandardMaterial({ color: mkColor(theme.primaryContainer), transparent: true, opacity: 0.85, roughness: 0.45 })
    );
    water.rotation.x = -Math.PI / 2; riverGroup.add(water);
    const bankMat = new THREE.MeshStandardMaterial({ color: mkColor(theme.surfaceContainerHighest) });
    for (const z of [-21, 21]) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(60, 1.4, 3), bankMat);
      bank.position.set(0, 0.4, z); riverGroup.add(bank);
    }
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.ConeGeometry(2.1, 5.4, 4),
      new THREE.MeshStandardMaterial({ color: mkColor(theme.tertiary), roughness: 0.5 })
    );
    hull.rotation.x = Math.PI / 2; hull.rotation.z = Math.PI / 4; boat.add(hull);
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 3.6, 8),
      new THREE.MeshStandardMaterial({ color: mkColor(theme.onTertiaryContainer) })
    );
    mast.position.y = 1.8; boat.add(mast);
    riverGroup.add(boat);
    scene3.add(riverGroup);

    // 矢量箭头：合速度 / 分速度（与 2D 三色一致）
    const mkArrow = (color: string) => {
      const a = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, mkColor(color), 1.6, 0.9);
      scene3.add(a); return a;
    };
    const arrowSum = mkArrow(theme.primary), arrowBoat = mkArrow(theme.tertiary), arrowWater = mkArrow(theme.secondary);
    const trailGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const trail = new THREE.Line(trailGeo, new THREE.LineDashedMaterial({ color: mkColor(theme.primary), dashSize: 0.9, gapSize: 0.7 }));
    scene3.add(trail);

    el.appendChild(renderer.domElement);
    setReady(true);
    let raf = 0;
    const resize = () => {
      const w = Math.max(320, el.clientWidth), h = Math.max(260, el.clientHeight);
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    const tick = () => {
      const { scene, wax, river } = data.current;
      waxGroup.visible = scene === 'wax';
      riverGroup.visible = scene === 'river';

      let px: number, pz: number, py: number, vx: number, vy: number, bx: number, by: number, wx: number;
      if (scene === 'wax') {
        const q = waxState(wax);
        // 玻璃管沿轨道平移，蜡块沿管内上浮：与 2D 同一组位移
        const tubeX = q.x * 0.8 - 12;
        tube.position.x = tubeX;
        waxBlock.position.set(tubeX, 0.9 + q.y * 0.85, 0);
        px = tubeX; py = waxBlock.position.y + 0.4; pz = 0;
        vx = wax.vx; vy = wax.vy; bx = wax.vx; by = wax.vy; wx = 0;
        boat.visible = false;
      } else {
        const q = riverState(river);
        px = q.px * 0.55 - 12; pz = q.py * 0.55 - 14; py = 1.5;
        vx = q.vx; vy = q.vy; bx = q.bx; by = q.by; wx = river.current;
        boat.visible = true;
        boat.position.set(px, 0.9, pz);
        boat.rotation.y = Math.atan2(bx, by);
      }
      const origin = new THREE.Vector3(px, py, pz);
      const kArrow = scene === 'wax' ? 8 : 3.4;
      const set = (a: THREE.ArrowHelper, x: number, z: number, k = kArrow) => {
        const v = new THREE.Vector3(x * k, 0, -z * k);
        const len = v.length();
        if (len < 0.01) { a.visible = false; return; }
        a.visible = true; a.position.copy(origin); a.setDirection(v.normalize()); a.setLength(len, Math.min(2, len * 0.3), 1.1);
      };
      set(arrowSum, vx, vy); set(arrowBoat, bx, by); set(arrowWater, wx, 0);
      const p0 = new THREE.Vector3(scene === 'wax' ? -12 : -12, 0.95, scene === 'wax' ? 0 : -14);
      const p1 = new THREE.Vector3(px, 0.95, pz);
      trailGeo.setFromPoints([p0, p1]);
      trail.computeLineDistances();
      controls.update(); renderer.render(scene3, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      trailGeo.dispose(); renderer.dispose();
      if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement);
    };
  // 主题切换时重建渲染器（颜色随 token 变化）
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme.primary, theme.tertiary, theme.secondary, theme.primaryContainer, theme.surfaceContainerLow, theme.surfaceContainerHighest, theme.onTertiaryContainer, theme.outlineVariant]);

  return (
    <div
      ref={host}
      className="lab-canvas lab-3d"
      data-three={ready ? 'ready' : err ? 'error' : 'loading'}
      data-three-revision={THREE.REVISION}
      data-scene={scene}
      aria-label="3D 虚拟实验视图"
    >
      {!ready && <div className="lab-3d-hint">{err ? `3D 初始化失败：${err}` : '正在准备 3D 虚拟实验…'}</div>}
      {ready && (
        <div className="lab-3d-legend" aria-hidden="true">
          <span><i style={{ background: theme.primary }} />合速度</span>
          <span><i style={{ background: theme.tertiary }} />{scene === 'wax' ? '竖直分速度' : '船相对水'}</span>
          <span><i style={{ background: theme.secondary }} />{scene === 'wax' ? '水平分速度' : '水流速度'}</span>
          <em>拖动可旋转 · 滚轮缩放</em>
        </div>
      )}
    </div>
  );
};

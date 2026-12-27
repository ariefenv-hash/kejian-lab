import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import { riverState, ropeState, rodState, waxState, type LinkParams, type RiverParams, type WaxParams } from '../physics';
import type { Scene } from './LabCanvas';
import { actorInside, boundsText, clampActor, headingDeg, orient3D, SCENE_SPECS, type SceneId } from '../sceneContract';

interface Props {
  scene: Scene;
  wax: WaxParams;
  river: RiverParams;
  link?: LinkParams;
  theme: M3ThemeTokens;
}

/**
 * 实物实验替代视图（3D 虚拟实验）
 *
 * 说明：这里解决的不是"网页加载不了 Three.js"——Three.js 正常加载、WebGL 真渲染；
 * 解决的是**课堂里做不了实物实验**（没有水槽、玻璃管、可测速小船、滑轮与光滑槽）时，
 * 用可旋转、可反复观察的 3D 虚拟装置把动手环节补上。与 2D 示意共用 physics.ts
 * 的同一组参数；四个场景各自有对应装置。
 */
export const Real3DView: React.FC<Props> = ({ scene, wax, river, link, theme }) => {
  const host = useRef<HTMLDivElement>(null);
  const data = useRef({ scene, wax, river, link, theme });
  data.current = { scene, wax, river, link, theme };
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
    const mat = (hex: string) => new THREE.MeshStandardMaterial({ color: mkColor(hex), roughness: 0.5 });

    // ── 场景 A：蜡块玻璃管 ──
    const waxGroup = new THREE.Group();
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 14, 20, 1, true),
      new THREE.MeshPhysicalMaterial({ color: mkColor(theme.primaryContainer), transparent: true, opacity: 0.32, roughness: 0.1, side: THREE.DoubleSide })
    );
    tube.position.set(-12, 7, 0); waxGroup.add(tube);
    const waxBlock = new THREE.Mesh(new THREE.SphereGeometry(0.75, 20, 14), mat(theme.primary));
    waxGroup.add(waxBlock);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(34, 0.35, 1.2), mat(theme.outlineVariant));
    rail.position.set(0, 0.1, 0); waxGroup.add(rail);
    scene3.add(waxGroup);

    // ── 场景 B：渡河水池与岸 ──
    const riverGroup = new THREE.Group();
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 40),
      new THREE.MeshStandardMaterial({ color: mkColor(theme.primaryContainer), transparent: true, opacity: 0.85, roughness: 0.45 })
    );
    water.rotation.x = -Math.PI / 2; riverGroup.add(water);
    const bankMat = mat(theme.surfaceContainerHighest);
    for (const z of [-21, 21]) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(60, 1.4, 3), bankMat);
      bank.position.set(0, 0.4, z); riverGroup.add(bank);
    }
    const boat = new THREE.Group();
    // 窄长多边形船体（尖船首 + 收船尾 + 折角船舷），与 2D 同一形态语义；
    // 半长 2.7 与 sceneContract 的 actorRadius 一致，挤出厚度给出立体吃水感。
    const hullShape = new THREE.Shape();
    hullShape.moveTo(2.7, 0);
    hullShape.lineTo(1.7, -.78);
    hullShape.lineTo(-1.9, -.78);
    hullShape.lineTo(-2.6, -.42);
    hullShape.lineTo(-2.6, .42);
    hullShape.lineTo(-1.9, .78);
    hullShape.lineTo(1.7, .78);
    hullShape.closePath();
    const hull = new THREE.Mesh(
      new THREE.ExtrudeGeometry(hullShape, { depth: .85, bevelEnabled: true, bevelSize: .12, bevelThickness: .12, bevelSegments: 1 }),
      mat(theme.tertiary));
    hull.rotation.x = -Math.PI / 2; hull.position.y = .55; boat.add(hull);
    // 舱室（小方块）+ 桅杆 + 窄梯形帆，避免「一个锥体/三角形」的敷衍简图
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.15, .6, 1.05), mat(theme.primary));
    cabin.position.set(-.5, 1.2, 0); boat.add(cabin);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 2.6, 8), mat(theme.onTertiaryContainer));
    mast.position.set(.55, 2.0, 0); boat.add(mast);
    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0); sailShape.lineTo(0, 2.1); sailShape.lineTo(1.05, 1.75); sailShape.lineTo(.9, .35); sailShape.closePath();
    const sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape), mat(theme.tertiaryContainer));
    sail.position.set(.62, 1.35, .08); boat.add(sail);
    riverGroup.add(boat);
    scene3.add(riverGroup);

    // ── 场景 C：绳关联（定滑轮 + 绳 + 被拉小车） ──
    const ropeGroup = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(44, 26), mat(theme.outlineVariant));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.05; ropeGroup.add(floor);
    const pulley = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.35, 10, 24), mat(theme.primary));
    pulley.position.set(10, 8, 0); ropeGroup.add(pulley);
    const ropeLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: mkColor(theme.onSurfaceVariant), linewidth: 2 })
    );
    ropeGroup.add(ropeLine);
    const cart = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 2.2), mat(theme.tertiary));
    ropeGroup.add(cart);
    scene3.add(ropeGroup);

    // ── 场景 D：杆关联（直角光滑槽 + 轻杆 + 两端小球） ──
    const rodGroup = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 26, 6), mat(theme.outlineVariant));
    wall.position.set(-9, 12, 0); rodGroup.add(wall);
    const ground = new THREE.Mesh(new THREE.BoxGeometry(36, 1.2, 6), mat(theme.outlineVariant));
    ground.position.set(9, -0.6, 0); rodGroup.add(ground);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1, 12), mat(theme.onSurfaceVariant));
    rodGroup.add(rod);
    const ballA = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12), mat(theme.primary));
    const ballB = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12), mat(theme.tertiary));
    rodGroup.add(ballA, ballB);
    scene3.add(rodGroup);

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
    let raf = 0, frame = 0;
    const resize = () => {
      const w = Math.max(320, el.clientWidth), h = Math.max(260, el.clientHeight);
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    const tick = () => {
      frame++;
      const { scene, wax, river, link } = data.current;
      const sid = scene as SceneId;
      const spec = SCENE_SPECS[sid];
      waxGroup.visible = scene === 'wax';
      riverGroup.visible = scene === 'river';
      ropeGroup.visible = scene === 'rope';
      rodGroup.visible = scene === 'rod';
      if (scene !== 'river' && el.dataset.boat) delete el.dataset.boat;
      let actorX = 0, actorZ = 0;

      const lp: LinkParams = link ?? { drive: 4, angleDeg: 35, t: 0 };
      const set = (a: THREE.ArrowHelper, x: number, z: number, k: number) => {
        const v = new THREE.Vector3(x * k, 0, -z * k);
        const len = v.length();
        if (len < 0.01) { a.visible = false; return; }
        a.visible = true; a.position.copy(origin); a.setDirection(v.normalize()); a.setLength(len, Math.min(2, len * 0.3), 1.1);
      };
      const setDir = (a: THREE.ArrowHelper, o: THREE.Vector3, d: THREE.Vector3, len: number) => {
        if (len < 0.01) { a.visible = false; return; }
        a.visible = true; a.position.copy(o); a.setDirection(d.clone().normalize());
        a.setLength(len, Math.min(2, len * 0.3), 1.1);
      };
      const origin = new THREE.Vector3();
      let p0 = new THREE.Vector3(), p1 = new THREE.Vector3();

      if (scene === 'wax') {
        const q = waxState(wax);
        const [tx] = clampActor('wax', q.x * (spec.world.span ?? 8) / 8 - 12, 0);
        const tubeX = tx;
        tube.position.x = tubeX;
        actorX = tubeX;
        waxBlock.position.set(tubeX, 0.9 + q.y * 0.85, 0);
        origin.set(tubeX, waxBlock.position.y + 0.4, 0);
        set(arrowSum, wax.vx, wax.vy, spec.world.scaleMax ?? 8);
        set(arrowBoat, wax.vx, 0, spec.world.scaleMax ?? 8); set(arrowWater, 0, wax.vy, spec.world.scaleMax ?? 8);
        p0.set(-12, 0.95, 0); p1.set(tubeX, 0.95, 0);
      } else if (scene === 'river') {
        const q = riverState(river);
        // 物理位移（m）→ 世界坐标：边界与跨度统一从 sceneContract 读，
        // 与 2D 全开态、矩阵巡检共用同一份真值，杜绝各写一套魔法数导致越界。
        const W = spec.world;
        const w2w = (W.span ?? 24.6) / Math.max(river.width, 1);
        const [px, pz] = clampActor('river', -12 + q.px * w2w, (W.halfZ - W.actorRadius) - q.py * w2w);
        boat.visible = true;
        boat.position.set(px, 0.9, pz);
        // 与 2D 共用同一份姿态映射：直行时船首朝 -z 对岸，偏角等比左/右倾
        boat.rotation.y = orient3D('river', q);
        actorX = px; actorZ = pz;
        if (frame % 12 === 0) el.dataset.boat = `${px.toFixed(2)},${pz.toFixed(2)}`;
        origin.set(px, 1.5, pz);
        const vmax = Math.max(Math.hypot(q.vx, q.vy), river.boatSpeed, river.current, 1);
        const k = Math.min(W.scaleMax ?? 3.4, (W.arrowSpan ?? 9) / vmax);
        set(arrowSum, q.vx, q.vy, k);
        set(arrowBoat, q.bx, q.by, k); set(arrowWater, river.current, 0, k);
        p0.set(-12, 0.95, W.halfZ - W.actorRadius); p1.set(px, 0.95, pz);
      } else if (scene === 'rope') {
        const s = ropeState(lp);
        // 滑轮固定，绳端在水平面上被拉向滑轮
        const len = (spec.world.span ?? 14) * s.cos;
        const [cx] = clampActor('rope', 10 - len, 0);
        cart.position.set(cx, 0.8, 0);
        actorX = cx;
        ropeLine.geometry.setFromPoints([new THREE.Vector3(10, 8, 0), new THREE.Vector3(cart.position.x, 1.2, 0)]);
        origin.set(cart.position.x, 2.2, 0);
        // 实际速度水平向右（朝滑轮），沿绳分量 = 绳速
        const rk = spec.world.scaleMax ?? 1.5;
        set(arrowSum, s.actual, 0, rk);
        set(arrowBoat, s.along * s.cos, s.along * s.sin, rk);
        set(arrowWater, -s.perp * s.sin, s.perp * s.cos, rk);
        p0.set(-6, 0.95, 0); p1.copy(cart.position).setY(0.95);
      } else {
        const s = rodState(lp);
        const L = spec.world.span ?? 16;
        // A 沿竖直槽，B 沿水平槽；杆与竖直方向夹角 θ
        ballA.position.set(-8.4, L * s.cos, 0);
        const [bx3] = clampActor('rod', -8.4 + L * s.sin, 0);
        ballB.position.set(bx3, 1.1, 0);
        actorX = bx3;
        const mid = ballA.position.clone().add(ballB.position).multiplyScalar(0.5);
        rod.position.copy(mid);
        rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ballB.position.clone().sub(ballA.position).normalize());
        rod.scale.set(1, ballA.position.distanceTo(ballB.position), 1);
        // A 沿竖直槽向下、B 沿水平槽向右，箭头沿真实运动方向而非水平面投影
        setDir(arrowSum, ballA.position.clone().add(new THREE.Vector3(0, 2.4, 0)), new THREE.Vector3(0, -1, 0), 1.4 * s.actual + 1);
        setDir(arrowBoat, ballB.position.clone().add(new THREE.Vector3(0, 1.4, 0)), new THREE.Vector3(1, 0, 0), 1.4 * lp.drive + 1);
        arrowWater.visible = false;
        p0.copy(ballA.position); p1.copy(ballB.position);
      }
      // 统一契约自检：主体坐标、声明边界、是否在界内（矩阵巡检读这三个属性）
      if (frame % 12 === 0) {
        el.dataset.scene = sid;
        el.dataset.actor = `${actorX.toFixed(2)},${actorZ.toFixed(2)}`;
        el.dataset.bounds = boundsText(sid);
        el.dataset.inside = actorInside(sid, actorX, actorZ) ? '1' : '0';
        el.dataset.orientSource = spec.orientation.source;
        if (spec.orientation.source !== 'none') {
          const os = riverState(river);
          el.dataset.orient3d = orient3D(sid, os).toFixed(4);
          el.dataset.heading = headingDeg(os, sid).toFixed(2);
        } else { el.dataset.orient3d = 'n/a'; el.dataset.heading = 'n/a'; }
      }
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

  const legend = (() => {
    if (scene === 'wax') return [['合速度', theme.primary], ['水平分速度', theme.tertiary], ['竖直分速度', theme.secondary]];
    if (scene === 'river') return [['合速度', theme.primary], ['船相对水', theme.tertiary], ['水流速度', theme.secondary]];
    if (scene === 'rope') return [['船的实际速度', theme.primary], ['沿绳分量（＝绳速）', theme.tertiary], ['垂直绳分量（转动）', theme.secondary]];
    return [['A 球实际速度', theme.primary], ['B 球实际速度', theme.tertiary], ['沿杆分量相等', theme.secondary]];
  })();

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
          {legend.map(([t, c]) => <span key={t}><i style={{ background: c }} />{t}</span>)}
          <em>拖动可旋转 · 滚轮缩放</em>
        </div>
      )}
    </div>
  );
};

import { useEffect, useRef, useState } from "react";
import { finishes, type Finish } from "../settings";
import { Icon, Slashes } from "./Icons";

export function Garage({
  finish,
  setFinish,
  done,
}: {
  finish: Finish;
  setFinish: (f: Finish) => void;
  done: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    initial = useRef(finish),
    paint = useRef<(f: Finish) => void>(() => {});
  const [failed, fail] = useState(false),
    [ready, setReady] = useState(false);
  useEffect(() => {
    let dead = false,
      clean = () => {};
    void (async () => {
      const [T, V, { OrbitControls }, { RoomEnvironment }] = await Promise.all([
        import("three"),
        import("../game/Vehicle"),
        import("three/examples/jsm/controls/OrbitControls.js"),
        import("three/examples/jsm/environments/RoomEnvironment.js"),
      ]);
      if (dead || !canvas.current) return;
      try {
        const renderer = new T.WebGLRenderer({
          canvas: canvas.current,
          antialias: true,
          alpha: false,
        });
        renderer.setPixelRatio(Math.min(devicePixelRatio, 1.4));
        renderer.toneMapping = T.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.28;
        renderer.shadowMap.enabled = true;
        const scene = new T.Scene();
        scene.background = new T.Color("#191c1c");
        scene.fog = new T.FogExp2("#191c1c", 0.075);
        const pmrem = new T.PMREMGenerator(renderer),
          room = new RoomEnvironment(),
          env = pmrem.fromScene(room, 0.035);
        scene.environment = env.texture;
        scene.environmentIntensity = 0.8;
        room.dispose();
        pmrem.dispose();
        const camera = new T.PerspectiveCamera(28, 1, 0.1, 80);
        camera.position.set(5.2, 2.52, 5.1);
        const controls = new OrbitControls(camera, canvas.current);
        controls.target.set(0, 0.89, 0);
        controls.enablePan = false;
        controls.enableDamping = true;
        controls.autoRotate = true;
        controls.autoRotateSpeed = 0.62;
        controls.minDistance = 5.1;
        controls.maxDistance = 12;
        controls.maxPolarAngle = Math.PI * 0.48;
        controls.minPolarAngle = 0.52;
        const rig = V.buildVehicle({ finish: initial.current });
        scene.add(rig.group);
        rig.flames.forEach((f) => (f.visible = false));
        paint.current = (f) => V.setFinish(rig, f);
        const floor = new T.Mesh(
          new T.PlaneGeometry(90, 90),
          new T.MeshStandardMaterial({
            color: "#2a2c28",
            roughness: 0.78,
            metalness: 0.14,
          }),
        );
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        scene.add(floor);
        const key = new T.DirectionalLight("#ffeece", 4);
        key.position.set(-3, 8, 4);
        key.castShadow = true;
        key.shadow.mapSize.set(1024, 1024);
        key.shadow.normalBias = 0.018;
        scene.add(key);
        const rim = new T.DirectionalLight("#9bb9c4", 3);
        rim.position.set(2, 3, -4);
        scene.add(rim, new T.HemisphereLight("#d8e9f4", "#68533f", 1.2));
        const resize = () => {
          if (!canvas.current) return;
          const w = canvas.current.clientWidth,
            h = canvas.current.clientHeight;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        };
        const ro = new ResizeObserver(resize);
        ro.observe(canvas.current);
        resize();
        let raf = 0;
        const render = () => {
          if (dead) return;
          controls.update();
          renderer.render(scene, camera);
          raf = requestAnimationFrame(render);
        };
        render();
        setReady(true);
        clean = () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          controls.dispose();
          env.dispose();
          scene.traverse((o) => {
            const m = o as import("three").Mesh;
            m.geometry?.dispose();
            if (m.material)
              (Array.isArray(m.material) ? m.material : [m.material]).forEach(
                (v) => v.dispose(),
              );
          });
          renderer.dispose();
          renderer.forceContextLoss();
        };
      } catch {
        if (!dead) fail(true);
      }
    })();
    return () => {
      dead = true;
      clean();
    };
  }, []);
  useEffect(() => {
    paint.current(finish);
  }, [finish, ready]);
  return (
    <div className="garage-content">
      <div className="panel-eyebrow">
        <Slashes /> VEHICLE BAY / 01
      </div>
      <h2 id="dialog-title">V8 INTERCEPTOR</h2>
      <p className="panel-intro">
        Armored fastback. Twin rear exhausts. Roof-mounted turret.
      </p>
      <div className={`garage-stage ${failed ? "unavailable" : ""}`}>
        <canvas ref={canvas} aria-label="Interactive 3D interceptor preview" />
        {!ready && !failed && (
          <span className="preview-loading">PREPARING VEHICLE...</span>
        )}
        <span className="orbit-label">
          <Icon name="rotate" size={14} />
          {failed ? "VEHICLE ARTWORK" : "DRAG TO ROTATE"}
        </span>
      </div>
      <div className="finish-line">
        <div>
          <div className="group-label">BODY FINISH</div>
          <strong>{finishes.find((f) => f.id === finish)?.label}</strong>
        </div>
        <div className="swatches">
          {finishes.map((f) => (
            <button
              key={f.id}
              aria-label={f.label}
              title={f.label}
              aria-pressed={finish === f.id}
              onClick={() => setFinish(f.id)}
              className={finish === f.id ? "selected" : ""}
              style={{ backgroundColor: f.color }}
            >
              {f.id === finish && <Icon name="check" size={17} />}
            </button>
          ))}
        </div>
      </div>
      <div className="panel-footer">
        <span className="saved-note">
          <i /> LOADOUT SAVED
        </span>
        <button className="small-action" onClick={done}>
          RETURN <Icon name="arrow" size={14} />
        </button>
      </div>
    </div>
  );
}

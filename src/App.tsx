import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Game, HudState } from "./game/Game";
import {
  loadSettings,
  saveSettings,
  bestScore,
  isTouch,
  type Settings,
} from "./settings";
import { Brand, Icon, Slashes } from "./ui/Icons";
import { MapArt } from "./ui/MapArt";
import { Options } from "./ui/Options";
import { Garage } from "./ui/Garage";
import { ControlGuide, TouchDrive } from "./ui/Controls";
type Dialog = "options" | "garage" | "guide" | "sector" | null;
type Screen = "menu" | "loading" | "game";
const nextPaint = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
const pad = (n: number, d = 2) =>
  Math.max(0, Math.floor(n)).toString().padStart(d, "0");

function Modal({
  children,
  close,
  kind,
}: {
  children: ReactNode;
  close: () => void;
  kind: Dialog;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !ref.current) return;
      const all = Array.from(
        ref.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input,select,[tabindex="0"]',
        ),
      ).filter((x) => x.getClientRects().length > 0);
      if (!all.length) return;
      if (
        e.shiftKey &&
        (document.activeElement === all[0] ||
          document.activeElement === ref.current)
      ) {
        e.preventDefault();
        all.at(-1)?.focus();
      } else if (!e.shiftKey && document.activeElement === all.at(-1)) {
        e.preventDefault();
        all[0].focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.removeEventListener("keydown", trap);
      prev?.focus();
    };
  }, []);
  return (
    <div
      className="modal-veil"
      onPointerDown={(e) => {
        if (e.currentTarget === e.target) close();
      }}
    >
      <section
        className={`instrument-panel ${kind}-panel`}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        ref={ref}
      >
        <div className="panel-edge" />
        <button
          className="icon-btn modal-close"
          onClick={close}
          aria-label="Close dialog"
        >
          <Icon name="close" size={19} />
        </button>
        {children}
      </section>
    </div>
  );
}

export default function App() {
  const [screen, setScreen] = useState<Screen>("menu"),
    [dialog, setDialog] = useState<Dialog>(null),
    [settings, setSettings] = useState<Settings>(loadSettings);
  const [hud, setHud] = useState<HudState | null>(null),
    [record, setRecord] = useState(bestScore),
    [load, setLoad] = useState(12);
  const [error, setError] = useState(""),
    [toast, setToast] = useState(""),
    [dim, setDim] = useState(() => ({ w: innerWidth, h: innerHeight }));
  const [full, setFull] = useState(false),
    game = useRef<Game | null>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    prefs = useRef(settings),
    generation = useRef(0),
    starting = useRef(false),
    mounted = useRef(true);
  const root = useRef<HTMLDivElement>(null),
    toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    descId = useId();
  const automaticFullscreen = useRef(false);
  const active = screen === "game",
    touchDevice = isTouch(),
    showTouch =
      settings.touch === "on" || (settings.touch === "auto" && touchDevice);
  const rotated =
    screen !== "menu" && touchDevice && settings.landscape && dim.h > dim.w;
  const notice = useCallback((s: string) => {
    setToast(s);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3000);
  }, []);
  useEffect(() => {
    if (game.current && prefs.current.landscape && !settings.landscape) {
      try {
        window.screen.orientation?.unlock();
      } catch {
        /* CSS layout does not require a native lock. */
      }
    }
    prefs.current = settings;
    saveSettings(settings);
    game.current?.applySettings(settings);
  }, [settings]);
  useEffect(() => {
    mounted.current = true;
    const resize = () => setDim({ w: innerWidth, h: innerHeight });
    const change = () => {
      setFull(Boolean(document.fullscreenElement));
      resize();
    };
    const hide = () => {
      if (document.hidden) game.current?.pause();
    };
    const blur = () => game.current?.pause();
    const orientation = matchMedia("(orientation: portrait)");
    orientation.addEventListener("change", resize);
    window.visualViewport?.addEventListener("resize", resize);
    const windowSize = new ResizeObserver(resize);
    windowSize.observe(document.documentElement);
    window.addEventListener("resize", resize);
    document.addEventListener("fullscreenchange", change);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", blur);
    return () => {
      mounted.current = false;
      generation.current++;
      windowSize.disconnect();
      orientation.removeEventListener("change", resize);
      window.visualViewport?.removeEventListener("resize", resize);
      window.removeEventListener("resize", resize);
      document.removeEventListener("fullscreenchange", change);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", blur);
      game.current?.dispose();
      game.current = null;
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);
  const fullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      if (!document.documentElement.requestFullscreen) {
        notice(
          "Use your browser's fullscreen view. Landscape driving is still available.",
        );
        return;
      }
      await document.documentElement.requestFullscreen({
        navigationUI: "hide",
      });
    } catch {
      notice(
        "Fullscreen is unavailable here. The driving view will still fit your screen.",
      );
    }
  }, [notice]);
  const requestLandscape = () => {
    if (!isTouch() || !prefs.current.landscape) return;
    const orientation = window.screen.orientation as ScreenOrientation & {
      lock?: (mode: string) => Promise<void>;
    };
    const entering = !document.fullscreenElement;
    const request = entering
      ? document.documentElement.requestFullscreen?.({ navigationUI: "hide" })
      : Promise.resolve();
    void request
      ?.then(() => {
        if (entering) automaticFullscreen.current = true;
        return orientation?.lock?.("landscape");
      })
      .catch(() => {});
  };
  const goHome = useCallback(() => {
    generation.current++;
    starting.current = false;
    game.current?.dispose();
    game.current = null;
    setScreen("menu");
    setHud(null);
    setDialog(null);
    setError("");
    setRecord(bestScore());
    try {
      window.screen.orientation?.unlock();
    } catch {
      /* Not all mobile browsers expose orientation locks. */
    }
    if (automaticFullscreen.current && document.fullscreenElement)
      void document.exitFullscreen().catch(() => {});
    automaticFullscreen.current = false;
  }, []);
  const begin = useCallback(async () => {
    if (starting.current) return;
    starting.current = true;
    setError("");
    setDialog(null);
    requestLandscape();
    if (game.current) {
      game.current.start();
      setScreen("game");
      starting.current = false;
      return;
    }
    const ticket = ++generation.current;
    let ctx: AudioContext | null = null;
    if (prefs.current.sound) {
      try {
        ctx = new AudioContext();
        void ctx.resume().catch(() => {});
      } catch {
        /* Audio is optional. */
      }
    }
    setScreen("loading");
    setLoad(15);
    await nextPaint();
    try {
      const { Game: Engine } = await import("./game/Game");
      setLoad(43);
      await nextPaint();
      if (
        ticket !== generation.current ||
        !mounted.current ||
        !canvas.current
      ) {
        if (ctx) void ctx.close();
        return;
      }
      const { prepareWorldAssets } = await import("./game/Landscape");
      await prepareWorldAssets((n) => {
        if (ticket === generation.current) setLoad(45 + Math.round(n * 38));
      });
      await nextPaint();
      if (ticket !== generation.current || !canvas.current) {
        if (ctx) void ctx.close();
        return;
      }
      const instance = new Engine(
        canvas.current,
        prefs.current,
        (v) => {
          if (mounted.current && ticket === generation.current) setHud(v);
        },
        ctx,
      );
      game.current = instance;
      setLoad(100);
      instance.start();
      setScreen("game");
    } catch (err) {
      console.error("Unable to initialize driving view", err);
      if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {});
      if (ticket === generation.current) {
        setScreen("menu");
        setError(
          "The 3D engine needs WebGL 2. Enable hardware acceleration in your browser, then try again.",
        );
      }
    } finally {
      starting.current = false;
    }
  }, []);
  const open = (d: Dialog) => {
    if (active) game.current?.pause();
    setDialog(d);
  };
  const close = () => setDialog(null);
  const togglePause = () => {
    if (game.current?.status === "paused") game.current.resume();
    else game.current?.pause();
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === "Escape") {
        if (dialog) {
          e.preventDefault();
          setDialog(null);
        } else if (active) {
          e.preventDefault();
          togglePause();
        } else if (screen === "loading") goHome();
        return;
      }
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (dialog) return;
      if (
        e.key === "Enter" &&
        screen === "menu" &&
        !["BUTTON", "A"].includes((e.target as HTMLElement)?.tagName)
      ) {
        e.preventDefault();
        void begin();
      }
      if (e.code === "KeyP" && active) togglePause();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [dialog, screen, active, begin, goHome]);
  const paused = active && hud?.status === "paused",
    wrecked = active && hud?.status === "gameover";
  return (
    <div
      ref={root}
      className={`game-shell ${screen !== "menu" && touchDevice && settings.landscape ? "prefer-landscape" : ""} ${rotated ? "landscape-fallback" : ""} ${active ? "in-run" : ""}`}
    >
      <div className="screen-content">
        {screen !== "game" && (
          <div className="scenery" aria-hidden="true">
            <div className="key-art" />
            <div className="scene-shade" />
            <div className="film-grain" />
          </div>
        )}
        {screen !== "menu" && (
          <canvas
            ref={canvas}
            className={`drive-canvas ${screen === "loading" ? "warm-up" : ""}`}
            aria-label="Wasteland Fury 3D driving game"
          />
        )}
        {screen === "menu" && (
          <>
            <header className="main-header">
              <Brand />
              <nav className="main-navigation" aria-label="Game menu">
                <button
                  onClick={() => setDialog(null)}
                  className={!dialog ? "nav-item active" : "nav-item"}
                >
                  <span className="nav-index">01</span>PLAY
                </button>
                <button onClick={() => open("garage")} className="nav-item">
                  <span className="nav-index">02</span>GARAGE
                </button>
                <button onClick={() => open("options")} className="nav-item">
                  <span className="nav-index">03</span>OPTIONS
                </button>
              </nav>
              <div className="header-tools">
                <button
                  className={`sound-btn ${settings.sound ? "" : "is-muted"}`}
                  onClick={() =>
                    setSettings((s) => ({ ...s, sound: !s.sound }))
                  }
                  aria-label={settings.sound ? "Mute sound" : "Enable sound"}
                  title={settings.sound ? "Mute sound" : "Enable sound"}
                >
                  <Icon name={settings.sound ? "sound" : "muted"} size={17} />
                  <span>SOUND {settings.sound ? "ON" : "OFF"}</span>
                </button>
                <span className="tool-divider" />
                <button
                  className="icon-btn fullscreen-btn"
                  aria-label={full ? "Exit fullscreen" : "Enter fullscreen"}
                  title="Fullscreen"
                  onClick={() => void fullscreen()}
                >
                  <Icon name="expand" size={17} />
                </button>
              </div>
            </header>
            <main className="main-menu" aria-describedby={descId}>
              <div className="hero-copy">
                <div className="hero-kicker">
                  <Slashes /> DESERT SURVIVAL DRIVE
                </div>
                <h1 className="game-title">
                  <span className="title-wasteland">WASTELAND</span>
                  <span className="title-fury">
                    FURY
                    <span className="title-bars" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                  </span>
                </h1>
                <p className="hero-description" id={descId}>
                  Outrun the raiders. Conquer the badlands.
                  <br />
                  One machine. No second chances.
                </p>
                <div className="hero-actions">
                  <button
                    className="launch-button"
                    onClick={() => void begin()}
                  >
                    <Icon name="play" size={19} />
                    <span>START ENGINE</span>
                    <kbd>
                      <Icon name="enter" size={12} />
                    </kbd>
                  </button>
                  <button
                    className="secondary-button"
                    onClick={() => open("guide")}
                  >
                    <Icon name="keyboard" size={17} />
                    <span>HOW TO PLAY</span>
                  </button>
                </div>
                {error && (
                  <p className="launch-error" role="alert">
                    {error}
                  </p>
                )}
              </div>
            </main>
            <div className="menu-bottom">
              <div className="deployment-strip">
                <button
                  className="location-readout"
                  aria-label="Open Deadwater Basin sector briefing"
                  onClick={() => open("sector")}
                >
                  <span className="map-preview">
                    <MapArt />
                  </span>
                  <span>
                    <small>DEPLOYMENT ZONE</small>
                    <strong>
                      <em>01</em>
                      <b>/</b> DEADWATER BASIN
                    </strong>
                  </span>
                  <span className="location-arrow">
                    <Icon name="arrow" size={15} />
                  </span>
                </button>
                <div className="best-readout">
                  <span className="trophy-symbol">
                    <Icon name="trophy" size={22} />
                  </span>
                  <div>
                    <small>PERSONAL BEST</small>
                    <strong>
                      {pad(record, 6)} <span>PTS</span>
                    </strong>
                  </div>
                </div>
              </div>
              <footer className="system-footer">
                <span>
                  <i className="online-dot" />
                  SYSTEM ONLINE
                </span>
                <div>
                  <span className="footer-device">
                    {touchDevice ? "TOUCH CONTROLS" : "KEYBOARD READY"}
                  </span>
                  <i className="footer-tick" />
                  BUILD 2.0.4 <span className="foot-hatch" />
                </div>
              </footer>
            </div>
          </>
        )}
        {screen === "loading" && (
          <div className="loading-layer">
            <div className="panel-eyebrow">
              <Slashes /> DUSTWORKS ENGINE
            </div>
            <h2>IGNITION SEQUENCE</h2>
            <div className="loading-track">
              <i style={{ width: `${load}%` }} />
            </div>
            <span className="mono">
              {load < 40
                ? "INITIALIZING INTERCEPTOR"
                : load < 70
                  ? "SURVEYING DEADWATER BASIN"
                  : "PREPARING DRIVE SYSTEMS"}{" "}
              <b>{load}%</b>
            </span>
            <button onClick={goHome} className="text-btn">
              Cancel launch
            </button>
          </div>
        )}
        {active && hud && (
          <>
            <div
              className={`drive-vignette ${hud.nitroActive ? "boosting" : ""}`}
            />
            <div className="run-hud">
              <div className="hud-top">
                <div className="run-sector">
                  <Slashes />
                  <div>
                    <small>SECTOR {pad(hud.level)}</small>
                    <strong>{hud.sector}</strong>
                  </div>
                </div>
                <div className="sector-progress">
                  <span>
                    {hud.distance.toLocaleString()} M <i>/</i>{" "}
                    {(hud.level * 500).toLocaleString()} M
                  </span>
                  <div>
                    <i style={{ width: `${hud.progress * 100}%` }} />
                  </div>
                </div>
                <div className="run-controls">
                  <button
                    className="hud-icon"
                    title="Options"
                    aria-label="Open driving options"
                    onClick={() => open("options")}
                  >
                    <Icon name="sliders" size={18} />
                  </button>
                  <button
                    className="hud-icon"
                    title="Pause (Esc)"
                    aria-label="Pause game"
                    onClick={togglePause}
                  >
                    <Icon name="pause" size={18} />
                  </button>
                </div>
              </div>
              <div className="score-hud">
                <small>RUN SCORE</small>
                <strong>{pad(hud.score, 6)}</strong>
              </div>
              {hud.message && !paused && !wrecked && (
                <div className="run-message" key={hud.message}>
                  <span /> {hud.message}
                </div>
              )}
              <div className={`lower-hud ${showTouch ? "touch-hud" : ""}`}>
                <div className="car-condition">
                  <div>
                    <Icon name="shield" size={14} />
                    <span>ARMOR</span>
                    <i>
                      <b
                        className={hud.health < 32 ? "danger" : ""}
                        style={{ width: `${hud.health}%` }}
                      />
                    </i>
                    <em>{pad(hud.health)}</em>
                  </div>
                  <div>
                    <Icon name="bolt" size={14} />
                    <span>NITRO</span>
                    <i>
                      <b
                        className="nitro-bar"
                        style={{ width: `${hud.nitro}%` }}
                      />
                    </i>
                    <em>{pad(hud.nitro)}</em>
                  </div>
                </div>
                <div className="speed-hud">
                  <span className="gear">G{hud.gear}</span>
                  <strong>{pad(hud.speed, 3)}</strong>
                  <span>KM/H</span>
                </div>
              </div>
              {!showTouch && !paused && !wrecked && (
                <div className="drive-hints">
                  <kbd>W A S D</kbd> DRIVE <i />
                  <kbd>SPACE</kbd> NITRO <i />
                  <kbd>F</kbd> TURRET <i />
                  <kbd>ESC</kbd> PAUSE
                </div>
              )}
            </div>
            {game.current && showTouch && !paused && !wrecked && !dialog && (
              <TouchDrive game={game.current} rotated={rotated} />
            )}
          </>
        )}
        {(paused || wrecked) && !dialog && hud && (
          <div className="pause-veil">
            <div className="pause-menu">
              <div className="panel-eyebrow">
                <Slashes />
                {paused ? "DRIVE SYSTEMS / STANDBY" : "AFTER-ACTION REPORT"}
              </div>
              <h2>{paused ? "RUN PAUSED" : "WRECKED"}</h2>
              <p>
                {paused
                  ? "Your interceptor is standing by."
                  : hud.newRecord
                    ? "A new personal best in the badlands."
                    : "The desert takes another machine."}
              </p>
              <div className="run-totals">
                <div>
                  <small>SCORE</small>
                  <b>{hud.score.toLocaleString()}</b>
                </div>
                <div>
                  <small>DISTANCE</small>
                  <b>
                    {hud.distance.toLocaleString()} <em>M</em>
                  </b>
                </div>
                <div>
                  <small>SECTOR</small>
                  <b>{pad(hud.level)}</b>
                </div>
              </div>
              <button
                className="launch-button"
                onClick={() => (paused ? game.current?.resume() : void begin())}
              >
                <Icon name="play" size={17} />
                {paused ? "RESUME DRIVE" : "DRIVE AGAIN"}
                <Icon name="arrow" size={16} />
              </button>
              <div className="pause-other">
                {paused && (
                  <button onClick={() => open("options")}>OPTIONS</button>
                )}
                <button onClick={goHome}>MAIN MENU</button>
              </div>
            </div>
          </div>
        )}
        {dialog && (
          <Modal close={close} kind={dialog}>
            {dialog === "options" ? (
              <Options settings={settings} update={setSettings} done={close} />
            ) : dialog === "garage" ? (
              <Garage
                finish={settings.finish}
                setFinish={(f) => setSettings((s) => ({ ...s, finish: f }))}
                done={close}
              />
            ) : dialog === "guide" ? (
              <ControlGuide done={close} />
            ) : (
              <div className="sector-dossier">
                <div className="panel-eyebrow">
                  <Slashes /> SECTOR BRIEFING / 01
                </div>
                <h2 id="dialog-title">DEADWATER BASIN</h2>
                <p className="panel-intro">
                  Follow the winding shoreline through sandstone mesas and dry
                  riverbeds.
                </p>
                <MapArt full />
                <div className="route-facts">
                  <span>
                    <Icon name="map" size={18} />
                    <b>Terrain</b>Sand &amp; shale
                  </span>
                  <span>
                    <Icon name="flag" size={18} />
                    <b>Mode</b>Endless survival
                  </span>
                  <span>
                    <Icon name="bolt" size={18} />
                    <b>Progression</b>Every 500 m
                  </span>
                </div>
                <p className="dossier-hint">
                  Stay on the compacted trail for grip. The lake's shallows slow
                  your rig, and the raiders get bolder with each sector.
                </p>
                <div className="panel-footer">
                  <span className="saved-note">
                    <i /> ROUTE AVAILABLE
                  </span>
                  <button className="small-action" onClick={close}>
                    RETURN <Icon name="arrow" size={14} />
                  </button>
                </div>
              </div>
            )}
          </Modal>
        )}
        {toast && (
          <div role="status" className="toast">
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}

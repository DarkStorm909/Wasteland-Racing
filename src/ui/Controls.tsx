import { useState, type PointerEvent } from "react";
import type { Game } from "../game/Game";
import { Icon, Slashes } from "./Icons";

export function ControlGuide({ done }: { done: () => void }) {
  const [tab, setTab] = useState<"keyboard" | "touch">("keyboard");
  return (
    <div className="guide-content">
      <div className="panel-eyebrow">
        <Slashes /> DRIVER HANDBOOK
      </div>
      <h2 id="dialog-title">HOW TO PLAY</h2>
      <p className="panel-intro">
        Keep your armor intact. Every 500 meters, the desert gets tougher.
      </p>
      <div className="panel-tabs" role="tablist" aria-label="Control scheme">
        <button
          role="tab"
          aria-selected={tab === "keyboard"}
          className={tab === "keyboard" ? "selected" : ""}
          onClick={() => setTab("keyboard")}
        >
          <Icon name="keyboard" size={16} />
          Keyboard
        </button>
        <button
          role="tab"
          aria-selected={tab === "touch"}
          className={tab === "touch" ? "selected" : ""}
          onClick={() => setTab("touch")}
        >
          <Icon name="rotate" size={16} />
          Touch
        </button>
      </div>
      <div className="guide-keys">
        {tab === "keyboard"
          ? [
              [
                "A / D",
                "Steer left / right",
                "Left and right arrows also steer.",
              ],
              ["W / S", "Accelerate / brake", "Up and down arrows also work."],
              ["SPACE", "Nitro boost", "Hold Space or Shift to boost."],
              [
                "F",
                "Fire the roof turret",
                "Clear barrels and disable raiders ahead.",
              ],
              ["ESC", "Pause the run", "Adjust settings or return to base."],
            ].map(([key, name, note]) => (
              <div key={key}>
                <kbd>{key}</kbd>
                <span>
                  <b>{name}</b>
                  <small>{note}</small>
                </span>
              </div>
            ))
          : [
              [
                "steer",
                "Drag to steer",
                "Move your left thumb across the steering pad.",
              ],
              [
                "pedal",
                "Throttle and brake",
                "Hold GAS to accelerate. Hold BRAKE to stop.",
              ],
              [
                "bolt",
                "Hold to boost",
                "Steer and engage nitro with separate fingers.",
              ],
              [
                "target",
                "Fire the turret",
                "Tap FIRE to clear a barrel or disable a raider.",
              ],
              [
                "rotate",
                "Landscape view",
                "Turn your phone, or enable Landscape driving in Options.",
              ],
            ].map(([icon, name, note]) => (
              <div key={name}>
                <i>
                  <Icon name={icon as "steer"} />
                </i>
                <span>
                  <b>{name}</b>
                  <small>{note}</small>
                </span>
              </div>
            ))}
      </div>
      <div className="pickup-hint">
        <Icon name="fuel" size={22} />
        <p>
          <b>Make every pickup count.</b> Collect fuel for nitro, scrap for
          points, and repair kits for armor. Close passes earn bonus points.
        </p>
      </div>
      <div className="panel-footer">
        <span className="mono muted">FIELD MANUAL / 01</span>
        <button className="small-action" onClick={done}>
          GOT IT <Icon name="check" size={14} />
        </button>
      </div>
    </div>
  );
}

export function TouchDrive({
  game,
  rotated,
}: {
  game: Game;
  rotated: boolean;
}) {
  const [steer, setSteer] = useState(0),
    [pressed, setPressed] = useState<Record<string, boolean>>({});
  const drag = (e: PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const frac = rotated
      ? (e.clientY - r.top) / r.height
      : (e.clientX - r.left) / r.width;
    const v = Math.max(-1, Math.min(1, (frac - 0.5) * 2.7));
    game.input.touchSteer = v;
    setSteer(v);
  };
  const release = () => {
    game.input.touchSteer = 0;
    setSteer(0);
  };
  const press = (key: "gas" | "brake" | "nitro" | "fire", on: boolean) => {
    game.input.touch[key] = on;
    if (key === "fire" && on) game.input.queueShot();
    setPressed((p) => ({ ...p, [key]: on }));
  };
  return (
    <div className="touch-drive">
      <button
        className="steer-pad"
        aria-label="Analog steering pad"
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          drag(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
      >
        <span className="steer-ticks" />
        <span
          className="steer-wheel"
          style={{
            transform: `translateX(${steer * 32}px) rotate(${steer * 32}deg)`,
          }}
        >
          <Icon name="steer" size={30} />
        </span>
        <small>STEER</small>
      </button>
      <div className="pedals">
        {(["fire", "brake", "gas", "nitro"] as const).map((key) => (
          <button
            key={key}
            aria-label={
              key === "fire"
                ? "Fire roof turret"
                : key === "gas"
                  ? "Accelerate"
                  : key === "brake"
                    ? "Brake"
                    : "Nitro boost"
            }
            className={`pedal-btn ${key} ${pressed[key] ? "held" : ""}`}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              press(key, true);
            }}
            onPointerUp={() => press(key, false)}
            onPointerCancel={() => press(key, false)}
            onLostPointerCapture={() => press(key, false)}
          >
            <Icon
              name={
                key === "fire" ? "target" : key === "nitro" ? "bolt" : "pedal"
              }
              size={23}
            />
            <span>{key}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

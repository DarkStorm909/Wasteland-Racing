import { useState } from "react";
import {
  defaults,
  effectLabels,
  presetEffects,
  type EffectKey,
  type Quality,
  type Settings,
} from "../settings";
import { Icon, Slashes } from "./Icons";

function Switch({
  label,
  on,
  change,
  disabled = false,
  detail,
}: {
  label: string;
  on: boolean;
  change: () => void;
  disabled?: boolean;
  detail?: string;
}) {
  return (
    <button
      className="switch-row"
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={change}
      disabled={disabled}
    >
      <span>
        {label}
        {detail && <small>{detail}</small>}
      </span>
      <i className={`switch-track ${on ? "is-on" : ""}`}>
        <b />
      </i>
    </button>
  );
}
export function Options({
  settings: s,
  update,
  done,
}: {
  settings: Settings;
  update: (s: Settings) => void;
  done: () => void;
}) {
  const [tab, setTab] = useState<"graphics" | "driving" | "audio">("graphics");
  const patch = (p: Partial<Settings>) => update({ ...s, ...p });
  const setPreset = (quality: Quality) =>
    patch({ quality, shaders: true, effects: presetEffects(quality) });
  const preset = presetEffects(s.quality);
  const custom = (Object.keys(effectLabels) as EffectKey[]).some(
    (k) => s.effects[k] !== preset[k],
  );
  return (
    <div className="options-content">
      <div className="panel-eyebrow">
        <Slashes /> SYSTEM CONFIGURATION
      </div>
      <h2 id="dialog-title">OPTIONS</h2>
      <div
        className="panel-tabs"
        role="tablist"
        aria-label="Options categories"
      >
        {(["graphics", "driving", "audio"] as const).map((t) => (
          <button
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? "selected" : ""}
            onClick={() => setTab(t)}
            key={t}
          >
            <Icon
              name={
                t === "graphics"
                  ? "sliders"
                  : t === "driving"
                    ? "steer"
                    : "sound"
              }
              size={15}
            />
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>
      <div className="settings-scroll" role="tabpanel">
        {tab === "graphics" && (
          <>
            <div className="group-label">
              RENDER PROFILE <span>{custom ? "CUSTOM TUNING" : "PRESET"}</span>
            </div>
            <div className="preset-selector">
              {(["performance", "balanced", "cinematic"] as const).map((q) => (
                <button
                  key={q}
                  aria-pressed={s.quality === q && !custom}
                  className={s.quality === q ? "selected" : ""}
                  onClick={() => setPreset(q)}
                >
                  {q}
                  {s.quality === q && <Icon name="check" size={13} />}
                </button>
              ))}
            </div>
            <div className="master-switch">
              <Switch
                label="Advanced shaders"
                detail="Master switch for the effects below."
                on={s.shaders}
                change={() => patch({ shaders: !s.shaders })}
              />
            </div>
            <div className="effect-columns">
              {(
                [
                  [
                    "MATERIALS & LIGHTING",
                    [
                      "sand",
                      "normals",
                      "materials",
                      "shadows",
                      "ao",
                      "rim",
                      "sss",
                    ],
                  ],
                  [
                    "WATER & ATMOSPHERE",
                    [
                      "reflections",
                      "caustics",
                      "clouds",
                      "fog",
                      "bloom",
                      "filmic",
                    ],
                  ],
                ] as [string, EffectKey[]][]
              ).map(([label, keys]) => (
                <div key={label}>
                  <div className="group-label">{label}</div>
                  {keys.map((k) => (
                    <Switch
                      key={k}
                      label={effectLabels[k]}
                      on={s.shaders && s.effects[k]}
                      disabled={!s.shaders}
                      change={() =>
                        patch({ effects: { ...s.effects, [k]: !s.effects[k] } })
                      }
                    />
                  ))}
                </div>
              ))}
            </div>
          </>
        )}
        {tab === "driving" && (
          <>
            <div className="group-label">HANDLING</div>
            <Switch
              label="Cruise throttle"
              detail="Maintain speed automatically. Brake to a complete stop."
              on={s.autoGas}
              change={() => patch({ autoGas: !s.autoGas })}
            />
            <Switch
              label="Steering assist"
              detail="Gently follow the route when steering is released."
              on={s.assist}
              change={() => patch({ assist: !s.assist })}
            />
            <label className="range-row">
              <span>
                Steering sensitivity <b>{s.sensitivity.toFixed(1)}&times;</b>
              </span>
              <input
                aria-label="Steering sensitivity"
                type="range"
                min="0.5"
                max="1.7"
                step="0.1"
                value={s.sensitivity}
                onChange={(e) => patch({ sensitivity: +e.target.value })}
              />
            </label>
            <div className="group-label second-group">TOUCH & DISPLAY</div>
            <div className="option-explainer">Touch controls</div>
            <div className="preset-selector">
              {(["auto", "on", "off"] as const).map((t) => (
                <button
                  className={s.touch === t ? "selected" : ""}
                  key={t}
                  onClick={() => patch({ touch: t })}
                >
                  {t === "auto" ? "Auto detect" : t}
                </button>
              ))}
            </div>
            <Switch
              label="Landscape driving"
              detail="Use a wide driving view, even on portrait-locked phones."
              on={s.landscape}
              change={() => patch({ landscape: !s.landscape })}
            />
          </>
        )}
        {tab === "audio" && (
          <>
            <div className="group-label">ENGINE AUDIO</div>
            <Switch
              label="Engine sound"
              detail="Reactive V8 engine, throttle and boost audio."
              on={s.sound}
              change={() => patch({ sound: !s.sound })}
            />
            <label className="range-row">
              <span>
                Master volume <b>{Math.round(s.volume * 100)}%</b>
              </span>
              <input
                aria-label="Master volume"
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={s.volume}
                onChange={(e) => patch({ volume: +e.target.value })}
              />
            </label>
          </>
        )}
      </div>
      <div className="panel-footer">
        <button className="text-btn" onClick={() => update(defaults())}>
          Restore defaults
        </button>
        <button className="small-action" onClick={done}>
          DONE <Icon name="check" size={15} />
        </button>
      </div>
    </div>
  );
}

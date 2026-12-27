import type { CSSProperties } from "react";

const shapes = {
  target: (
    <>
      <circle cx="12" cy="12" r="6.5" />
      <path d="M12 2v5m0 10v5M2 12h5m10 0h5" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
    </>
  ),
  play: <path d="M7 4.5 20 12 7 19.5Z" fill="currentColor" stroke="none" />,
  sound: (
    <>
      <path d="m3 9 4 0 5-4v14l-5-4H3z" />
      <path d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
    </>
  ),
  muted: (
    <>
      <path d="m3 9 4 0 5-4v14l-5-4H3z" />
      <path d="m16 9 6 6m0-6-6 6" />
    </>
  ),
  expand: <path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6" />,
  sliders: (
    <>
      <path d="M4 6h4m5 0h7M4 12h10m5 0h1M4 18h2m5 0h9" />
      <circle cx="10.5" cy="6" r="2.4" />
      <circle cx="16.5" cy="12" r="2.4" />
      <circle cx="8.5" cy="18" r="2.4" />
    </>
  ),
  settings: (
    <>
      <path d="m9 3 1-1h4l1 3 3 1 2 1 2 3-2 3v3l-2 3h-4l-2 2-3-2H6l-2-3v-3l-2-2 2-4 3-1z" />
      <circle cx="12" cy="11.5" r="3.3" />
    </>
  ),
  keyboard: (
    <>
      <rect x="2" y="5.5" width="20" height="13" rx="1.6" />
      <path d="M5.2 9h1m2.6 0h1m2.6 0h1m2.6 0h1m-12 3h1m2.6 0h1m2.6 0h1m2.6 0h1M7.5 15h9" />
    </>
  ),
  trophy: (
    <>
      <path d="M7 3h10v5c0 4-2 6-5 6s-5-2-5-6zM7 5H3v2c0 3 2 5 5 5m9-7h4v2c0 3-2 5-5 5m-4 2v5m-5 2h10m-9-2h8" />
    </>
  ),
  pin: (
    <>
      <path d="M19 9c0 5-7 12-7 12S5 14 5 9a7 7 0 1 1 14 0Z" />
      <circle cx="12" cy="9" r="2.4" />
    </>
  ),
  garage: (
    <>
      <path d="m2 9 10-6 10 6v12H2zM6 21V10h12v11M6 14h12m-12 3.5h12" />
    </>
  ),
  arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
  enter: <path d="M20 5v8H5m5-5-5 5 5 5" />,
  car: (
    <>
      <path d="m2 13 3-4 5-1 4-3h4l3 5 1 2v5h-3m-11 0h7m-13 0H1v-4Z" />
      <circle cx="5.5" cy="16.5" r="2.5" />
      <circle cx="17" cy="16.5" r="2.5" />
    </>
  ),
  close: <path d="m5 5 14 14m0-14L5 19" />,
  pause: (
    <>
      <path d="M6 4h4v16H6zm8 0h4v16h-4z" fill="currentColor" stroke="none" />
    </>
  ),
  bolt: <path d="M14 2 4 14h7l-1 8 10-13h-7z" />,
  shield: <path d="m12 2 8 3v6c0 6-8 11-8 11S4 17 4 11V5z" />,
  fuel: (
    <>
      <path d="M5 3h10v17H5zM7 6h6v5H7zm8 7h2l2 2v-5l-3-4m-13 15h14" />
    </>
  ),
  steer: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2" />
      <path d="m4 8 6.4 2.6M20 8l-6.4 2.6M12 14v7" />
    </>
  ),
  rotate: (
    <>
      <rect
        x="6"
        y="4"
        width="10"
        height="16"
        rx="2"
        transform="rotate(35 11 12)"
      />
      <path d="M18 3q5 3 3 8m-3-3 3 3 2-4" />
    </>
  ),
  check: <path d="m4 12 5 5L20 6" />,
  map: (
    <>
      <path d="m2 5 6-3 8 3 6-3v17l-6 3-8-3-6 3zM8 2v17m8-14v17" />
    </>
  ),
  pedal: (
    <>
      <path d="m7 3 10 1-3 16H6zM9 7l5 1m-6 3 5 1m-5 3 4 1" />
    </>
  ),
  signal: (
    <>
      <path d="M3 18v-3m4 3V9m4 9V6m4 12V3m4 15V8" />
    </>
  ),
  flag: (
    <>
      <path d="M4 22V3m0 1c6-4 9 4 16 0v10c-7 4-10-4-16 0" />
    </>
  ),
};
export type IconName = keyof typeof shapes;
export function Icon({
  name,
  size = 20,
  style,
}: {
  name: IconName;
  size?: number;
  style?: CSSProperties;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
    >
      {shapes[name]}
    </svg>
  );
}
export function Brand() {
  return (
    <div className="brand" aria-label="Dustworks Interactive">
      <svg
        aria-hidden="true"
        viewBox="0 0 51 35"
        width="47"
        height="33"
        fill="currentColor"
      >
        <path d="M7 3h13l-8 24-9 5 5-16H1zM23 3h23l-6 11h-8l-2 5h9l-5 10-19 4z" />
      </svg>
      <span>
        DUSTWORKS<small>INTERACTIVE</small>
      </span>
    </div>
  );
}
export function Slashes() {
  return (
    <span aria-hidden="true" className="slashes">
      <i />
      <i />
      <i />
    </span>
  );
}

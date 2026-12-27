export function MapArt({ full = false }: { full?: boolean }) {
  return (
    <svg
      className={full ? "route-art" : "map-art"}
      viewBox="0 0 240 110"
      aria-label="Deadwater Basin route map"
      role="img"
    >
      <defs>
        <pattern
          id={full ? "map-grid-lg" : "map-grid-sm"}
          width="16"
          height="16"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M16 0H0v16"
            fill="none"
            stroke="#73766a"
            strokeWidth=".4"
            opacity=".4"
          />
        </pattern>
      </defs>
      <rect width="240" height="110" fill="#252925" />
      <rect
        width="240"
        height="110"
        fill={`url(#${full ? "map-grid-lg" : "map-grid-sm"})`}
      />
      {Array.from({ length: 12 }, (_, i) => (
        <path
          key={i}
          d={`M${-42 + i * 4} -8 Q${-8 + i * 4} ${16 + i} ${19 + i * 4} ${9 + i * 3} T${50 + i * 6} ${20 + i * 3} Q${67 + i * 5} ${34 + i * 2} ${39 + i * 4} ${46 + i * 2} T${20 + i * 6} ${74 + i * 2} Q${45 + i * 5} ${98 + i} ${19 + i * 7} 126 M${146 + i * 5} -10 Q${164 + i * 5} 9 ${147 + i * 5} 25 T${165 + i * 5} 61 Q${192 + i * 4} 80 ${171 + i * 7} 120`}
          fill="none"
          stroke="#656c5c"
          opacity={i % 3 === 0 ? 0.83 : 0.55}
          strokeWidth={i % 3 === 0 ? 1.15 : 0.6}
        />
      ))}
      <path
        d="M135 15q-10 10 0 18t-9 21q-6 11 5 17t21-8q4-9-5-14t7-18q7-11-5-18z"
        fill="#516967"
        stroke="#84948a"
        strokeWidth=".85"
      />
      <path
        d="m75 119 18-24q5-9 0-21l-3-9q-4-11 9-17l16-7q15-7 7-19L110-2"
        fill="none"
        stroke="#e08b49"
        strokeWidth={full ? 2.5 : 3}
      />
      <circle
        cx="93"
        cy="81"
        r="6"
        fill="#2c2d24"
        stroke="#f38943"
        strokeWidth="2"
      />
      <circle cx="93" cy="81" r="2.3" fill="#f38943" />
      {full && (
        <g fontFamily="monospace" fontSize="5" fill="#d6d7c8">
          <text x="155" y="43">
            DEADWATER LAKE
          </text>
          <text x="51" y="91">
            START
          </text>
          <text x="84" y="12">
            NORTH PASS
          </text>
          <path d="m212 90 0-13m-3 4 3-5 3 5" stroke="#b4b8aa" fill="none" />
          <text x="210.5" y="74">
            N
          </text>
        </g>
      )}
    </svg>
  );
}

import React from "react";

/**
 * Custom editorial vector art inspired by the Carnival Delights & Carnival Party
 * color palette (deep plum #3b1d7a, marigold #ffc72c, coral #ee4d48, tangerine #f97316, leaf green #65a30d).
 */
export function CarnivalHeroArt({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 360 280"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Subtle botanical silhouette leaves in background */}
      <path
        d="M270 250C250 185 280 120 338 92C338 158 312 222 270 250Z"
        fill="#E9DEC9"
      />
      <path
        d="M198 258C185 210 202 156 242 128C246 176 232 224 198 258Z"
        fill="#EDE3D2"
      />

      {/* Coaster / wave track hairline */}
      <path
        d="M12 228C64 228 84 186 132 186C180 186 196 232 246 232C292 232 316 198 348 206"
        stroke="#3B1D7A"
        strokeOpacity="0.18"
        strokeWidth="2"
        strokeDasharray="4 4"
      />

      {/* Coral botanical leaf accent */}
      <path
        d="M116 254C92 238 86 206 104 184C116 198 118 214 114 226C124 216 134 198 142 182C158 202 146 238 116 254Z"
        fill="#EE4D48"
      />
      <path
        d="M116 252L118 196"
        stroke="#FFFDF9"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Floating balloons */}
      <path d="M84 96C84 112 90 122 92 132" stroke="#3B1D7A" strokeWidth="1.5" />
      <ellipse cx="84" cy="76" rx="14" ry="18" fill="#FFC72C" stroke="#3B1D7A" strokeWidth="2" />
      <path d="M294 68C294 84 288 94 286 106" stroke="#3B1D7A" strokeWidth="1.5" />
      <ellipse cx="294" cy="48" rx="15" ry="19" fill="#EE4D48" stroke="#3B1D7A" strokeWidth="2" />

      {/* Carousel Canopy Tent */}
      <path d="M204 34L204 20" stroke="#3B1D7A" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M204 20L226 26L204 32Z" fill="#FFC72C" stroke="#3B1D7A" strokeWidth="1.5" />

      {/* Tent roof stripes */}
      <path
        d="M112 126L204 36L296 126H112Z"
        fill="#FFFDF9"
        stroke="#3B1D7A"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M142 126L204 36L174 126H142Z" fill="#EE4D48" />
      <path d="M204 36L236 126H204V36Z" fill="#FFC72C" />
      <path d="M204 36L296 126H264L204 36Z" fill="#EE4D48" />

      {/* Canopy scalloped trim */}
      <rect
        x="108"
        y="126"
        width="192"
        height="20"
        rx="6"
        fill="#3B1D7A"
      />
      <circle cx="126" cy="136" r="3.5" fill="#FFC72C" />
      <circle cx="152" cy="136" r="3.5" fill="#FFFDF9" />
      <circle cx="178" cy="136" r="3.5" fill="#FFC72C" />
      <circle cx="204" cy="136" r="3.5" fill="#FFFDF9" />
      <circle cx="230" cy="136" r="3.5" fill="#FFC72C" />
      <circle cx="256" cy="136" r="3.5" fill="#FFFDF9" />
      <circle cx="282" cy="136" r="3.5" fill="#FFC72C" />

      {/* Center Carousel Pillar */}
      <path d="M192 146H216L222 238H186L192 146Z" fill="#3B1D7A" />
      <path d="M200 146H208L211 238H197L200 146Z" fill="#FFC72C" />

      {/* Carnival Drum + Sticks in foreground right */}
      <g transform="translate(226 156) rotate(-10)">
        <path
          d="M0 16C0 8 24 0 52 0C80 0 104 8 104 16L92 52C92 60 74 68 52 68C30 68 12 60 12 52L0 16Z"
          fill="#3B1D7A"
        />
        <ellipse cx="52" cy="16" rx="52" ry="14" fill="#FFC72C" stroke="#3B1D7A" strokeWidth="2.5" />
        <ellipse cx="52" cy="16" rx="34" ry="8" fill="#FFFDF9" />
        <path
          d="M12 36C28 46 76 46 92 36"
          stroke="#EE4D48"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M16 48C32 58 72 58 88 48"
          stroke="#F97316"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>
      {/* Drumsticks */}
      <path d="M254 128L274 162" stroke="#3B1D7A" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="253" cy="126" r="4" fill="#3B1D7A" />
      <path d="M286 122L282 158" stroke="#3B1D7A" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="286" cy="120" r="4" fill="#3B1D7A" />

      {/* Party hat accent */}
      <g transform="translate(298 118) rotate(14)">
        <path d="M18 0L36 42H0L18 0Z" fill="#84CC16" stroke="#3B1D7A" strokeWidth="2" />
        <path d="M10 18H26" stroke="#FFC72C" strokeWidth="4" />
        <path d="M5 30H31" stroke="#EE4D48" strokeWidth="4" />
        <circle cx="18" cy="0" r="5" fill="#3B1D7A" />
      </g>

      {/* Base stage */}
      <rect
        x="110"
        y="236"
        width="188"
        height="16"
        rx="8"
        fill="#EE4D48"
        stroke="#3B1D7A"
        strokeWidth="2.5"
      />
      <circle cx="132" cy="244" r="3" fill="#FFFDF9" />
      <circle cx="168" cy="244" r="3" fill="#FFC72C" />
      <circle cx="204" cy="244" r="3" fill="#FFFDF9" />
      <circle cx="240" cy="244" r="3" fill="#FFC72C" />
      <circle cx="276" cy="244" r="3" fill="#FFFDF9" />
    </svg>
  );
}

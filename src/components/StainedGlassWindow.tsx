const glassColors = ["#167c87", "#305da2", "#884b94", "#b44956", "#d69a40", "#287d69"];

function point(radius: number, angle: number) {
  return [450 + radius * Math.cos(angle), 130 + radius * Math.sin(angle)].map((coordinate) => coordinate.toFixed(3));
}

function pane(inner: number, outer: number, start: number, end: number) {
  const a = point(inner, start);
  const b = point(outer, start);
  const c = point(outer, end);
  const d = point(inner, end);
  return "M" + a.join(",") + " L" + b.join(",") + " A" + outer + "," + outer +
    " 0 0 1 " + c.join(",") + " L" + d.join(",") + " A" + inner + "," + inner +
    " 0 0 0 " + a.join(",") + " Z";
}

/** An original, decorative leaded-glass window for the CineSync entrance. */
export function StainedGlassWindow() {
  return (
    <div className="glass-window" aria-hidden="true">
      <svg viewBox="0 0 900 260" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="glass-shine" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#fff0c0" stopOpacity=".35" />
            <stop offset=".52" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="1" stopColor="#07142e" stopOpacity=".45" />
          </linearGradient>
          <pattern id="glass-side" width="104" height="104" patternUnits="userSpaceOnUse">
            <path d="M0 0h104v104H0z" fill="#174d63" />
            <path d="M52 0 104 52 52 104 0 52z" fill="#237d83" stroke="#111b2b" strokeWidth="5" />
            <path d="M52 0 52 52 0 52z" fill="#4364a1" stroke="#111b2b" strokeWidth="3" />
            <path d="m52 52 52 0-52 52z" fill="#77477e" stroke="#111b2b" strokeWidth="3" />
            <path d="m52 35 17 17-17 17-17-17z" fill="#cc9144" stroke="#111b2b" strokeWidth="4" />
          </pattern>
        </defs>
        <path fill="#142c42" d="M0 0h900v260H0z" />
        <path fill="url(#glass-side)" d="M0 0h900v260H0z" />
        <g fill="none" stroke="#152032" strokeWidth="9">
          <path d="M-20 250Q95-55 210 250M105 250Q220-55 335 250M565 250Q680-55 795 250M690 250Q805-55 920 250" />
        </g>
        <g fill="none" stroke="#b28c54" strokeWidth="2">
          <path d="M-20 250Q95-55 210 250M105 250Q220-55 335 250M565 250Q680-55 795 250M690 250Q805-55 920 250" />
        </g>
        <circle cx="450" cy="130" r="126" fill="#101b2c" stroke="#c39959" strokeWidth="5" />
        <g stroke="#152032" strokeWidth="4" strokeLinejoin="round">
          {Array.from({ length: 24 }, (_, i) => {
            const step = Math.PI / 12;
            return <path key={i} d={pane(101, 120, i * step, (i + 1) * step)}
              fill={glassColors[(i + 4) % glassColors.length]} />;
          })}
          {Array.from({ length: 12 }, (_, i) => {
            const step = Math.PI / 6;
            const a = i * step;
            return <path key={"field-" + i} d={pane(44, 100, a, a + step)}
              fill={["#20556c", "#315584", "#654269"][i % 3]} />;
          })}
          {Array.from({ length: 12 }, (_, i) => {
            const step = Math.PI / 6;
            const a = i * step;
            const p = point(48, a);
            const q = point(145, a + step / 2);
            const r = point(48, a + step);
            const t = point(64, a + step / 2);
            return <path key={i} d={"M" + p.join(",") + " Q" + q.join(",") + " " + r.join(",") +
              " Q" + t.join(",") + " " + p.join(",") + "Z"} fill={glassColors[i % glassColors.length]} />;
          })}
        </g>
        <circle cx="450" cy="130" r="44" fill="#173d60" stroke="#d0a65e" strokeWidth="4" />
        <path d="M439 107 471 130 439 153Z" fill="#f2c875" stroke="#182336" strokeWidth="4" strokeLinejoin="round" />
        <path fill="url(#glass-shine)" pointerEvents="none" d="M0 0h900v260H0z" />
      </svg>
    </div>
  );
}

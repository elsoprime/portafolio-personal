import './kitchen-steam.css';

// Local origin at the rim. Each ribbon leaves it narrow, curls and fans out.
function Wisps() {
  return <>
    <path className="kitchen-steam__plume" d="M0 0 C-4 -16 14 -22 3 -37 S-12 -58 5 -78 Q-20 -61 0 -36 C10 -23 -7 -15 0 0" />
    <path className="kitchen-steam__plume" d="M1 0 C5 -18 -12 -25 -3 -39 S16 -55 -5 -73 C10 -54 -1 -54 -7 -40 S4 -16 1 0" />
    <path className="kitchen-steam__plume" d="M0 0 C-2 -10 7 -20 0 -29 S-13 -49 8 -67 C-7 -49 -1 -39 4 -30 S0 -9 0 0" />
  </>;
}

export function KitchenSteam() {
  return (
    <svg className="kitchen-steam" viewBox="0 0 1120 630" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="kitchen-steam-fade" x1="0" y1="1" x2="0" y2="0">
          <stop stopColor="#fff9ea" stopOpacity="0.24" />
          <stop offset="0.28" stopColor="#fff9ea" stopOpacity="0.55" />
          <stop offset="0.65" stopColor="#f6f4ed" stopOpacity="0.28" />
          <stop offset="1" stopColor="#eef0ec" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g className="kitchen-steam__mate" transform="translate(740 429)"><Wisps /></g>
      <g className="kitchen-steam__heated">
        <g className="kitchen-steam__kettle" transform="translate(205 242) rotate(15) scale(.86 1.3)"><Wisps /></g>
        <g className="kitchen-steam__pot" transform="translate(48 278) scale(.85 .62)"><Wisps /></g>
        <g className="kitchen-steam__pot kitchen-steam__pot--right" transform="translate(252 270) scale(-.9 .58)"><Wisps /></g>
      </g>
    </svg>
  );
}

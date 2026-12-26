// A compact decorative cityscape built from reusable geometric shapes.
export default function Skyline() {
  return (
    <svg
      className="sky"
      aria-hidden="true"
      viewBox="0 0 500 202"
      preserveAspectRatio="xMaxYMax meet"
    >
      <defs>
        <pattern
          id="windows"
          width="13"
          height="16"
          patternUnits="userSpaceOnUse"
        >
          <path d="M2 0h5v9H2z" fill="#e1efda" opacity=".75" />
        </pattern>
        <g id="tree">
          <path fill="#286856" d="M-12 0Q-24-8-9-37Q0-57 9-37Q25-8 12 0Z" />
          <path d="M0 11v-36m0 16-7-8" stroke="#123f39" strokeWidth="3" />
        </g>
      </defs>
      <circle cx="349" cy="83" r="56" fill="#ffbe6a" />
      <path
        d="M0 177Q55 125 111 129T220 97T340 116T500 69V202H0Z"
        fill="#aad0bd"
      />
      <path
        d="M85 48h99m-53 12h84m222 9h63M290 26h55"
        stroke="#fff8e5"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M219 38q7-1 10 6 2-7 10-9m6-10q5-1 8 5 2-6 7-6M90 94q6-1 10 6 2-7 10-8"
        stroke="#236252"
        fill="none"
        strokeWidth="2.2"
      />
      {[
        [95, 120, 38],
        [141, 82, 48],
        [190, 108, 30],
        [239, 65, 51],
        [310, 112, 33],
        [395, 83, 54],
        [455, 39, 45],
      ].map(([x, y, w], n) => (
        <g key={x}>
          <rect
            x={x}
            y={y}
            width={w}
            height={185 - y}
            fill={n % 2 ? '#519686' : '#76ae9a'}
          />
          <rect
            x={x + 6}
            y={y + 7}
            width={w - 13}
            height={174 - y}
            fill="url(#windows)"
          />
          <path d={'M' + x + ' ' + y + 'l-12 9v100h12z'} fill="#39796b" />
        </g>
      ))}
      <path fill="#f9deb1" d="M157 182v-54h26v-16h11V93h31v19h13v16h31v54z" />
      <path
        d="M186 95h47l-23-18zm-11 20h69l-9-7h-51zm-25 16h125l-9-8H159z"
        fill="#d87447"
      />
      <path
        d="M200 181v-27a10 10 0 0 1 20 0v27m-50-39h8v16h-8zm71 0h8v16h-8z"
        fill="#90573f"
      />
      <path
        d="M25 204Q109 138 201 173Q236 192 320 158Q444 112 510 150V205Z"
        fill="#4c9376"
      />
      <path d="M85 202q57-26 125-13 86 11 171-16t120-3v35" fill="#206557" />
      {[70, 120, 278, 391, 426, 482].map((x, i) => (
        <use
          key={x}
          href="#tree"
          transform={
            'translate(' +
            x +
            ' ' +
            [190, 169, 178, 159, 147, 168][i] +
            ') scale(' +
            (i % 2 ? 1.3 : 0.85) +
            ')'
          }
        />
      ))}
      <path
        d="M147 205Q230 186 308 198T500 176"
        fill="none"
        stroke="#e4c590"
        strokeWidth="9"
      />
      <path
        d="M295 162h206m-185 0v39m58-39v39m60-39v39"
        stroke="#113f38"
        strokeWidth="6"
      />
      <path
        d="M317 161v-57m96 57v-57m-116 53 20-46q48 63 96 0 39 49 87 27m-163-6v29m27-17v17m31-30v30m45-27v27m29-19v19"
        stroke="#174a40"
        strokeWidth="3"
        fill="none"
      />
    </svg>
  );
}

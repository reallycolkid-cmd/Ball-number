export function TitleEmblem() {
  return (
    <div className="flex flex-col items-center select-none pointer-events-none">
      <svg
        width="108"
        height="108"
        viewBox="0 0 108 108"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="drop-shadow-[0_10px_24px_rgba(11,32,44,0.48)]"
      >
        {/* 21-ray stylized Kurdish sun behind the hero ball */}
        <g transform="translate(54 54)">
          <path
            d="M0 -50 L5 -36 L14 -48 L14 -33 L27 -42 L22 -28 L37 -33 L28 -20 L44 -20 L32 -10 L48 -6 L34 1 L49 9 L33 11 L45 23 L29 20 L37 35 L23 27 L26 43 L14 32 L13 48 L4 34 L0 50 L-4 34 L-13 48 L-14 32 L-26 43 L-23 27 L-37 35 L-29 20 L-45 23 L-33 11 L-49 9 L-34 1 L-48 -6 L-32 -10 L-44 -20 L-28 -20 L-37 -33 L-22 -28 L-27 -42 L-14 -33 L-14 -48 L-5 -36 Z"
            fill="#F5B700"
            stroke="#24180E"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Hero ceramic number ball */}
          <circle cx="0" cy="0" r="29" fill="#D63F34" stroke="#24180E" strokeWidth="3.2" />
          <circle cx="0" cy="0" r="24" fill="none" stroke="#FFD466" strokeWidth="2.2" strokeDasharray="3 5" opacity="0.7" />
          <circle cx="0" cy="0" r="17" fill="#FFF9EE" stroke="#24180E" strokeWidth="1.5" opacity="0.96" />
          {/* Specular sheen */}
          <ellipse cx="-10" cy="-14" rx="10" ry="4.5" transform="rotate(-32 -10 -14)" fill="#FFFFFF" opacity="0.5" />
          {/* Bold 1 */}
          <text
            x="0"
            y="7.5"
            textAnchor="middle"
            fontFamily="Bricolage Grotesque, Vazirmatn, sans-serif"
            fontWeight="800"
            fontSize="24"
            fill="#1B1612"
          >
            ١
          </text>
        </g>
      </svg>

      <h1
        dir="rtl"
        className="mt-2 font-kurdish font-black tracking-normal text-[#fffaf0] text-center leading-tight"
        style={{
          fontSize: 'clamp(2.6rem, 6.2vw, 4.5rem)',
          textShadow: '0 4px 0 #24180e, 0 10px 28px rgba(11, 32, 44, 0.55)',
          textWrap: 'balance',
        }}
      >
        تۆپی ژمارە
      </h1>

      <div className="mt-1 flex items-center gap-2.5 text-[#ffe699] font-display font-bold text-sm sm:text-base tracking-wide drop-shadow-[0_2px_6px_rgba(11,28,38,0.75)]">
        <span>Dest Xosh Arcade</span>
        <span aria-hidden="true">·</span>
        <span dir="rtl" className="font-kurdish">دەست خۆش</span>
      </div>
    </div>
  );
}

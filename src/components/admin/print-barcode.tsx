import * as React from "react";

/**
 * Standard ISO/IEC 15417 Code 128 symbol bar/space width patterns (values 0..106).
 * Each entry alternates bar-width and space-width modules; entries 0..105 sum to 11 modules,
 * entry 106 (STOP) sums to 13 modules.
 */
const CODE128_PATTERNS: readonly string[] = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312",
  "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222",
  "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131",
  "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321",
  "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121",
  "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321",
  "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224",
  "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114",
  "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112",
  "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113",
  "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412",
  "211214", "211232", "2331112",
];

function encodeCode128B(raw: string): { bars: Array<{ x: number; w: number }>; totalModules: number } {
  const sanitized = raw
    .trim()
    .split("")
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code <= 126;
    })
    .join("");

  const text = sanitized.length > 0 ? sanitized : "ORDER";
  const START_B = 104;
  const STOP = 106;

  const codes: number[] = [START_B];
  let checksum = START_B;

  for (let i = 0; i < text.length; i++) {
    const val = text.charCodeAt(i) - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }

  codes.push(checksum % 103);
  codes.push(STOP);

  const quietZone = 8;
  let cursor = quietZone;
  const bars: Array<{ x: number; w: number }> = [];

  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    if (!pattern) continue;
    for (let j = 0; j < pattern.length; j++) {
      const width = Number(pattern[j]);
      if (j % 2 === 0) {
        bars.push({ x: cursor, w: width });
      }
      cursor += width;
    }
  }

  return { bars, totalModules: cursor + quietZone };
}

export function PrintBarcode({
  value,
  height = 38,
  showText = true,
  className = "",
}: {
  value: string;
  height?: number;
  showText?: boolean;
  className?: string;
}) {
  const { bars, totalModules } = React.useMemo(() => encodeCode128B(value), [value]);

  return (
    <div className={`inline-flex flex-col items-center ${className}`}>
      <svg
        role="img"
        aria-label={`Barcode ${value}`}
        viewBox={`0 0 ${totalModules} ${height}`}
        preserveAspectRatio="none"
        className="w-full"
        style={{ height: `${height}px`, shapeRendering: "crispEdges" }}
      >
        <rect x={0} y={0} width={totalModules} height={height} fill="#FFFFFF" />
        {bars.map((b, idx) => (
          <rect
            key={idx}
            x={b.x}
            y={0}
            width={b.w}
            height={height}
            fill="#000000"
          />
        ))}
      </svg>
      {showText ? (
        <span className="mt-1 font-mono text-[9.5px] font-medium tracking-[0.22em] text-black">
          {value}
        </span>
      ) : null}
    </div>
  );
}

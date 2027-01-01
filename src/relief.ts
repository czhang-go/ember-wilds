import { biome, ridges, height, cliff } from './terrain'
export function paintRelief(g: CanvasRenderingContext2D, rand: () => number) {
  for (const [west, east, north, south, peak, side] of ridges) {
    for (let y = north - 30; y < south + 30; y += 5)
      for (let x = west - 24; x < east + 24; x += 5) {
        const h = height(x, y)
        if (h <= 0) continue
        const edge = cliff(x, y),
          zone = biome(x, y),
          ramp = (side < 0 ? x - west : east - x) < 235
        g.fillStyle = edge
          ? zone === 'snow'
            ? '#718595'
            : zone === 'dune'
              ? '#963d23'
              : ['#655848', '#88715b', '#78604c', '#a18868'][Math.min(3, Math.floor((h / peak) * 4))]
          : ramp
            ? '#c69957cc'
            : h === peak
              ? zone === 'snow'
                ? '#e8faff44'
                : zone === 'dune'
                  ? '#ffd08637'
                  : zone === 'bloom'
                    ? '#e2abfe29'
                    : '#c5ce534a'
              : '#d1ba79'
        g.fillRect(x, y, 5.1, 5.1)
      }
    for (let i = 0; i < 360; i++) {
      const x = west + rand() * (east - west),
        y = north + rand() * (south - north)
      if (!cliff(x, y)) continue
      g.fillStyle = i % 2 ? '#352b2a54' : '#ffe1af55'
      g.fillRect(x, y, rand() * 22 + 3, rand() * 4 + 1)
    }
  }
}

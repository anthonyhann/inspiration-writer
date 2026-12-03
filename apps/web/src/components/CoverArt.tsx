let coverSeq = 0

function cover(kind?: string): string {
  const k = kind || 'mono'
  const n = ++coverSeq
  const f = (id: string) => `f${n}${id}`

  if (k === 'dusk') {
    return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="${f('a')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="oklch(0.28 0.09 265)"/><stop offset=".62" stop-color="oklch(0.55 0.14 285)"/><stop offset="1" stop-color="oklch(0.82 0.12 55)"/></linearGradient></defs>
      <rect width="320" height="200" fill="url(#${f('a')})"/>
      <circle cx="228" cy="126" r="34" fill="oklch(0.94 0.08 80)" opacity=".92"/>
      <path d="M0 136h320M0 150h320M0 166h320M0 184h320" stroke="oklch(0.98 0.02 90)" stroke-opacity=".26"/>
      <path d="M42 70h76M42 82h46" stroke="oklch(0.98 0.02 90)" stroke-opacity=".6" stroke-width="2"/>
    </svg>`
  }
  if (k === 'mesh') {
    return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><filter id="${f('b')}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="28"/></filter></defs>
      <rect width="320" height="200" fill="oklch(0.94 0.02 90)"/>
      <g filter="url(#${f('b')})">
        <ellipse cx="106" cy="86" rx="86" ry="66" fill="oklch(0.72 0.14 340)" opacity=".72"/>
        <ellipse cx="214" cy="116" rx="92" ry="70" fill="oklch(0.72 0.14 245)" opacity=".7"/>
        <ellipse cx="166" cy="42" rx="58" ry="42" fill="oklch(0.9 0.12 95)" opacity=".7"/>
        <ellipse cx="266" cy="22" rx="44" ry="36" fill="oklch(0.78 0.12 30)" opacity=".55"/>
      </g>
      <rect width="320" height="200" fill="oklch(0.98 0.01 90)" opacity=".12"/>
    </svg>`
  }
  if (k === 'grid') {
    let cells = ''
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 11; x++) {
        const v = 0.12 + ((x * 7 + y * 11) % 8) * 0.055
        cells += `<rect x="${8 + x * 28}" y="${6 + y * 28}" width="22" height="22" fill="oklch(${0.2 + v} 0.01 80)" opacity="${0.5 + ((x + y) % 3) * 0.2}"/>`
      }
    }
    return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="200" fill="oklch(0.16 0.01 80)"/>${cells}</svg>`
  }
  if (k === 'contour') {
    let lines = ''
    for (let i = 0; i < 12; i++) {
      lines += `<path d="M-20 ${24 + i * 15} C 70 ${10 + i * 13}, 120 ${70 + i * 9}, 190 ${48 + i * 12} S 280 ${20 + i * 15}, 340 ${34 + i * 14}" fill="none" stroke="oklch(0.28 0.02 80)" stroke-opacity="${0.55 - i * 0.03}" stroke-width="${i % 4 === 0 ? 1.4 : 0.8}"/>`
    }
    return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="200" fill="oklch(0.95 0.02 88)"/>${lines}<circle cx="188" cy="73" r="4" fill="oklch(0.58 0.21 28)"/></svg>`
  }
  if (k === 'waves') {
    let waves = ''
    for (let i = 0; i < 6; i++) {
      const y = 78 + i * 18
      waves += `<path d="M0 ${y} C 46 ${y - 24}, 86 ${y + 20}, 132 ${y - 2} S 218 ${y - 26}, 264 ${y + 4} S 306 ${y - 10}, 320 ${y - 4} V200 H0Z" fill="oklch(${0.72 - i * 0.055} 0.1 196)" opacity="${0.96 - i * 0.08}"/>`
    }
    return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="200" fill="oklch(0.94 0.03 195)"/>${waves}</svg>`
  }
  if (k === 'type') {
    return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="320" height="200" fill="oklch(0.16 0.01 80)"/>
      <text x="34" y="126" font-family="Songti SC, Noto Serif SC, serif" font-size="92" font-weight="600" fill="oklch(0.96 0.01 90)">慢</text>
      <text x="196" y="126" font-family="Songti SC, Noto Serif SC, serif" font-size="92" font-weight="600" fill="oklch(0.62 0.2 30)">写</text>
      <path d="M36 152h250" stroke="oklch(0.96 0.01 90)" stroke-opacity=".5"/>
      <text x="36" y="174" font-family="SF Mono, monospace" font-size="9" letter-spacing="2" fill="oklch(0.9 0.01 90)" opacity=".6">SLOW WRITING / 01</text>
    </svg>`
  }
  if (k === 'riso') {
    return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="320" height="200" fill="oklch(0.94 0.03 88)"/>
      <circle cx="82" cy="116" r="58" fill="oklch(0.7 0.18 48)"/>
      <rect x="152" y="44" width="94" height="94" fill="oklch(0.55 0.13 155)"/>
      <path d="M152 138h146" stroke="oklch(0.58 0.21 28)" stroke-width="16"/>
      <circle cx="180" cy="120" r="24" fill="oklch(0.96 0.02 90)"/>
      <rect x="216" y="30" width="44" height="10" fill="oklch(0.24 0.02 80)"/>
    </svg>`
  }
  if (k === 'dots') {
    let dots = ''
    const palette = ['oklch(0.72 0.14 250)', 'oklch(0.72 0.14 340)', 'oklch(0.78 0.13 70)', 'oklch(0.68 0.12 160)', 'oklch(0.82 0.1 200)']
    for (let i = 0; i < 26; i++) {
      const x = 18 + ((i * 53) % 292)
      const y = 22 + ((i * 71) % 160)
      const r = 4 + (i % 5) * 3.2
      dots += `<circle cx="${x}" cy="${y}" r="${r}" fill="${palette[i % 5]}" opacity="${0.55 + (i % 3) * 0.15}"/>`
    }
    return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="200" fill="oklch(0.2 0.05 285)"/>${dots}</svg>`
  }
  if (k === 'glass') {
    return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><filter id="${f('c')}" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="12"/></filter></defs>
      <rect width="320" height="200" fill="oklch(0.94 0.02 88)"/>
      <g filter="url(#${f('c')})"><path d="M168 42c40 10 60 44 44 78-16 32-64 44-96 20-30-22-28-70 2-90 16-10 32-12 50-8Z" fill="oklch(0.18 0.02 80)"/></g>
      <circle cx="252" cy="56" r="5" fill="oklch(0.62 0.2 30)"/>
      <path d="M34 168h74" stroke="oklch(0.3 0.01 80)" stroke-opacity=".35"/>
    </svg>`
  }
  if (k === 'paper') {
    return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="320" height="200" fill="oklch(0.95 0.025 87)"/>
      <path d="M30 44h168M30 60h132M30 76h152" stroke="oklch(0.3 0.02 80)" stroke-opacity=".28"/>
      <text x="30" y="132" font-family="Songti SC, Noto Serif SC, serif" font-size="30" fill="oklch(0.24 0.02 80)">把念头养成</text>
      <text x="30" y="168" font-family="Songti SC, Noto Serif SC, serif" font-size="30" fill="oklch(0.24 0.02 80)">一篇长文。</text>
      <rect x="244" y="36" width="30" height="30" fill="oklch(0.58 0.21 28)"/>
      <text x="250" y="58" font-family="SF Mono, monospace" font-size="12" fill="oklch(0.97 0.01 90)">灵</text>
    </svg>`
  }
  let stripes = ''
  for (let i = 0; i < 18; i++) {
    stripes += `<rect x="${i * 19}" y="0" width="${7 + (i % 4) * 3}" height="200" fill="oklch(${0.2 + (i % 5) * 0.1} 0.01 80)" opacity=".85"/>`
  }
  return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${stripes}<rect x="0" y="128" width="320" height="2" fill="oklch(0.95 0.01 90)" opacity=".5"/></svg>`
}

export function CoverArt({ kind, className = '' }: { kind?: string; className?: string }) {
  return <div className={`cover ${className}`} dangerouslySetInnerHTML={{ __html: cover(kind) }} />
}

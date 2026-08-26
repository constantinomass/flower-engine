export interface GemDatum {
  id: 'alexandrite' | 'emerald' | 'benitoite'
  name: string
  mineral: string
  chemistry: string
  crystalSystem: 'orthorhombic' | 'hexagonal'
  habit: 'prismatic' | 'ditrigonal-bipyramidal'
  mohs: [number, number]
  refractiveIndex: [number, number]
  specificGravity: number
  colour: string
  source: string
}

// Optical and physical values are gemological measurements, not fictional
// rarity scores. Sources are GIA gem references and research.
export const rareElementGems: GemDatum[] = [
  { id: 'alexandrite', name: 'ALEXANDRITE', mineral: 'Chrysoberyl', chemistry: 'BeAl₂O₄', crystalSystem: 'orthorhombic', habit: 'prismatic', mohs: [8.5, 8.5], refractiveIndex: [1.746, 1.755], specificGravity: 3.73, colour: '#8fc5a0', source: 'https://www.gia.edu/alexandrite' },
  { id: 'emerald', name: 'EMERALD', mineral: 'Beryl', chemistry: 'Be₃Al₂Si₆O₁₈', crystalSystem: 'hexagonal', habit: 'prismatic', mohs: [7.5, 8], refractiveIndex: [1.577, 1.583], specificGravity: 2.72, colour: '#36a879', source: 'https://www.gia.edu/emerald/gem-overview' },
  { id: 'benitoite', name: 'BENITOITE', mineral: 'Benitoite', chemistry: 'BaTiSi₃O₉', crystalSystem: 'hexagonal', habit: 'ditrigonal-bipyramidal', mohs: [6, 6.5], refractiveIndex: [1.757, 1.804], specificGravity: 3.65, colour: '#587be0', source: 'https://www.gia.edu/gems-gemology/fall-1997-benitoite-california-laurs' },
]

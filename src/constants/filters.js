// Only departments that actually hold public-domain works with images. Counts
// measured against the live index; the collection's modern and contemporary
// departments are omitted because copyright leaves them all but empty.
export const DEPARTMENTS = [
  { id: 'all', label: 'Every department' },
  { id: 'PC-13', label: 'Prints and Drawings' },
  { id: 'PC-7', label: 'Arts of Asia' },
  { id: 'PC-14', label: 'Textiles' },
  { id: 'PC-9', label: 'Applied Arts of Europe' },
  { id: 'PC-12', label: 'Photography and Media' },
  { id: 'PC-3', label: 'Arts of the Americas' },
  { id: 'PC-4', label: 'Greece, Rome, and Byzantium' },
  { id: 'PC-10', label: 'Painting and Sculpture of Europe' },
  { id: 'PC-1', label: 'Arts of Africa' },
  { id: 'PC-5', label: 'Architecture and Design' },
]

export const ERAS = [
  { id: 'all', label: 'Any era' },
  { id: 'ancient', label: 'Before 1400', to: 1399 },
  { id: 'early-modern', label: '1400 – 1699', from: 1400, to: 1699 },
  { id: 'enlightenment', label: '1700 – 1849', from: 1700, to: 1849 },
  { id: 'nineteenth', label: '1850 – 1899', from: 1850, to: 1899 },
  { id: 'modern', label: '1900 onward', from: 1900 },
]

export const DEFAULT_FILTERS = { department: 'all', era: 'all' }

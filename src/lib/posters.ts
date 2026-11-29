export type Poster = {
  id: string
  title: string
  src: string
  /** Short blurb shown beside the deck while the poster is open. Placeholder copy — replace with the client's. */
  blurb: string
  /** Deep ambient colours the page fades to while this poster is open: [base, glow]. */
  ambient: [string, string]
}

/** Source images are 1190×1684 (A-series portrait). */
export const POSTER_RATIO = 1190 / 1684

export const POSTERS: Poster[] = [
  {
    id: 'democracy',
    title: 'Democracy on Demoversion',
    src: '/posters/poster-1.png',
    ambient: ['#4a0f07', '#7a2410'],
    blurb:
      'A comic-book explosion of red and yellow, hand-scrawled lettering wobbling at its centre. Freedom, sold as a free trial.',
  },
  {
    id: 'boom',
    title: 'Boom!',
    src: '/posters/poster-2.png',
    ambient: ['#0a1631', '#1b3266'],
    blurb:
      'Seven stacked detonations in black, ringed with neon. Repetition until the word stops meaning anything, and keeps getting louder.',
  },
  {
    id: 'freedom',
    title: 'Freedom of S*****',
    src: '/posters/poster-3.png',
    ambient: ['#2c0303', '#5e0909'],
    blurb:
      'Compressed black grotesque on blood red, the last word censored down to asterisks. What gets said, and what gets starred out.',
  },
  {
    id: 'no-fear',
    title: 'No Fear in Asking Why',
    src: '/posters/poster-4.png',
    ambient: ['#250923', '#4c1844'],
    blurb:
      'Refuse. Resist. Revolt. Rebel. Four colour bands, four verbs, one heavy serif shouting the question nobody wants asked.',
  },
]

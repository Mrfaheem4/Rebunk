export type Poster = {
  id: string
  title: string
  src: string
  /** Short blurb shown beside the deck while the poster is open. Placeholder copy — replace with the client's. */
  blurb: string
}

/** Source images are 1190×1684 (A-series portrait). */
export const POSTER_RATIO = 1190 / 1684

export const POSTERS: Poster[] = [
  {
    id: 'democracy',
    title: 'Democracy on Demoversion',
    src: '/posters/poster-1.png',
    blurb:
      'A comic-book explosion of red and yellow, blue-edged and hand-scrawled at its centre. Freedom, sold as a free trial.',
  },
  {
    id: 'boom',
    title: 'Boom!',
    src: '/posters/poster-2.png',
    blurb:
      'Seven stacked detonations in black, ringed with neon. Repetition until the word stops meaning anything, and keeps getting louder.',
  },
  {
    id: 'freedom',
    title: 'Freedom of S*****',
    src: '/posters/poster-3.png',
    blurb:
      'Compressed black grotesque on acid yellow-green, the last word censored down to asterisks. What gets said, and what gets starred out.',
  },
  {
    id: 'refuse',
    title: 'Refuse Resist Revolt Rebel',
    src: '/posters/poster-4.png',
    blurb: 'Four colour bands, four verbs, one heavy serif. A countdown from saying no to doing something about it.',
  },
  {
    id: 'break-the-loop',
    title: 'Break the Loop',
    src: '/posters/poster-5.png',
    blurb:
      'Electric blue on black, outlined in neon yellow. Break the loop today or the pattern repeats tomorrow.',
  },
  {
    id: 'stay-wild',
    title: 'Stay Wild',
    src: '/posters/poster-6.png',
    blurb: 'Two words in towering black, a single line cutting through the middle: too loud to be ignored.',
  },
]

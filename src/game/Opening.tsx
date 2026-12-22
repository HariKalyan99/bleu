import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { OPENING_SECONDS } from './Flyover'

const beats = [
  { at: 0, kicker: 'A pirate fort', line: 'Bleu' },
  { at: 1.7, kicker: 'The galleon', line: 'A tall ship sits against the walls.' },
  { at: 3.4, kicker: 'West water', line: 'Boats wait along the harbor.' },
  { at: 5.1, kicker: 'North road', line: 'The iron gate opens onto the fort.' },
  { at: 6.5, kicker: 'Courtyard', line: 'Scout the yard, then the rest of the fort.' },
  { at: 7.5, kicker: 'Arrive', line: 'Find the beacons. Report back to the courtyard.' },
]

export function Opening({ reduced, waiting, onSkip }: {
  reduced: boolean
  waiting: boolean
  onSkip: () => void
}) {
  const [beat, setBeat] = useState(0)
  useEffect(() => {
    const skip = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.code === 'Space') {
        event.preventDefault()
        onSkip()
      }
    }
    window.addEventListener('keydown', skip)
    return () => window.removeEventListener('keydown', skip)
  }, [onSkip])
  useEffect(() => {
    if (reduced || waiting) return
    const timers = beats.slice(1).map((item, index) =>
      window.setTimeout(() => setBeat(index + 1), item.at * 1000))
    return () => timers.forEach(id => window.clearTimeout(id))
  }, [reduced, waiting])
  const current = waiting
    ? { kicker: 'Arriving', line: 'The streets of Bleu are opening.' }
    : reduced
      ? { kicker: 'A pirate fort', line: 'Walk the harbor, the yard, and the gate.' }
      : beats[beat]
  return <motion.div role="dialog" aria-label="Opening" aria-live="polite"
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    transition={{ duration: reduced ? 0 : 0.35 }}
    className="pointer-events-none absolute inset-0 z-30 text-cloud">
    <div className="absolute inset-x-0 top-0 h-[11vh] bg-midnight"/>
    <div className="absolute inset-x-0 bottom-0 h-[16vh] bg-midnight"/>
    <div className="absolute inset-x-0 bottom-[16vh] h-24" style={{ background: 'linear-gradient(to top, #111318, transparent)' }}/>
    <div className="absolute inset-x-[6vmin] bottom-[5.5vh] flex items-end justify-between gap-4">
      <div className="max-w-[min(36rem,78vw)]">
        <p className="font-mono text-[11px] tracking-[0.28em] text-electric uppercase">{current.kicker}</p>
        <p className={`mt-2 font-black tracking-[-0.04em] italic ${beat === 0 && !waiting && !reduced ? 'text-[min(12vw,9vh)] leading-[.85]' : 'text-[min(6.4vw,4.4vh)] leading-tight'}`}>
          {current.line}
        </p>
      </div>
      <button type="button" onClick={onSkip}
        className="pointer-events-auto min-h-11 cursor-pointer rounded bg-midnight/80 px-4 py-2 text-xs tracking-widest text-cloud/90 hover:text-electric">
        Skip
      </button>
    </div>
    {!reduced && !waiting && <div className="absolute inset-x-0 bottom-0 h-1 bg-white/10">
      <motion.div className="h-full bg-electric" initial={{ width: '0%' }}
        animate={{ width: '100%' }} transition={{ duration: OPENING_SECONDS, ease: 'linear' }}/>
    </div>}
  </motion.div>
}

import { useEffect, useState } from 'react'

/** Whether `active` has held for `delay` milliseconds: what is over in a moment needs no words. */
export const useLasting = (active: boolean, delay: number): boolean => {
  const [lasting, setLasting] = useState(false)

  useEffect(() => {
    if (!active) {
      setLasting(false)

      return
    }
    const timer = setTimeout(() => { setLasting(true) }, delay)

    return () => { clearTimeout(timer) }
  }, [active, delay])

  return active && lasting
}

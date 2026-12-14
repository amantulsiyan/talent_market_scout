import { useEffect, useState } from 'react'
import { health, warm } from '../api'

/** Check the API on page load and wake its database and OpenAI connection.
 *  `waking` turns on if the free-tier server hasn't answered in 3 s. */
export function useServer(onError: (message: string) => void) {
  const [waking, setWaking] = useState(false)
  useEffect(() => {
    const slow = setTimeout(() => setWaking(true), 3000)
    health()
      .then((h) => {
        warm()
        if (!h.ok) onError(`The server is missing configuration: ${h.missing.join(', ')}. Briefs will fail until it is set.`)
      })
      .catch(() => onError('Cannot reach the server. Check that the API is running, then reload the page.'))
      .finally(() => {
        clearTimeout(slow)
        setWaking(false)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per page load
  }, [])
  return waking
}

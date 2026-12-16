import { useEffect, useRef, useState } from 'react'

type Status = 'preparing' | 'ready' | 'unavailable'

// A registered worker alone does not establish offline readiness.
export function useOfflineStatus() {
  const [status, setStatus] = useState<Status>('preparing')
  const refreshRef = useRef<() => void>(() => {})
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) {
      setStatus('unavailable')
      return
    }
    const workers = navigator.serviceWorker
    let live = true
    let generation = 0
    let registration: ServiceWorkerRegistration | undefined
    const cleanups: (() => void)[] = []
    const probes = new Set<() => void>()
    function refresh() {
      const check = ++generation
      if (!live) return
      const controller = workers.controller
      if (!controller) {
        setStatus(registration?.installing || registration?.active || !registration ? 'preparing' : 'unavailable')
        return
      }
      const channel = new MessageChannel()
      let timer: ReturnType<typeof setTimeout>
      function finish(ready?: boolean) {
        clearTimeout(timer)
        channel.port1.close()
        probes.delete(finish)
        if (live && check === generation && ready !== undefined)
          setStatus(ready ? 'ready' : 'unavailable')
      }
      probes.add(finish)
      channel.port1.onmessage = (event) => finish(event.data?.ready === true)
      timer = setTimeout(() => finish(false), 8000)
      try {
        controller.postMessage({ type: 'filekit:offline-status' }, [channel.port2])
      } catch {
        channel.port2.close()
        finish(false)
      }
    }
    function watch(worker: ServiceWorker | null) {
      if (!worker) return
      const changed = () => refresh()
      worker.addEventListener('statechange', changed)
      cleanups.push(() => worker.removeEventListener('statechange', changed))
    }
    refreshRef.current = refresh
    workers.addEventListener('controllerchange', refresh)
    window.addEventListener('focus', refresh)
    void workers.register('./sw.js').then((reg) => {
      if (!live) return
      registration = reg
      const found = () => { watch(reg.installing); refresh() }
      reg.addEventListener('updatefound', found)
      cleanups.push(() => reg.removeEventListener('updatefound', found))
      watch(reg.installing)
      watch(reg.active)
      refresh()
    }).catch(() => { if (live) setStatus('unavailable') })
    return () => {
      live = false
      refreshRef.current = () => {}
      workers.removeEventListener('controllerchange', refresh)
      window.removeEventListener('focus', refresh)
      for (const dispose of cleanups) dispose()
      for (const finish of probes) finish()
    }
  }, [])
  return { status, refresh: () => refreshRef.current() }
}

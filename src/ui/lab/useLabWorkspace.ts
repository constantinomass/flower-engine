import { useCallback, useState } from 'react'
import { cloneLabConfiguration, type LabConfiguration } from '../../types/lab'

interface LabHistory {
  past: LabConfiguration[]
  present: LabConfiguration
  future: LabConfiguration[]
}

const HISTORY_LIMIT = 80

export function useLabWorkspace(initial: LabConfiguration) {
  const [history, setHistory] = useState<LabHistory>(() => ({ past: [], present: cloneLabConfiguration(initial), future: [] }))

  const commit = useCallback((configuration: LabConfiguration) => setHistory((current) => ({
    past: [...current.past, cloneLabConfiguration(current.present)].slice(-HISTORY_LIMIT),
    present: cloneLabConfiguration(configuration),
    future: [],
  })), [])

  const undo = useCallback(() => setHistory((current) => {
    const previous = current.past.at(-1)
    if (!previous) return current
    return { past: current.past.slice(0, -1), present: cloneLabConfiguration(previous), future: [cloneLabConfiguration(current.present), ...current.future].slice(0, HISTORY_LIMIT) }
  }), [])

  const redo = useCallback(() => setHistory((current) => {
    const next = current.future[0]
    if (!next) return current
    return { past: [...current.past, cloneLabConfiguration(current.present)].slice(-HISTORY_LIMIT), present: cloneLabConfiguration(next), future: current.future.slice(1) }
  }), [])

  const setAppearance = useCallback((appearance: LabConfiguration['appearance']) => setHistory((current) => ({
    past: [...current.past, cloneLabConfiguration(current.present)].slice(-HISTORY_LIMIT), present: { ...cloneLabConfiguration(current.present), appearance: { ...appearance } }, future: [],
  })), [])
  const setVisual = useCallback((visual: LabConfiguration['visual']) => setHistory((current) => ({
    past: [...current.past, cloneLabConfiguration(current.present)].slice(-HISTORY_LIMIT), present: { ...cloneLabConfiguration(current.present), visual: { ...visual } }, future: [],
  })), [])
  const setEnvironment = useCallback((environment: LabConfiguration['environment']) => setHistory((current) => ({
    past: [...current.past, cloneLabConfiguration(current.present)].slice(-HISTORY_LIMIT), present: { ...cloneLabConfiguration(current.present), environment: { ...environment, lighting: { ...environment.lighting } } }, future: [],
  })), [])

  return { configuration: history.present, commit, undo, redo, setAppearance, setVisual, setEnvironment, canUndo: history.past.length > 0, canRedo: history.future.length > 0 }
}

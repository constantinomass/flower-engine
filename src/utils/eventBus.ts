export type Unsubscribe = () => void

export class TypedEventBus<TEvents extends object> {
  private listeners = new Map<keyof TEvents, Set<(payload: never) => void>>()

  on<K extends keyof TEvents>(type: K, listener: (payload: TEvents[K]) => void): Unsubscribe {
    const set = this.listeners.get(type) ?? new Set()
    set.add(listener as (payload: never) => void)
    this.listeners.set(type, set)
    return () => set.delete(listener as (payload: never) => void)
  }

  emit<K extends keyof TEvents>(type: K, payload: TEvents[K]): void {
    this.listeners.get(type)?.forEach((listener) => listener(payload as never))
  }
}

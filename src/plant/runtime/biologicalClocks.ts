export type BiologicalClockName = 'micro' | 'meso' | 'macro' | 'lifetime'

export interface BiologicalClockTick {
  clock: BiologicalClockName
  elapsedSeconds: number
  deltaSeconds: number
}

export const biologicalClockIntervals: Record<BiologicalClockName, number> = {
  micro: 1 / 60,
  meso: 0.25,
  macro: 60,
  lifetime: 3600,
}

/** Pure scheduler state: orchestration decides what each clock is allowed to mutate. */
export class BiologicalClockScheduler {
  private elapsed: Record<BiologicalClockName, number> = { micro: 0, meso: 0, macro: 0, lifetime: 0 }

  advance(deltaSeconds: number): BiologicalClockTick[] {
    const ticks: BiologicalClockTick[] = []
    for (const clock of Object.keys(this.elapsed) as BiologicalClockName[]) {
      this.elapsed[clock] += Math.max(0, deltaSeconds)
      const interval = biologicalClockIntervals[clock]
      if (this.elapsed[clock] < interval) continue
      const elapsedSeconds = this.elapsed[clock]
      this.elapsed[clock] %= interval
      ticks.push({ clock, elapsedSeconds, deltaSeconds: interval })
    }
    return ticks
  }
}

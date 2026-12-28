// Simulated operators: they do the open step of an incident when its time has come, through the same checks as a
// person. Used for the stored past and for playing the hero story. A person may act first at any time, and a
// rejection hands the incident over to the people in the room.
import { MIN } from '../lib/time.mjs'

/** @param {object} world */
export function createAutopilot(world) {
  /** @type {{ inc: object, gap?: number, minutes?: number[] }[]} */
  let runs = []
  return {
    /** @param {object} inc @param {{ gap?: number, minutes?: number[] }} pace minutes between steps, or minutes after the start for each step */
    add(inc, pace) {
      inc.autoplay = true
      runs.push({ inc, ...pace })
    },
    step() {
      for (const { inc, gap, minutes } of runs) {
        const index = inc.steps.findIndex((s) => s.status === 'pending')
        if (!inc.autoplay || inc.status === 'developing' || index < 0) continue
        // Without a fixed schedule the next step waits for a while after the last entry on the timeline.
        const due = minutes ? inc.startedAt + minutes[index] * MIN : inc.timeline.at(-1).at + gap * MIN
        if (world.t < due) continue
        const step = inc.steps[index]
        world.engine.act(inc.id, { action: step.kind === 'approval' ? 'approve' : 'complete', role: step.role })
        step.auto = true
      }
      runs = runs.filter(({ inc }) => inc.autoplay && !['closed', 'rejected'].includes(inc.status))
    },
  }
}

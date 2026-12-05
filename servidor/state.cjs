'use strict';
function projectState(previous, sample, now) {
  if (!sample || !Number.isFinite(sample.busy) || !Number.isFinite(sample.idle)) {
    return { ...previous, state: 'offline', checkedAt: now };
  }
  const state = sample.busy > sample.idle ? 'busy' : sample.idle ? 'idle' : 'waiting';
  const completion = state === 'idle' && previous.lastIdle != null && sample.idle > previous.lastIdle && sample.busy >= previous.lastIdle && sample.busy > 0 ? sample.idle : previous.completion;
  return { ...previous, state, completion, checkedAt: now, lastIdle: Math.max(previous.lastIdle ?? 0, sample.idle) };
}
module.exports = { projectState };
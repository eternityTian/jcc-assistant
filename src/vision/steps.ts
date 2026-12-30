// The phone gives each JS turn 500 ms, including any chained promises.
// Use a real timer to return control to the host between short batches.
// Tests and offline calibration consume exactly the same steps synchronously.
export function complete<T>(steps:Generator<void,T>) {
  let step=steps.next()
  while (!step.done) step=steps.next()
  return step.value
}

export async function onPhone<T>(steps:Generator<void,T>,current:()=>boolean=()=>true) {
  let time=Date.now()
  for (;;) {
    if (!current()) throw Error('CANCELLED')
    const step=steps.next()
    if (step.done) return step.value
    if (Date.now()-time<28) continue
    await new Promise<void>(resolve=>setTimeout(resolve,0))
    time=Date.now()
  }
}

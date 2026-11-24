const CAPACITY = 60

/** Rolling mean of the last 60 frame times. Both getters return 0 before any sample. */
export class FrameStats {
  private readonly samples = new Float64Array(CAPACITY)
  private count = 0
  private next = 0
  private sum = 0

  push(frameMs: number): void {
    if (this.count === CAPACITY) this.sum -= this.samples[this.next]!
    else this.count++
    this.samples[this.next] = frameMs
    this.sum += frameMs
    this.next = (this.next + 1) % CAPACITY
  }

  get frameMs(): number {
    return this.count === 0 ? 0 : this.sum / this.count
  }

  get fps(): number {
    const ms = this.frameMs
    return ms === 0 ? 0 : 1000 / ms
  }
}

export class BuildQueue {
  private tail: Promise<void> = Promise.resolve();
  private waiting = 0;
  private readonly onError: (label: string, error: unknown) => void;

  constructor(onError: (label: string, error: unknown) => void) {
    this.onError = onError;
  }

  get size(): number {
    return this.waiting;
  }

  enqueue(label: string, job: () => Promise<void>): void {
    this.waiting += 1;
    this.tail = this.tail
      .then(job)
      .catch((error: unknown) => this.onError(label, error))
      .finally(() => {
        this.waiting -= 1;
      });
  }

  idle(): Promise<void> {
    return this.tail;
  }
}

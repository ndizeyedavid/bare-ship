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

  run<T>(job: () => Promise<T>): Promise<T> {
    this.waiting += 1;
    const result = this.tail.then(job);
    this.tail = result
      .then(
        () => undefined,
        () => undefined,
      )
      .finally(() => {
        this.waiting -= 1;
      });
    return result;
  }

  enqueue(label: string, job: () => Promise<void>): void {
    this.run(job).catch((error: unknown) => this.onError(label, error));
  }

  idle(): Promise<void> {
    return this.tail;
  }
}

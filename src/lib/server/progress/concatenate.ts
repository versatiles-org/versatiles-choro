import { Progress } from './types.js';

type Cleanup = () => void | Promise<void>;

export class ConcatenatedProgress extends Progress {
	private todos: (() => Progress | Promise<Progress>)[];
	private currentProgress: null | Progress = null;
	private cleanup: Cleanup | null;

	/**
	 * Runs the progresses one after another. The first one that fails ends the chain as
	 * failed, and the rest don't run.
	 *
	 * @param cleanup - Runs once at the end, whether the chain succeeds, fails or is aborted
	 */
	constructor(progresses: (() => Progress | Promise<Progress>)[], cleanup?: Cleanup) {
		super();
		this.todos = progresses;
		this.cleanup = cleanup ?? null;
		this.runNext();
	}

	private async runNext() {
		if (this.todos.length === 0) {
			await this.runCleanup();
			this.setComplete();
			return;
		}
		const nextTodo = this.todos.shift()!;
		let current: Progress;
		try {
			current = await nextTodo();
		} catch (error) {
			return this.failWith(error);
		}
		this.currentProgress = current;
		current.onProgress((progress) => {
			this.setProgress(progress);
		});
		current.onMessage((message, isError) => {
			this.setMessage(message, isError);
		});
		current.onComplete(() => {
			if (current.hasFailed()) {
				this.failWith(current.getLastMessage());
			} else {
				this.runNext();
			}
		});
	}

	private async failWith(error: unknown) {
		this.todos = [];
		await this.runCleanup();
		this.fail(error);
	}

	private async runCleanup() {
		const cleanup = this.cleanup;
		this.cleanup = null;
		// A failed cleanup must not end the chain differently, nor reject unhandled
		await Promise.resolve()
			.then(() => cleanup?.())
			.catch(() => undefined);
	}

	aborting(): void {
		this.currentProgress?.abort();
		this.todos = [];
		void this.runCleanup();
	}
}

import { logProgress } from './log';

type ProgressCb = (progress: number) => void;
type MessageCb = (message: string, isError: boolean) => void;
type CompleteCb = () => void;

/**
 * Returns the message of a thrown value, without the error's class name.
 */
export function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

export abstract class Progress {
	protected progress: number = 0;
	protected message: string = '';
	protected isError: boolean = false;
	protected failed: boolean = false;
	protected onProgressCb: null | ProgressCb = null;
	protected onMessageCb: null | MessageCb = null;
	protected onCompleteCbs: CompleteCb[] = [];

	constructor(message?: string, progress?: number) {
		this.setMessage(message ?? '');
		this.setProgress(progress ?? 0);
	}

	setProgress(progress: number) {
		progress = Math.round(progress);
		if (progress === this.progress) return;
		this.progress = progress;
		if (this.onProgressCb) this.onProgressCb(progress);
	}

	setMessage(message: string, isError: boolean = false) {
		if (message === this.message && isError === this.isError) return;
		this.message = message;
		this.isError = this.isError || isError;
		if (this.onMessageCb) this.onMessageCb(message, this.isError);
	}

	hasError(): boolean {
		return this.isError;
	}

	/**
	 * Ends this progress as failed, with the error as its last message.
	 *
	 * A failure is not the same as an error message: tools such as tippecanoe report normal
	 * progress on stderr, which marks messages as errors without anything having failed.
	 */
	fail(error: unknown) {
		this.failed = true;
		this.setMessage(errorMessage(error), true);
		this.setComplete();
	}

	hasFailed(): boolean {
		return this.failed;
	}

	getLastMessage(): string {
		return this.message;
	}

	setComplete() {
		this.setProgress(100);
		for (const cb of this.onCompleteCbs) {
			cb();
		}
	}

	onProgress(cb: ProgressCb): void {
		this.onProgressCb = cb;
		cb(this.progress);
	}

	onMessage(cb: MessageCb): void {
		this.onMessageCb = cb;
		cb(this.message, this.isError);
	}

	onComplete(cb: CompleteCb): void {
		this.onCompleteCbs.push(cb);
		// If already complete, call the callback immediately
		if (this.progress === 100) {
			cb();
		}
	}

	abstract aborting(): void;
	abort(): void {
		this.aborting();
		this.setComplete();
	}

	done(): Promise<void> {
		return new Promise<void>((resolve) => {
			this.onComplete(() => resolve());
		});
	}

	log(): Promise<void> {
		return logProgress(this);
	}
}

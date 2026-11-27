<script lang="ts" generics="T extends ApiRoute">
	import { ProgressStatus, type ApiRoute, type ApiRequestType } from '#lib/api/schemas/index.js';
	import Dialog from './Dialog.svelte';
	import * as v from 'valibot';

	let {
		url,
		title = 'Progress',
		params,
		onComplete
	}: {
		url: T;
		title?: string;
		params?: ApiRequestType<T>;
		onComplete?: () => void;
	} = $props();

	let percentage = $state(0);
	let message = $state('');
	let visible = $state(true);
	let failed = $state(false);
	let controller: AbortController;

	// A failed run stays open, so its error can be read, until the user closes it
	function showError(error: string) {
		message = `Error: ${error}`;
		failed = true;
	}

	function close() {
		visible = false;
		onComplete?.();
	}

	// Legitimate side effect: network request for progress streaming
	$effect(() => {
		controller = new AbortController();

		async function fetchProgress() {
			try {
				const decoder = new TextDecoder();
				let buffer = '';

				const response = await fetch(url, {
					method: 'POST',
					body: JSON.stringify(params),
					headers: { 'Content-Type': 'application/json' },
					signal: controller.signal
				});

				if (!response.ok || !response.body) {
					throw new Error(`HTTP error! status: ${response.status}`);
				}

				const reader = response.body.getReader();

				while (true) {
					const { done, value } = await reader.read();
					if (done) break;

					buffer += decoder.decode(value, { stream: true });

					let idx;
					while ((idx = buffer.indexOf('\n')) !== -1) {
						const line = buffer.slice(0, idx).trim();
						buffer = buffer.slice(idx + 1);
						if (!line) continue;

						const evt = v.parse(ProgressStatus, JSON.parse(line));
						switch (evt.event) {
							case 'progress':
								percentage = Number(evt.progress);
								break;
							case 'message':
								message = String(evt.message);
								break;
							case 'done':
								visible = false;
								onComplete?.();
								break;
							case 'error':
								showError(evt.error);
								break;
						}
					}
				}
			} catch (error) {
				// Ignore AbortError - it's expected when component unmounts or user aborts
				if (error instanceof Error && error.name !== 'AbortError') {
					showError(error.message);
				}
			}
		}

		fetchProgress();

		// Cleanup function: abort fetch when component unmounts or effect re-runs
		return () => {
			controller.abort();
		};
	});
</script>

<Dialog {title} bind:showModal={visible} width="400px" onClose={() => failed && onComplete?.()}>
	{#if message}
		<div class="progress-message" class:failed role={failed ? 'alert' : undefined}>{message}</div>
	{/if}
	{#if failed}
		<button class="button button-secondary" onclick={close}>Close</button>
	{:else}
		<div class="progress-container" class:invisible={!visible}>
			<div class="progress-bar" style="width: {percentage}%;"></div>
			<div class="progress-text">
				<span class="progress-percentage">{percentage.toFixed(0)}%</span>
			</div>
		</div>
		<button class="button button-secondary" onclick={() => controller.abort()}>Abort</button>
	{/if}
</Dialog>

<style>
	.progress-message {
		width: 100%;
		margin-bottom: 4px;
		font-size: 14px;
		color: var(--color-text-primary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.progress-message.failed {
		white-space: normal;
		color: var(--color-danger-600);
	}

	.progress-container {
		position: relative;
		width: 100%;
		height: 24px;
		background-color: var(--color-progress-bg);
		border-radius: var(--radius-lg);
		overflow: hidden;
		transition: opacity 0.5s ease-out;
	}

	.progress-bar {
		height: 100%;
		background-color: var(--color-progress-fill);
		transition: width 0.2s ease-in-out;
	}

	.progress-text {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		font-size: 14px;
		color: var(--color-progress-text);
		text-shadow: 1px 1px 2px var(--color-backdrop);
		pointer-events: none;
	}

	.invisible {
		opacity: 0;
		pointer-events: none;
	}
</style>

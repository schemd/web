/** Use the compiler's own topology and canonical names, including aliases and named nets. */
export function inspectDrawing(
	host: HTMLElement,
	state: { svg: string; changed: readonly string[]; enabled: boolean }
) {
	host.classList.add('inspectable');
	const tip = document.createElement('output');
	tip.className = 'drawing-readout';
	tip.hidden = true;
	document.body.appendChild(tip);
	let active = '';
	const hide = () => {
		tip.hidden = true;
	};
	const mark = (id: string) => {
		active = id;
		for (const wire of host.querySelectorAll<SVGElement>('[data-net-id]'))
			wire.classList.toggle('probed', !!id && wire.dataset.netId === id);
	};
	function show(event: Event) {
		const target = event.target;
		if (!(target instanceof Element)) return;
		const node = target.closest<SVGElement>('[data-node-id]');
		const pin = target.closest<SVGElement>('[data-port-id]');
		const wire = target.closest<SVGElement>('[data-net-id]');
		const anchor = pin ?? node ?? wire;
		if (!anchor || !state.enabled || !host.contains(anchor)) {
			hide();
			return;
		}
		const meta = node?.getAttribute('aria-label') ?? '';
		tip.textContent = pin
			? pin.dataset.parentNode + '.' + pin.dataset.portId + ' · ' + meta
			: node
				? meta
				: wire?.dataset.wireSource + ' → ' + wire?.dataset.wireTarget;
		const box = anchor.getBoundingClientRect();
		tip.hidden = false;
		tip.style.left =
			Math.max(
				8,
				Math.min(innerWidth - tip.offsetWidth - 8, box.left + box.width / 2 - tip.offsetWidth / 2)
			) + 'px';
		tip.style.top =
			(box.top > tip.offsetHeight + 14 ? box.top - tip.offsetHeight - 8 : box.bottom + 8) + 'px';
	}
	function activate(event: MouseEvent | KeyboardEvent) {
		if (!state.enabled || !(event.target instanceof Element)) return;
		const id = event.target.closest<SVGElement>('[data-net-id]')?.dataset.netId ?? '';
		if (event instanceof KeyboardEvent) {
			if (event.key === 'Escape') {
				hide();
				mark('');
				return;
			}
			if (!id || !['Enter', ' '].includes(event.key)) return;
			event.preventDefault();
		}
		mark(id === active ? '' : id);
	}
	function update(next: typeof state) {
		if (next.svg !== state.svg || !next.enabled) {
			hide();
			mark('');
		}
		state = next;
		// Svelte updates the SVG and action parameters in the same render.
		queueMicrotask(() => {
			for (const node of host.querySelectorAll<SVGElement>(
				state.changed.length ? '[data-node-id]' : '.polarity-change'
			))
				node.classList.toggle('polarity-change', state.changed.includes(node.dataset.nodeId!));
		});
	}
	update(state);
	const controller = new AbortController();
	const options = { signal: controller.signal };
	host.addEventListener('pointerover', show, options);
	host.addEventListener('focusin', show, options);
	host.addEventListener('pointerleave', hide, options);
	host.addEventListener('focusout', hide, options);
	host.addEventListener('click', activate, options);
	host.addEventListener('keydown', activate, options);
	window.addEventListener('scroll', hide, { ...options, capture: true });
	return {
		update,
		destroy() {
			host.classList.remove('inspectable');
			controller.abort();
			tip.remove();
		}
	};
}

export class TooltipManager {
    constructor(private bga: Bga) { }

    private tooltips = new Map<HTMLElement, AbortController>();

    public setup(): void { }

    public remove(elem: HTMLElement) {
        const ac = this.tooltips.get(elem);
        if (ac) {
            this.tooltips.delete(elem);
            ac.abort();
        }
    }

    public add(elem: HTMLElement, content: HTMLElement | (() => (HTMLElement))) {
        if (! elem.id) {
            console.error("Cannot add tooltip to element with no id", elem);
            return;
        }
        var tooltip: any;
        let id = elem.id;
        if (content instanceof HTMLElement) {
            this.bga.gameui.addTooltipHtml(id, content.outerHTML);
            tooltip = (this.bga.gameui as any).tooltips[id];
        } else {
            this.bga.gameui.addTooltipHtml(id, "placeholder");
            tooltip = (this.bga.gameui as any).tooltips[id];
            tooltip.getContent = () => content().outerHTML;
        }
        tooltip.removeTarget(id);

        let timeoutId: null | number = null;
        const abortController = new AbortController();
        elem.addEventListener(
            'pointerenter',
            (e) => {
                timeoutId = setTimeout(() => { timeoutId = null; tooltip.open(id) }, 300);
            },
            { signal: abortController.signal }
        );
        elem.addEventListener(
            'pointerleave',
            (e) => {
                if (timeoutId == null) {
                    tooltip.close();
                } else {
                    clearTimeout(timeoutId);
                }
            },
            { signal: abortController.signal }
        );
        this.tooltips.set(elem, abortController);
    }
}
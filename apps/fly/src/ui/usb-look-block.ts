// The Controls screen's DJI part (lane center-throttle stage 2, lane rc2, docs/wip/connect.md "The flow",
// docs/wip/rc2-setup.md). Chrome's USB chooser for DJI's vendor id, then what the device offers in plain words. The two
// connect buttons (ui/radio.ts) call pickDji(): a controller with DJI's stick channel goes to `open` at once (the screen
// opens it, or shows what is missing: ui/rc-setup-panel.ts); anything else is shown here. The details block ("My
// controller is not in the list") keeps the look and "Send this list" for support.
import { h, clear } from './dom';
import { locale, t } from '../i18n';
import './usb-look-block.css';
import { chooseDji, reportText, routeOf, usbApi } from '../devices/usb-look';
import type { UsbLook } from '../devices/usb-look';
import { hasStickChannel } from '../devices/dji-rc2-source';
import type { UsbDeviceLike } from '../devices/dji-rc2-source';

/** The goggles page of this site (apps/site GOGGLES_PAGE) in the page's language. */
export const gogglesPage = (lang: string): string => `/${lang}/dji-goggles/`;

/** pickDji's outcome: 'none' nothing chosen, 'noapi' no WebUSB here, 'gesture' the browser wants a fresh press, 'shown' a look for the report, 'opening' a controller handed to `open` */
export type PickResult = 'none' | 'noapi' | 'gesture' | 'shown' | 'opening' | 'failed';

export interface UsbLookBlock {
    el: HTMLElement;
    /** the last device looked at (tests, the report) */
    readonly seen: UsbLook | null;
    /** the chooser for DJI controllers (see the header) */
    pickDji(afterChooser?: boolean): Promise<PickResult>;
}

/**
 * `send`: open the report form with this text; left out, there is no send action (the check screen of a test mode).
 * `open`: connect a controller with DJI's stick channel; left out, no fly action. `more`: lines for the report about the
 * last try to connect (devices/dji-connect.ts DjiSteps).
 */
export function usbLookBlock(send?: (text: string) => void, open?: (d: UsbDeviceLike, l: UsbLook) => void, more?: () => string[]): UsbLookBlock {
    let seen: UsbLook | null = null;
    const out = h('div', { class: 'usb-look-out', role: 'status', 'aria-live': 'polite', 'data-testid': 'usb-look-out' });
    const el = h('details', { class: 'usb-look', 'data-testid': 'usb-look' },
        h('summary', {}, t('usb.title')),
        h('p', { class: 'muted small' }, t('usb.why')),
        h('button', { type: 'button', class: 'btn', 'data-action': 'usb-look', onclick: () => void look() }, t('usb.look')),
        out);
    const report = (l: UsbLook): string => reportText(l, (k, p) => t(k, p), more?.() ?? []);
    const show = (l: UsbLook, dev: UsbDeviceLike | null): void => {
        clear(out);
        out.append(h('p', {}, t('usb.found', { name: l.name || l.id })));
        if (l.untested) out.append(h('p', { 'data-testid': 'usb-untested' }, t('usb.untested', { name: l.name || l.id })));
        const list = h('ul', { class: 'usb-look-parts', 'data-testid': 'usb-look-parts' });
        for (const p of l.parts) list.append(h('li', { 'data-part': p }, t(`usb.part.${p}`)));
        if (!l.parts.length) list.append(h('li', { 'data-part': 'none' }, t('usb.part.none')));
        out.append(list, h('p', { 'data-testid': 'usb-look-verdict', 'data-verdict': l.verdict }, t(`usb.verdict.${l.verdict}`)));
        if (open && l.verdict === 'rc2' && dev && hasStickChannel(dev)) {
            out.append(h('button', { type: 'button', class: 'btn primary', 'data-action': 'usb-rc2-fly', onclick: () => open(dev, l) }, t('usb.rc2.fly')));
        }
        if (l.verdict === 'goggles') {
            // goggles are not a controller: the way on is the controller itself and Shramko Goggles Link (the site's goggles page)
            out.append(h('p', {}, t('usb.goggles.see'), ' ',
                h('a', { class: 'btn usb-goggles-link', href: gogglesPage(locale), target: '_blank', rel: 'noopener', 'data-testid': 'usb-goggles-link' }, t('usb.goggles.link'))));
            // the report stays reachable as a small second link: nothing is missing from a list
            if (send) out.append(h('p', {}, h('button', { type: 'button', class: 'usb-small-link', 'data-action': 'usb-goggles-send',
                onclick: () => send(report(l)) }, t('usb.goggles.send'))));
        } else if (send) {
            out.append(h('button', { type: 'button', class: 'btn', 'data-action': 'usb-look-send',
                onclick: () => send(report(l)) }, t('usb.send')));
        }
    };
    const choose = async (afterChooser: boolean): Promise<{ look: UsbLook; device: UsbDeviceLike } | PickResult> => {
        const api = usbApi<UsbDeviceLike>();
        clear(out);
        if (!api) { out.append(h('p', {}, t('usb.noApi'))); return 'noapi'; }
        try {
            const r = await chooseDji(api);
            if (!r) { out.append(h('p', {}, t('usb.nothingChosen'))); return 'none'; }
            seen = r.look;
            return r;
        } catch (e) {
            // after the HID chooser, Chrome may want a fresh press before its USB chooser: the caller asks for one more
            if (afterChooser && (e as { name?: string })?.name === 'SecurityError') return 'gesture';
            out.append(h('p', {}, t('usb.failed')));
            return 'failed';
        }
    };
    const look = async (): Promise<void> => {
        const r = await choose(false);
        if (typeof r !== 'string') show(r.look, r.device);
    };
    const pickDji = async (afterChooser = false): Promise<PickResult> => {
        const r = await choose(afterChooser);
        if (typeof r === 'string') {
            if (r === 'failed') el.setAttribute('open', '');
            return r;
        }
        if (open && routeOf(r.look) === 'rc2usb' && hasStickChannel(r.device)) {
            open(r.device, r.look);
            return 'opening';
        }
        show(r.look, r.device);
        el.setAttribute('open', '');
        // what the pilot must read next is brought into view (review CN-5: it was below the fold)
        (el as unknown as { scrollIntoView?: (o: ScrollIntoViewOptions) => void }).scrollIntoView?.({ block: 'start', behavior: 'smooth' });
        return 'shown';
    };
    return { el, get seen() { return seen; }, pickDji };
}

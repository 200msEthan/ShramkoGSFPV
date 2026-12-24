// The Controls screen while a DJI controller with a screen is not open yet (docs/wip/rc2-setup.md): what is missing, one
// thing to do, and a line that says what the page sees now. The page goes on by itself (devices/dji-connect.ts
// DjiWatch), so there is no button here that could only fail again. By what is wrong:
//   setup    Windows, the channel refused: the one-time setup, its download button and three steps
//   taken    the same in a browser this controller has flown in: a DJI program or another tab may have it (close that), or the setup is
//            missing on this computer: the page cannot tell, so it says both, with the setup as a button. Who comes here without a DJI
//            program: the people of the old helper (DJI's driver is on the channel), and who pressed Undo in the setup program
//   rights   Linux, refused: the udev rule as one line to paste
//   busy     another system, refused: close what holds the controller; "Try again" looks at once
//   silent   the channel is open, no sticks: switch it on
//   differs  it answers in a layout the page does not read: send the list
import './rc-setup-panel.css';
import { h } from './dom';
import { t } from '../i18n';
import type { DjiState } from '../devices/dji-connect';
import { RC_SETUP, setupFacts, udevLine } from '../devices/rc-setup';
import type { SystemName } from '../devices/rc-setup';

/**
 * The help line (Windows' blue window about a new program, which most pilots meet) comes with the press on the download;
 * without a press, after this long on the setup.
 */
export const HELP_AFTER_MS = 120_000;
/** a controller gone this long: the pilot may choose it anew (Chrome forgets a controller without a serial number; estimate) */
export const PICK_AFTER_MS = 5000;

export type SetupKind = 'setup' | 'taken' | 'rights' | 'busy' | 'silent' | 'differs';

export interface SetupPanelOptions {
    /** the controller's name as the page shows it (no serial number) */
    name: string;
    product: number;
    system: SystemName;
    /** this browser has a saved setup of it: it flew here, with the setup program or with the old helper program */
    known?: boolean;
    /** the screen's Close button */
    close: HTMLElement;
    /** look now */
    again: () => void;
    /** Chrome's chooser once more: the controller is no longer known to this site */
    pick: () => void;
    /** the other ways to fly */
    back: () => void;
    /** the report form with what the page saw; absent: no send action */
    send?: () => void;
    /** the lines that report carries about the controller, shown where the pilot is asked to send them */
    list?: () => string[];
    /** the old helper program: Chrome may ask now (offered after mayAsk()) */
    helper?: () => void;
    helpAfterMs?: number;
    pickAfterMs?: number;
}

export interface SetupPanel {
    el: HTMLElement;
    readonly kind: SetupKind;
    /** `error`: the browser's name for the refusal (DjiWatch) */
    show(s: DjiState, error?: string | null): void;
    /** Chrome would ask before the old helper program can be reached: offer it */
    mayAsk(): void;
    /** Chrome asks now; false: that is over */
    asking(on: boolean): void;
    /** the big button (focus) */
    main(): HTMLElement | null;
    stop(): void;
}

/** What to show for a state; the one before stays while the controller is away or being opened. `taken`: it was set up here before. */
export function setupKind(s: DjiState, system: SystemName, before: SetupKind | null, taken = false): SetupKind {
    if (s === 'silent' || s === 'differs') return s;
    if (s === 'refused') return system === 'windows' ? (taken ? 'taken' : 'setup') : system === 'linux' ? 'rights' : 'busy';
    return before ?? 'silent';
}

const TITLE: Record<SetupKind, string> = { setup: 'usb.setup.title', taken: 'usb.setup.busyTitle', rights: 'usb.setup.title', busy: 'usb.setup.busyTitle', silent: 'usb.setup.silentTitle', differs: 'usb.setup.differsTitle' };

export function rcSetupPanel(o: SetupPanelOptions): SetupPanel {
    let kind: SetupKind | null = null;
    let goneAt = NaN;
    let big: HTMLElement | null = null;
    const title = h('h1', { id: 'radio-title', tabindex: -1 });
    const lead = h('p', { class: 'rc-setup-lead' });
    // DJI Assistant 2 leaves DJIService.exe running when its window is closed, and that can keep the controller
    const hidden = h('p', { class: 'rc-setup-other', hidden: true, 'data-testid': 'rc-setup-hidden' }, t('usb.rc2.hidden'));
    const main = h('div', { class: 'rc-setup-main' });
    const sayText = h('span', { 'data-testid': 'rc-setup-say' });
    const say = h('p', { class: 'rc-setup-say', role: 'status', 'aria-live': 'polite' }, h('span', { class: 'rc-setup-dot', 'aria-hidden': 'true' }), sayText);
    const help = h('p', { class: 'rc-setup-help', role: 'status', hidden: true, 'data-testid': 'rc-setup-help' });
    // the setup was done and the channel is still refused: another tab or program has it. The page cannot tell the two apart
    const other = h('p', { class: 'rc-setup-other', hidden: true, 'data-testid': 'rc-setup-other' }, t('usb.setup.other'));
    const honest = h('p', { class: 'muted small rc-setup-honest', hidden: true }, t('usb.setup.honest'));
    const pick = h('button', { type: 'button', class: 'btn', hidden: true, 'data-action': 'rc-setup-pick', onclick: () => o.pick() }, t('usb.setup.pick'));
    const tell = o.send ? h('button', { type: 'button', class: 'rc-setup-link', hidden: true, 'data-action': 'rc-setup-tell', onclick: () => o.send?.() }, t('usb.setup.tell')) : null;
    // he says that nothing has it: the setup after all (undone, another Windows, the old helper's people)
    let anew = false;
    const setUp = (): void => { anew = true; build('setup'); big?.focus({ preventScroll: true }); };
    const helperSay = h('p', { class: 'small rc-setup-other', role: 'status', hidden: true, 'data-testid': 'rc-setup-helper-say' });
    const helper = h('button', { type: 'button', class: 'rc-setup-link', hidden: true, 'data-action': 'rc-setup-helper', onclick: () => { helper.hidden = true; o.helper?.(); } }, t('usb.setup.helper'));
    const back = h('button', { type: 'button', class: 'rc-setup-link', 'data-action': 'rc-setup-back', onclick: () => o.back() }, t('usb.setup.back'));
    const el = h('div', { class: 'rc-setup', 'data-testid': 'rc-setup' },
        h('div', { class: 'radio-head' }, title, o.close),
        lead, hidden, main, say, help, other, honest, helperSay,
        h('div', { class: 'rc-setup-foot' }, pick, helper, tell, back));
    // started when the setup is shown: a pilot who only switches the controller on needs no word about a download
    let helpTimer: ReturnType<typeof setTimeout> | undefined;
    const helpNow = (): void => { help.textContent = t('usb.setup.help'); help.hidden = other.hidden = kind !== 'setup'; };

    const steps = (keys: string[]): HTMLElement => h('ol', { class: 'rc-setup-steps', 'data-testid': 'rc-setup-steps' }, ...keys.map((k) => h('li', {}, h('span', {}, t(k)))));

    const build = (k: SetupKind): void => {
        kind = k;
        el.setAttribute('data-kind', k);
        title.textContent = t(TITLE[k], { name: o.name });
        lead.textContent = k === 'silent' ? '' : t(`usb.setup.lead.${k}`);
        lead.hidden = k === 'silent';
        hidden.hidden = k !== 'taken';
        big = null;
        const parts: HTMLElement[] = [];
        if (k === 'setup') {
            // a new tab: if the file could not be had, this page and the picked controller stay as they are
            big = h('a', { class: 'btn primary big rc-setup-go', href: RC_SETUP.url, target: '_blank', rel: 'noopener', 'data-action': 'rc-setup-get', onclick: helpNow }, t('usb.setup.get'));
            parts.push(h('div', { class: 'rc-setup-get' }, big, h('p', { class: 'muted small', 'data-testid': 'rc-setup-file', title: RC_SETUP.sha256 ? `SHA-256 ${RC_SETUP.sha256}` : undefined }, `${RC_SETUP.file}, ${setupFacts()}`)),
                steps(['usb.setup.step1', 'usb.setup.step2', 'usb.setup.step3']));
            helpTimer ??= setTimeout(helpNow, o.helpAfterMs ?? HELP_AFTER_MS);
        } else if (k === 'taken') {
            parts.push(h('div', { class: 'rc-setup-get', 'data-testid': 'rc-setup-none' }, h('p', {}, t('usb.setup.none')),
                h('button', { type: 'button', class: 'btn', 'data-action': 'rc-setup-anew', onclick: setUp }, t('usb.setup.anew'))));
        } else if (k === 'rights') {
            const line = udevLine(o.product);
            const copied = h('span', { class: 'muted small', role: 'status' });
            big = h('button', { type: 'button', class: 'btn primary big', 'data-action': 'rc-setup-copy', onclick: () => {
                void navigator.clipboard?.writeText(line).then(() => { copied.textContent = t('usb.setup.copied'); }, () => undefined);
            } }, t('usb.setup.copy'));
            parts.push(h('div', { class: 'rc-setup-get' }, h('code', { class: 'rc-setup-code', 'data-testid': 'rc-setup-rule' }, line), big, copied), steps(['usb.setup.linux1', 'usb.setup.linux2', 'usb.setup.step3']));
        } else if (k === 'busy') {
            big = h('button', { type: 'button', class: 'btn primary big', 'data-action': 'rc-setup-again', onclick: () => o.again() }, t('usb.setup.again'));
            parts.push(big);
        } else if (k === 'differs' && o.send) {
            big = h('button', { type: 'button', class: 'btn primary big', 'data-action': 'usb-look-send', onclick: () => o.send?.() }, t('usb.send'));
            parts.push(h('div', { class: 'rc-setup-get rc-setup-list' }, h('code', { class: 'rc-setup-code', 'data-testid': 'rc-setup-list' }, (o.list?.() ?? []).join('\n')), big));
        }
        main.replaceChildren(...parts);
        main.hidden = parts.length === 0;
        help.hidden = k !== 'setup' || !help.textContent;
        other.hidden = help.hidden && !(k === 'setup' && o.known);
        honest.hidden = k !== 'setup';
        if (tell) tell.hidden = k === 'differs'; // there the list has its own button
    };

    return {
        el,
        get kind() { return kind ?? 'silent'; },
        show(s, error = null) {
            // a claim without an answer: the channel has no driver at all, so no DJI program has it
            const k = setupKind(s, o.system, kind, !!o.known && !anew && error !== 'NoAnswer');
            if (k !== kind) build(k);
            el.setAttribute('data-state', s);
            if (s !== 'absent') goneAt = NaN;
            else if (Number.isNaN(goneAt)) goneAt = performance.now();
            pick.hidden = !(performance.now() - goneAt >= (o.pickAfterMs ?? PICK_AFTER_MS));
            const text = t(s === 'absent' && !pick.hidden ? 'usb.setup.say.absentPick' : s === 'refused' ? `usb.setup.say.${k === 'taken' ? 'busy' : k}` : s === 'differs' ? 'usb.setup.say.differs' : s === 'silent' ? 'usb.rc2.silent' : `usb.setup.say.${s}`);
            // the same words again would make a screen reader repeat them once a second
            if (sayText.textContent !== text) sayText.textContent = text;
        },
        mayAsk() { helper.hidden = false; },
        asking(on) {
            helperSay.hidden = !on;
            helperSay.textContent = on ? t('usb.rc2.bridgeAsk') : '';
        },
        main: () => big,
        stop: () => clearTimeout(helpTimer)
    };
}

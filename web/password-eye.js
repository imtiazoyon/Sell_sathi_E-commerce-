"use strict";
// A single native button per password field; default masked, no credentials are copied.
(() => {
    const eye = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="password-eye-slash" d="M3 3l18 18"/></svg>';
    const bn = document.documentElement.lang.toLowerCase().startsWith('bn');
    const labelFor = (shown) => bn ? (shown ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন') : (shown ? 'Hide password' : 'Show password');
    function paint(field, input) {
        const shown = input.type === 'text';
        const button = field.querySelector('.password-eye');
        if (!button)
            return;
        button.setAttribute('aria-pressed', String(shown));
        button.setAttribute('aria-label', labelFor(shown));
        button.title = labelFor(shown);
    }
    function mask(input) { if (input.type === 'text')
        input.type = 'password'; }
    function decorate(input) {
        if (input.closest('.password-eye-field'))
            return;
        const label = input.closest('label');
        if (!label)
            return;
        const field = document.createElement('div');
        field.className = 'password-eye-field';
        label.before(field);
        field.append(label);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'password-eye';
        button.innerHTML = eye;
        field.append(button);
        field.hidden = label.hidden;
        paint(field, input);
        button.addEventListener('click', e => {
            e.preventDefault();
            e.stopPropagation();
            if (input.disabled)
                return;
            const start = input.selectionStart, end = input.selectionEnd;
            input.type = input.type === 'password' ? 'text' : 'password';
            if (start !== null && end !== null)
                input.setSelectionRange(start, end);
            paint(field, input);
        });
    }
    function update() {
        document.querySelectorAll('input[type=password]').forEach(decorate);
        document.querySelectorAll('.password-eye-field').forEach(field => {
            const label = field.querySelector('label'), input = field.querySelector('input');
            if (!label || !input)
                return;
            if (field.hidden !== label.hidden)
                field.hidden = label.hidden;
            if (label.hidden || input.closest('[hidden]'))
                mask(input);
            paint(field, input);
        });
    }
    document.addEventListener('reset', e => { if (e.target instanceof HTMLFormElement)
        e.target.querySelectorAll('.password-eye-field input').forEach(mask); }, true);
    document.addEventListener('submit', e => { if (e.target instanceof HTMLFormElement)
        e.target.querySelectorAll('.password-eye-field input').forEach(mask); }, true);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden)
            document.querySelectorAll('.password-eye-field input').forEach(mask);
    });
    window.addEventListener('pagehide', () => document.querySelectorAll('.password-eye-field input').forEach(mask));
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'type'] });
    update();
})();

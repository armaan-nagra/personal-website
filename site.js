/* armaann.com

   Theme: light for everyone by default. Clicking the eyes switches to dark and
          remembers it; clicking again goes back to light.
   Eyes:  a nod to the $50 eye-tracking headset. They watch the pointer (or whatever
          the keyboard has focused), blink now and then, and blink to switch the lights.

   Loaded in <head> without defer so a remembered theme is applied before first paint. */
(function () {
    'use strict';

    var root = document.documentElement;
    var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function theme() {
        return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    }

    // The stylesheet is light unless <html data-theme="dark">
    function applyTheme(next) {
        if (next === 'dark') root.setAttribute('data-theme', 'dark');
        else root.removeAttribute('data-theme');

        // Tells the browser which blank canvas to show before the stylesheet arrives
        var scheme = document.querySelector('meta[name="color-scheme"]');
        if (scheme) scheme.setAttribute('content', next);
    }

    function rememberTheme(next) {
        try {
            if (next === 'dark') localStorage.setItem('theme', 'dark');
            else localStorage.removeItem('theme');
        } catch (e) {} // storage blocked: the switch still works for this page
    }

    try {
        if (localStorage.getItem('theme') === 'dark') applyTheme('dark');
    } catch (e) {}

    document.addEventListener('DOMContentLoaded', function () {
        var button = document.querySelector('.eyes');
        if (!button) return;

        var svg = button.querySelector('svg');
        var pupils = svg.querySelectorAll('.pupil');

        // Geometry of the drawing, in its own viewBox units
        var VIEW_WIDTH = 29.2;
        var EYE_X = [7, 22.2];
        var EYE_Y = 7;
        var REST = { x: 0.86, y: 0.3 }; // looking across at the name; matches styles.css

        // The paper colour for each theme, as written in the page's theme-color tag
        var chrome = document.querySelector('meta[name="theme-color"]');
        var paper = chrome ? { light: chrome.getAttribute('content'), dark: chrome.getAttribute('data-dark') } : {};

        var target = null; // what the eyes are looking at, in viewport px
        var pointer = null; // last known pointer position, kept so scrolling can re-aim
        var now = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
        var goal = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
        var frame = 0;
        var lastTime = 0;
        var restTimer = 0;

        function syncChrome() {
            var current = theme();
            button.setAttribute('aria-label', 'Switch to ' + (current === 'dark' ? 'light' : 'dark') + ' theme');

            // Mobile browser chrome should match the paper
            if (chrome && paper[current]) chrome.setAttribute('content', paper[current]);
        }

        // Each eye aims on its own, so they converge on anything close by
        function aim() {
            var reach = parseFloat(getComputedStyle(root).getPropertyValue('--reach')) || 2;
            var box = target ? svg.getBoundingClientRect() : null;
            var unit = box ? box.width / VIEW_WIDTH : 0;

            for (var i = 0; i < 2; i++) {
                if (!box || !unit) {
                    goal[i].x = REST.x * reach;
                    goal[i].y = REST.y * reach;
                    continue;
                }
                var dx = target.x - (box.left + EYE_X[i] * unit);
                var dy = target.y - (box.top + EYE_Y * unit);
                var distance = Math.sqrt(dx * dx + dy * dy) || 1;
                var pull = reach * distance / (distance + 70);
                goal[i].x = dx / distance * pull;
                goal[i].y = dy / distance * pull;
            }
        }

        function paint() {
            for (var i = 0; i < 2; i++) {
                pupils[i].style.setProperty('--x', now[i].x.toFixed(2));
                pupils[i].style.setProperty('--y', now[i].y.toFixed(2));
            }
        }

        function step(time) {
            var elapsed = lastTime ? Math.min(time - lastTime, 50) : 16;
            var ease = 1 - Math.exp(-elapsed / 65);
            var moving = false;

            lastTime = time;
            aim();

            for (var i = 0; i < 2; i++) {
                now[i].x += (goal[i].x - now[i].x) * ease;
                now[i].y += (goal[i].y - now[i].y) * ease;
                if (Math.abs(goal[i].x - now[i].x) > 0.01 || Math.abs(goal[i].y - now[i].y) > 0.01) {
                    moving = true;
                }
            }

            paint();

            if (moving) {
                frame = requestAnimationFrame(step);
            } else {
                frame = 0;
                lastTime = 0;
            }
        }

        function wake() {
            if (!frame && !reducedMotion.matches) {
                frame = requestAnimationFrame(step);
            }
        }

        function lookAt(x, y) {
            target = { x: x, y: y };
            wake();
        }

        function lookAhead() {
            target = null;
            pointer = null;
            wake();
        }

        function followPointer(event) {
            pointer = { x: event.clientX, y: event.clientY };
            lookAt(pointer.x, pointer.y);

            // A finger leaves no cursor behind, so let the eyes relax afterwards
            clearTimeout(restTimer);
            if (event.pointerType === 'touch') {
                restTimer = setTimeout(lookAhead, 1400);
            }
        }

        function blink(whileShut) {
            button.classList.add('is-shut');
            setTimeout(function () {
                if (whileShut) whileShut();
                button.classList.remove('is-shut');
            }, 85);
        }

        function blinkNowAndThen() {
            setTimeout(function () {
                if (!document.hidden && !reducedMotion.matches) blink();
                blinkNowAndThen();
            }, 3200 + Math.random() * 5200);
        }

        window.addEventListener('pointermove', followPointer, { passive: true });
        window.addEventListener('pointerdown', followPointer, { passive: true });
        root.addEventListener('mouseleave', lookAhead);

        // The eyes move with the page, so a still pointer needs re-aiming
        window.addEventListener('scroll', function () { if (pointer) wake(); }, { passive: true });
        window.addEventListener('resize', function () { if (pointer) wake(); });

        // Keyboard users get watched too
        document.addEventListener('focusin', function (event) {
            var el = event.target;
            try {
                if (el === button || !el.matches(':focus-visible')) return;
            } catch (e) {
                return;
            }
            var box = el.getBoundingClientRect();
            lookAt(box.left + box.width / 2, box.top + box.height / 2);
        });

        button.addEventListener('click', function () {
            var next = theme() === 'dark' ? 'light' : 'dark';
            function change() {
                applyTheme(next);
                rememberTheme(next);
                syncChrome();
                wake();
            }
            if (reducedMotion.matches) change();
            else blink(change);
        });

        // Carry the gaze from page to page so the eyes don't reset on every click
        window.addEventListener('pagehide', function () {
            try {
                if (pointer) sessionStorage.setItem('gaze', pointer.x + ',' + pointer.y);
                else sessionStorage.removeItem('gaze');
            } catch (e) {}
        });

        try {
            var gaze = (sessionStorage.getItem('gaze') || '').split(',');
            if (gaze.length === 2 && !reducedMotion.matches) {
                pointer = { x: Number(gaze[0]), y: Number(gaze[1]) };
                target = pointer;
            }
        } catch (e) {}

        // Start from where the pupils already are: the remembered gaze, or the resting
        // position the stylesheet draws. Nothing should jump on the first pointer move.
        aim();
        for (var i = 0; i < 2; i++) {
            now[i].x = goal[i].x;
            now[i].y = goal[i].y;
        }
        if (target) paint();

        button.disabled = false; // it ships disabled, so it is never a dead control without this script
        syncChrome();
        blinkNowAndThen();
    });

    // Photos: a link with class="photo" points straight at an image file. Without this
    // script it simply opens the image; with it, the image opens over the page.
    // Start fetching the picture as soon as a click looks likely, so it is already
    // there by the time the lightbox opens.
    var warmed = {};
    function warm(event) {
        var link = event.target.closest && event.target.closest('a.photo');
        if (!link || warmed[link.href]) return;
        warmed[link.href] = new Image();
        warmed[link.href].src = link.href;
    }
    document.addEventListener('pointerover', warm);
    document.addEventListener('touchstart', warm, { passive: true });
    document.addEventListener('focusin', warm);

    document.addEventListener('click', function (event) {
        var link = event.target.closest && event.target.closest('a.photo');
        if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (!window.HTMLDialogElement) return;
        event.preventDefault();

        var dialog = document.createElement('dialog');
        var img = document.createElement('img');
        var alt = link.getAttribute('data-alt') || '';
        dialog.className = 'lightbox';
        dialog.setAttribute('aria-label', alt || 'Photo');
        img.src = link.href;
        img.alt = alt;
        dialog.appendChild(img);

        dialog.addEventListener('click', function () { dialog.close(); });
        // Leave it in place long enough to fade out
        dialog.addEventListener('close', function () { setTimeout(function () { dialog.remove(); }, 400); });
        document.body.appendChild(dialog);
        dialog.showModal();
    });
})();

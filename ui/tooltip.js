// MIT WhiteBr1ck and contributors. See lib/LICENSE-agy.
export function mountTips(root,signal){
const options={language:"zh-CN"},shouldPromoteOverviewTitles=()=>false;let prunePromotedNativeTitles,restorePromotedNativeTitles,refreshActiveNativeTip;
function installThemeTooltips(doc, signal) {
      if (!doc || typeof doc.addEventListener !== 'function') return;
      let pop = null, body = null, activeTarget = null, activeViaFocus = false, showTimer = 0, lastHideAt = 0, describedTarget = null, moveGuardAttached = false;
      const promotedNativeTitles = new Set();
      let point;doc.addEventListener('pointerover',e=>{point=[e.clientX,e.clientY]}, {signal,capture:true});const TIP_ID = 'agy-pt-tip-pop';
      const prunePromoted = () => {
        for (const host of promotedNativeTitles) {
          if (!host || host.isConnected === false) promotedNativeTitles.delete(host);
        }
      };
      prunePromotedNativeTitles = prunePromoted;
      const restoreNativeTitle = host => {
        if (!host) return;
        try {
          const orig = host.getAttribute?.('data-agy-native-title');
          if (orig != null) host.setAttribute?.('title', orig);
          host.removeAttribute?.('data-agy-native-title');
          host.removeAttribute?.('data-pt-tip');
          host.removeAttribute?.('data-pt-tip-place');
        } catch {}
        promotedNativeTitles.delete(host);
      };
      const translateNativeTip = (origTip, el) => {
        if (!origTip) return '';
        if (options.enabled === false || options.localizeHostUi === false || options.language === 'en') return origTip;
        const lang = options.language || 'zh-CN';
        try {
          const hit = typeof globalThis.__agyI18n?.tAttr === 'function'
            ? globalThis.__agyI18n.tAttr(el, origTip, lang)
            : globalThis.__agyI18n?.t?.(origTip, lang);
          if (hit && hit !== origTip) return hit;
        } catch {}
        return origTip;
      };
      const promoteOverviewTitle = node => {
        if (!shouldPromoteOverviewTitles()) return null;
        prunePromoted();
        const el = node && typeof node.closest === 'function' ? node : node?.parentElement;
        if (!el || typeof el.closest !== 'function') return null;
        let candidate = null;
        try {
          candidate = el.closest('[data-testid="overview-panel"] [title], [data-testid="overview-panel-host-overlay"] [title]');
        } catch {
          candidate = null;
        }
        if (!candidate || candidate.closest?.('[data-agy-powertools-root],[data-agy-ext-root]')) return null;
        const origAttr = String(candidate.getAttribute?.('data-agy-original-title') || '').trim();
        const raw = origAttr || String(candidate.getAttribute?.('title') || '').trim();
        if (!raw) return null;
        candidate.setAttribute?.('data-agy-native-title', raw);
        candidate.removeAttribute?.('title');
        candidate.removeAttribute?.('data-agy-original-title');
        candidate.setAttribute?.('data-pt-tip', raw);
        if (!candidate.hasAttribute?.('data-pt-tip-place')) {
          candidate.setAttribute?.('data-pt-tip-place', 'left');
        }
        promotedNativeTitles.add(candidate);
        return candidate;
      };
      const removeStalePops = keep => {
        if (typeof doc.querySelectorAll !== 'function') return;
        try {
          for (const stale of [...doc.querySelectorAll(`#${TIP_ID}`)]) {
            if (stale && stale !== keep) stale.remove?.();
          }
        } catch {}
      };
      const ensurePop = () => {
        if (pop && pop.isConnected) {
          removeStalePops(pop);
          return pop;
        }
        removeStalePops(null);
        if (!doc.body || typeof doc.createElement !== 'function') return null;
        pop = doc.createElement('div');
        pop.id = TIP_ID;
        pop.className = 'pt-tip-pop';
        pop.setAttribute('role', 'tooltip');
        pop.setAttribute('aria-hidden', 'true');
        pop.dataset.open = 'false';
        body = doc.createElement('div');
        body.className = 'pt-tip-pop-body';
        pop.append(body);
        doc.body.append(pop);
        return pop;
      };
      const clearTimer = () => { if (showTimer) { clearTimeout(showTimer); showTimer = 0; } };
      const detachAria = () => {
        if (!describedTarget) return;
        try {
          if (describedTarget.getAttribute?.('aria-describedby') === TIP_ID) describedTarget.removeAttribute?.('aria-describedby');
        } catch {}
        describedTarget = null;
      };
      const isPointOutsideTarget = (target, x, y, tol = 2) => {
        if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return false;
        if (typeof target?.getBoundingClientRect !== 'function') return false;
        const rect = target.getBoundingClientRect();
        if (!rect) return false;
        if (!rect.width && !rect.height) return true;
        return x < rect.left - tol || x > rect.right + tol || y < rect.top - tol || y > rect.bottom + tol;
      };
      const onActivePointerMove = e => {
        if (!activeTarget) { detachMoveGuard(); return; }
        if (activeTarget.isConnected === false) { hide(true); return; }
        const x = e?.clientX;
        const y = e?.clientY;
        if (
          typeof x === 'number' && typeof y === 'number' &&
          Number.isFinite(x) && Number.isFinite(y) &&
          isPointOutsideTarget(activeTarget, x, y, 2) &&
          e?.target !== activeTarget &&
          !activeTarget.contains?.(e?.target) &&
          findHost(e?.target) !== activeTarget
        ) {
          hide(true);
        }
      };
      const attachMoveGuard = () => {
        if (moveGuardAttached || signal?.aborted) return;
        moveGuardAttached = true;
        doc.addEventListener('pointermove', onActivePointerMove, { capture: true, passive: true, signal });
      };
      const detachMoveGuard = () => {
        if (!moveGuardAttached) return;
        moveGuardAttached = false;
        doc.removeEventListener?.('pointermove', onActivePointerMove, { capture: true });
      };
      const hide = (recordWarm = true) => {
        clearTimer();
        detachMoveGuard();
        detachAria();
        const wasOpen = pop?.dataset?.open === 'true';
        if (wasOpen && recordWarm) lastHideAt = Date.now();
        if (pop) {
          pop.dataset.open = 'false';
          pop.setAttribute('aria-hidden', 'true');
        }
        activeTarget = null;
        activeViaFocus = false;
        prunePromoted();
      };
      const restoreAllPromotedNativeTitles = () => {
        if (activeTarget && promotedNativeTitles.has(activeTarget)) hide(false);
        for (const host of [...promotedNativeTitles]) {
          if (!host || host.isConnected === false) {
            promotedNativeTitles.delete(host);
            continue;
          }
          restoreNativeTitle(host);
        }
        promotedNativeTitles.clear();
      };
      restorePromotedNativeTitles = restoreAllPromotedNativeTitles;
      refreshActiveNativeTip = () => {
        if (!activeTarget || activeTarget.isConnected === false) return;
        if (pop?.dataset?.open !== 'true' || !body) return;
        if (!activeTarget.hasAttribute?.('data-agy-native-title')) return;
        const origTip = String(activeTarget.getAttribute('data-agy-native-title') || '').trim();
        const textVal = origTip ? translateNativeTip(origTip, activeTarget) : '';
        if (!textVal) { hide(false); return; }
        if (body.textContent !== textVal) {
          body.textContent = textVal;
          position(activeTarget);
        }
      };
      const position = target => {
        if (!pop || !target || typeof target.getBoundingClientRect !== 'function') return;
        const rect = target.getBoundingClientRect();
        if (!rect || (!rect.width && !rect.height)) return;
        const vw = Math.max(240, Number(globalThis.innerWidth) || doc.documentElement?.clientWidth || 1280);
        const vh = Math.max(180, Number(globalThis.innerHeight) || doc.documentElement?.clientHeight || 800);
        const pr = typeof pop.getBoundingClientRect === 'function' ? pop.getBoundingClientRect() : null;
        const pw = Math.max(24, pr?.width || pop.offsetWidth || 180);
        const ph = Math.max(20, pr?.height || pop.offsetHeight || 28);
        const gap = 8, pad = 10;
        const pref = target.getAttribute?.('data-pt-tip-place') || 'top';
        let left = rect.left + (rect.width - pw) / 2;
        let top = rect.top - ph - gap;
        if (pref === 'right') {
          left = rect.right + gap;
          top = rect.top + (rect.height - ph) / 2;
          if (left + pw > vw - pad && rect.left - pw - gap >= pad) left = rect.left - pw - gap;
        } else if (pref === 'left') {
          left = rect.left - pw - gap;
          top = rect.top + (rect.height - ph) / 2;
          if (left < pad && rect.right + pw + gap <= vw - pad) left = rect.right + gap;
        } else if (pref === 'bottom') {
          top = rect.bottom + gap;
          if (top + ph > vh - pad && rect.top - ph - gap >= pad) top = rect.top - ph - gap;
        } else {
          if (top < pad && rect.bottom + ph + gap <= vh - pad) top = rect.bottom + gap;
        }
        left = Math.max(pad, Math.min(vw - pw - pad, left));
        top = Math.max(pad, Math.min(vh - ph - pad, top));
        if (pop.style) {
          pop.style.left = `${Math.round(left)}px`;
          pop.style.top = `${Math.round(top)}px`;
        }
      };
      const isPointerStillHovering = target => (
        typeof target?.matches === 'function'
          ? (() => { try { return Boolean(target.matches(':hover') || (point && target.contains(root.elementFromPoint(...point)))); } catch { return true; } })()
          : true
      );
      const showNow = target => {
        if (!target || target.isConnected === false) { hide(false); return; }
        const rawTip = String(target.getAttribute?.('data-pt-tip') || '').trim();
        const origTip = target.hasAttribute?.('data-agy-native-title')
          ? String(target.getAttribute('data-agy-native-title') || '').trim()
          : '';
        const textVal = origTip ? translateNativeTip(origTip, target) : rawTip;
        if (!textVal) { hide(false); return; }
        const el = ensurePop();
        if (!el || !body) return;
        activeTarget = target;
        attachMoveGuard();
        body.textContent = textVal;
        if (target.getAttribute?.('data-pt-tip-mono') === 'true') el.dataset.mono = 'true';
        else delete el.dataset.mono;
        el.setAttribute('aria-hidden', 'false');
        position(target);
        el.dataset.open = 'true';
        detachAria();
        if (!target.getAttribute?.('aria-describedby')) {
          try { target.setAttribute?.('aria-describedby', TIP_ID); describedTarget = target; } catch {}
        }
      };
      const scheduleShow = (target, immediate = false, viaFocus = false) => {
        if (!target) return;
        const textVal = String(target.getAttribute?.('data-pt-tip') || '').trim();
        if (!textVal) { if (activeTarget === target) hide(false); return; }
        clearTimer();
        activeTarget = target;
        activeViaFocus = Boolean(viaFocus);
        attachMoveGuard();
        const warm = pop?.dataset?.open === 'true' || (Date.now() - lastHideAt) < 360;
        if (immediate || warm) { showNow(target); return; }
        showTimer = setTimeout(() => {
          showTimer = 0;
          if (activeTarget !== target || target.isConnected === false) {
            if (activeTarget === target) hide(false);
            return;
          }
          if (!activeViaFocus && !isPointerStillHovering(target)) {
            hide(false);
            return;
          }
          showNow(target);
        }, 180);
      };
      const findHost = node => {
        const promoted = promoteOverviewTitle(node);
        if (promoted) return promoted;
        const el = node && typeof node.closest === 'function' ? node : node?.parentElement;
        if (!el || typeof el.closest !== 'function') return null;
        const host = el.closest('[data-pt-tip]');
        return host && String(host.getAttribute?.('data-pt-tip') || '').trim() ? host : null;
      };
      doc.addEventListener('pointerover', e => {
        const host = findHost(e?.target);
        if (!host) { if (activeTarget) hide(true); return; }
        if (host === activeTarget && (pop?.dataset?.open === 'true' || showTimer)) return;
        scheduleShow(host, false, false);
      }, { signal, capture: true });
      doc.addEventListener('pointerout', e => {
        if (!activeTarget) return;
        const nextHost = findHost(e?.relatedTarget);
        if (nextHost === activeTarget) return;
        if (nextHost) { scheduleShow(nextHost, true, false); return; }
        hide(true);
      }, { signal, capture: true });
      const isKeyboardFocus = (target, host) => {
        const el = target && typeof target.matches === 'function'
          ? target
          : (host && typeof host.matches === 'function' ? host : null);
        if (!el) return true;
        try { return Boolean(el.matches(':focus-visible')); } catch { return true; }
      };
      doc.addEventListener('focusin', e => {
        if (e?.target && typeof e.target.matches === 'function') {
          try { if (!e.target.matches(':focus-visible')) return; } catch {}
        }
        const host = findHost(e?.target);
        if (!host) return;
        if (!isKeyboardFocus(e?.target, host)) return;
        scheduleShow(host, true, true);
      }, { signal, capture: true });
      doc.addEventListener('focusout', e => {
        if (!activeTarget) return;
        const nextHost = findHost(e?.relatedTarget);
        if (nextHost && nextHost !== activeTarget && isKeyboardFocus(e?.relatedTarget, nextHost)) { scheduleShow(nextHost, true, true); return; }
        hide(false);
      }, { signal, capture: true });
      doc.addEventListener('pointerdown', () => hide(false), { signal, capture: true });
      doc.addEventListener('pointercancel', () => { if (activeTarget) hide(false); }, { signal, capture: true });
      doc.documentElement?.addEventListener?.('pointerleave', () => { if (activeTarget) hide(false); }, { signal });
      doc.documentElement?.addEventListener?.('mouseleave', () => { if (activeTarget) hide(false); }, { signal });
      doc.addEventListener('visibilitychange', () => { if (doc.hidden && activeTarget) hide(false); }, { signal });
      doc.addEventListener('scroll', () => { if (activeTarget) hide(false); }, { signal, capture: true, passive: true });
      doc.addEventListener('keydown', e => { if (e?.key === 'Escape' && activeTarget) hide(false); }, { signal, capture: true });
      if (typeof globalThis.addEventListener === 'function') {
        globalThis.addEventListener('blur', () => hide(false), { signal });
        globalThis.addEventListener('resize', () => { if (activeTarget && pop?.dataset?.open === 'true') position(activeTarget); }, { signal });
      }
      signal?.addEventListener?.('abort', () => {
        refreshActiveNativeTip = () => {};
        restoreAllPromotedNativeTitles();
        hide(false);
        pop?.remove?.();
        pop = null;
        body = null;
      }, { once: true });
    }
    
installThemeTooltips({body:root,documentElement:root.host,createElement:tag=>document.createElement(tag),querySelectorAll:root.querySelectorAll.bind(root),addEventListener:root.addEventListener.bind(root),removeEventListener:root.removeEventListener.bind(root),get hidden(){return document.hidden}},signal)
}
// ==========================================================================
// cash-map — 3-Step First-Run Onboarding Wizard (Customizable Categories!)
// ==========================================================================

import { icon } from '../icons.js';
import {
  formatMoney,
  formatMonthLong,
  getCurrentMonthKey,
  shiftMonthKey,
  parseGermanAmount,
  escapeHtml,
  roundCents,
  uid,
} from '../format.js';
import { CATEGORY_GROUPS, createDefaultCategories } from '../defaults.js';
import { FUTURE_PLANNING_MONTHS } from '../finance.js';
import { lockScroll, unlockScroll } from '../ui.js';

export function mountOnboarding(rootEl, store, { sheets, onRequestImport, onToast }) {
  let isActive = false;
  let step = 1;
  let salary = 3000;
  let startMonth = getCurrentMonthKey();
  let draftCategories = [];
  let modifiedFromDefaults = false;

  function toDraftList(cats) {
    return cats
      .filter((c) => !c.archived)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((c) => ({
        id: c.id,
        name: c.name,
        icon: c.icon,
        color: c.color,
        group: c.group,
        isFixed: Boolean(c.isFixed),
        bookingDay: c.isFixed ? (c.bookingDay || 1) : null,
        rollover: c.rollover !== false,
        surplusTargetId: c.surplusTargetId || null,
        initialBalance: roundCents(c.initialBalance || 0),
        goalAmount: c.goalAmount || null,
        note: c.note || '',
        budget: roundCents(c.budgetHistory?.[0]?.amount ?? 0),
      }));
  }

  function resetDraftFromStore() {
    step = 1;
    salary = store.state.salaryHistory?.[0]?.amount ?? 3000;
    startMonth = store.state.settings?.startMonth || getCurrentMonthKey();
    draftCategories = toDraftList(store.state.categories);
    modifiedFromDefaults = false;
  }

  const sumBudgets = () => roundCents(draftCategories.reduce((a, c) => a + (Number(c.budget) || 0), 0));
  const findPuffer = () =>
    draftCategories.find((c) => c.id === 'cat_puffer')
    || draftCategories.find((c) => c.name.toLowerCase().includes('puffer'))
    || null;

  function statusInfo() {
    const d = roundCents(salary - sumBudgets());
    if (Math.abs(d) < 0.01) return { color: 'var(--positive)', text: 'Perfekt! 100 % verteilt', diff: d };
    if (d > 0) return { color: 'var(--warning)', text: `Noch ${formatMoney(d)} frei`, diff: d };
    return { color: 'var(--negative)', text: `${formatMoney(Math.abs(d))} über Gehalt`, diff: d };
  }

  function removeDraftCategory(catId) {
    if (draftCategories.length <= 1) {
      onToast('Mindestens eine Kategorie muss bleiben.', 'warn');
      return;
    }
    const idx = draftCategories.findIndex((c) => c.id === catId);
    if (idx < 0) return;
    const removed = draftCategories[idx];
    const prevSnapshot = JSON.parse(JSON.stringify(draftCategories));

    draftCategories = draftCategories.filter((c) => c.id !== catId);
    // Clean any surplusTargetId that pointed to the deleted category
    for (const c of draftCategories) {
      if (c.surplusTargetId === catId) c.surplusTargetId = null;
    }
    modifiedFromDefaults = true;
    render();
    onToast(`„${removed.name}“ entfernt.`, 'warn', {
      onUndo: () => {
        draftCategories = prevSnapshot;
        render();
      },
    });
  }

  function saveDraftCategory(payload) {
    if (payload.id) {
      const existing = draftCategories.find((c) => c.id === payload.id);
      if (existing) {
        Object.assign(existing, {
          name: payload.name,
          group: payload.group,
          budget: roundCents(payload.budget || 0),
          initialBalance: roundCents(payload.initialBalance || 0),
          goalAmount: payload.goalAmount || null,
          isFixed: Boolean(payload.isFixed),
          bookingDay: payload.isFixed ? (payload.bookingDay || 1) : null,
          rollover: payload.rollover !== false,
          surplusTargetId: payload.surplusTargetId || null,
          note: payload.note || '',
          color: payload.color,
          icon: payload.icon,
        });
      }
      onToast(`„${payload.name}“ aktualisiert.`, 'info', { duration: 2000 });
    } else {
      draftCategories.push({
        id: uid('cat'),
        name: payload.name,
        group: payload.group || 'daily',
        budget: roundCents(payload.budget || 0),
        initialBalance: roundCents(payload.initialBalance || 0),
        goalAmount: payload.goalAmount || null,
        isFixed: Boolean(payload.isFixed),
        bookingDay: payload.isFixed ? (payload.bookingDay || 1) : null,
        rollover: payload.rollover !== false,
        surplusTargetId: payload.surplusTargetId || null,
        note: payload.note || '',
        color: payload.color || '#5B8CFF',
        icon: payload.icon || 'wallet',
      });
      onToast(`Kategorie „${payload.name}“ hinzugefügt!`, 'info', { duration: 2200 });
    }
    modifiedFromDefaults = true;
    render();
  }

  function render() {
    if (store.state.settings.onboardingCompleted) {
      isActive = false;
      rootEl.classList.remove('is-open');
      rootEl.setAttribute('aria-hidden', 'true');
      rootEl.innerHTML = '';
      unlockScroll('onboarding');
      return;
    }

    if (!isActive) {
      isActive = true;
      resetDraftFromStore();
    }

    lockScroll('onboarding');
    rootEl.classList.add('is-open');
    rootEl.setAttribute('aria-hidden', 'false');

    const dots = [1, 2, 3].map((n) => `<span class="onboarding-dot ${step === n ? 'is-active' : ''}"></span>`).join('');
    let bodyHtml = '';
    let footerHtml = '';

    if (step === 1) {
      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:20px;margin-top:8px;">
          <div class="onboarding-logo"><img src="./icons/icon-192.png" alt="cash-map App-Icon" /></div>
          <div>
            <h1 class="onboarding-h1">
              Willkommen bei <span class="brand-gradient-text">cash-map</span>
            </h1>
            <p style="margin:10px 0 0;color:var(--text-secondary);font-size:var(--text-md);line-height:1.5;">
              Dein persönlicher Geldfluss-Kompass – behalte Nettogehalt, Monatsbudgets und automatisch wachsende Kategoriekonten spielend leicht im Blick.
            </p>
          </div>

          <div class="feature-pill-list">
            <div class="feature-pill-item">
              <div class="action-banner-icon">${icon('piggy', 19)}</div>
              <div>
                <div style="font-weight:700;font-size:var(--text-sm);">Wachsende Töpfe &amp; smarte Überschüsse</div>
                <div style="font-size:var(--text-xs);color:var(--text-secondary);margin-top:2px;">Jährliche Fixkosten, Auto oder Anschaffungen sparen im eigenen Topf an – bei Kategorien wie Sauna wandert Ungenutztes automatisch in deinen Puffer.</div>
              </div>
            </div>
            <div class="feature-pill-item">
              <div class="action-banner-icon" style="background:var(--positive-soft);color:var(--positive);">${icon('repeat', 19)}</div>
              <div>
                <div style="font-weight:700;font-size:var(--text-sm);">Cash-Map &amp; 1-Tap Daueraufträge</div>
                <div style="font-size:var(--text-xs);color:var(--text-secondary);margin-top:2px;">Sieh, wohin jeder Euro fließt, und buche Miete, Sparplan &amp; Abos mit einem Fingertipp.</div>
              </div>
            </div>
            <div class="feature-pill-item">
              <div class="action-banner-icon" style="background:var(--warning-soft);color:var(--warning);">${icon('shield', 19)}</div>
              <div>
                <div style="font-weight:700;font-size:var(--text-sm);">100 % lokal, offline &amp; JSON-Backup</div>
                <div style="font-size:var(--text-xs);color:var(--text-secondary);margin-top:2px;">Deine Daten bleiben auf deinem Gerät und lassen sich jederzeit sichern &amp; wiederherstellen.</div>
              </div>
            </div>
          </div>
        </div>
      `;
      footerHtml = `
        <div style="display:flex;flex-direction:column;gap:10px;">
          <button class="btn btn-primary btn-block" data-ob-next>In 60 Sekunden einrichten</button>
          <div class="field-row-2">
            <button class="btn btn-secondary btn-sm" data-ob-import>${icon('upload', 15)} Backup laden</button>
            <button class="btn btn-secondary btn-sm" data-ob-demo>${icon('sparkles', 15)} Demo ansehen</button>
          </div>
        </div>
      `;
    } else if (step === 2) {
      const maxStart = shiftMonthKey(getCurrentMonthKey(), FUTURE_PLANNING_MONTHS);
      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:18px;margin-top:12px;">
          <div>
            <div class="ob-step-label">Schritt 1 von 2</div>
            <h2 class="onboarding-h2">Dein monatliches Nettogehalt</h2>
            <p style="margin:6px 0 0;color:var(--text-secondary);font-size:var(--text-sm);">Wie viel landet monatlich auf deinem Konto? Du kannst es später jederzeit anpassen – auch nur für einzelne Monate (z. B. Urlaubsgeld).</p>
          </div>

          <div class="card" style="display:flex;flex-direction:column;gap:16px;">
            <div class="field">
              <label class="field-label" for="ob-salary-input">Monatliches Nettogehalt</label>
              <div class="input-money-wrap">
                <input id="ob-salary-input" type="text" inputmode="decimal" enterkeyhint="next" autocomplete="off" class="input" style="font-size:1.45rem;padding:14px 40px 14px 16px;" value="${salary.toFixed(2).replace('.', ',')}" />
                <span class="input-money-suffix" style="font-size:1.2rem;">€</span>
              </div>
            </div>

            <div class="field">
              <label class="field-label" for="ob-start-month">Ab welchem Monat trackst du?</label>
              <input id="ob-start-month" type="month" class="input" value="${startMonth}" max="${maxStart}" />
              <span class="field-hint" id="ob-start-hint">Ab ${escapeHtml(formatMonthLong(startMonth))} fließt jeden Monat dein Budget in die Töpfe. Monate davor werden ausgeblendet.</span>
            </div>
          </div>
        </div>
      `;
      footerHtml = `
        <div style="display:flex;gap:10px;">
          <button class="btn btn-secondary" data-ob-back>Zurück</button>
          <button class="btn btn-primary flex-1" data-ob-next>Weiter zu den Kategorien</button>
        </div>
      `;
    } else if (step === 3) {
      const st = statusInfo();
      const puffer = findPuffer();
      const catMap = new Map(draftCategories.map((c) => [c.id, c]));

      const groupsHtml = CATEGORY_GROUPS.map((g) => {
        const items = draftCategories.filter((c) => c.group === g.id);
        if (items.length === 0) return '';
        const rows = items.map((cat) => {
          const targetCat = cat.surplusTargetId ? catMap.get(cat.surplusTargetId) : null;
          const canQuickToggle = !cat.isFixed && puffer && cat.id !== puffer.id;
          let ruleHtml = '';
          if (cat.isFixed) {
            ruleHtml = `<div class="plan-meta truncate">${icon('repeat', 11, 'inline-icon')} Dauerauftrag am ${cat.bookingDay || 1}.</div>`;
          } else if (canQuickToggle) {
            const isForward = Boolean(targetCat);
            ruleHtml = `<button type="button" class="ob-rule-pill ${isForward ? 'is-forward' : ''}" data-ob-toggle-rule="${cat.id}" aria-label="Überschuss-Verhalten für ${escapeHtml(cat.name)} wechseln">${
              isForward
                ? `${icon('cornerDownRight', 11, 'inline-icon')} <span class="truncate">→ ${escapeHtml(targetCat.name)}</span>`
                : `${icon('piggy', 11, 'inline-icon')} <span class="truncate">Eigener Topf</span>`
            }<span class="ob-rule-swap" aria-hidden="true">⇄</span></button>`;
          } else {
            ruleHtml = `<div class="plan-meta truncate">${
              targetCat
                ? `${icon('cornerDownRight', 11, 'inline-icon')} Überschuss → ${escapeHtml(targetCat.name)}`
                : cat.rollover
                  ? `${icon('piggy', 11, 'inline-icon')} Wachsender Topf`
                  : 'Ohne Übertrag'
            }</div>`;
          }

          return `
            <div class="plan-cat-row" style="padding:9px 10px;gap:8px;">
              <button type="button" class="cat-icon" style="--cat-color:${cat.color};width:34px;height:34px;border-radius:10px;" data-ob-edit-cat="${cat.id}" aria-label="${escapeHtml(cat.name)} bearbeiten">${icon(cat.icon, 17)}</button>
              <div style="flex:1;min-width:0;">
                <button type="button" class="plan-cat-name" style="width:100%;text-align:left;" data-ob-edit-cat="${cat.id}">
                  <span class="truncate">${escapeHtml(cat.name)}</span>
                  ${icon('edit', 11, 'plan-edit-hint')}
                </button>
                ${ruleHtml}
              </div>
              <div class="plan-input-wrap">
                <input type="text" inputmode="decimal" enterkeyhint="next" autocomplete="off" class="plan-cat-input" style="width:94px;" data-ob-cat="${cat.id}" value="${Number(cat.budget || 0).toFixed(2).replace('.', ',')}" aria-label="Monatsbudget für ${escapeHtml(cat.name)}" />
                <span class="plan-cat-suffix">€</span>
              </div>
              ${draftCategories.length > 1 ? `<button type="button" class="ob-del-btn" data-ob-del-cat="${cat.id}" aria-label="${escapeHtml(cat.name)} entfernen" title="Entfernen">${icon('x', 14)}</button>` : ''}
            </div>
          `;
        }).join('');
        return `
          <div style="display:flex;flex-direction:column;gap:7px;">
            <div class="ob-group-head"><span class="legend-dot" style="background:${g.color};"></span>${escapeHtml(g.label)}</div>
            ${rows}
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
            <div>
              <div class="ob-step-label">Schritt 2 von 2</div>
              <h2 class="onboarding-h2">Dein Gehalt auf deine Kategorien verteilen</h2>
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-ob-add-cat style="margin-top:16px;flex-shrink:0;">${icon('plus', 14)} Kategorie</button>
          </div>
          <p style="margin:-4px 0 0;font-size:var(--text-xs);color:var(--text-tertiary);line-height:1.45;">
            Du kannst Vorschläge direkt anpassen (Name antippen), per <strong>×</strong> entfernen oder eigene anlegen. Mit <strong>⇄</strong> wechselst du zwischen <strong>Eigener Topf</strong> (spart in dieser Kategorie weiter) und <strong>→ Puffer</strong> (Überschuss wandert am Monatsende weiter).
          </p>

          <div class="card card-compact ob-sticky-status">
            <div>
              <div style="font-size:var(--text-xs);color:var(--text-secondary);">Verplant von ${escapeHtml(formatMoney(salary, { compact: true }))}</div>
              <div id="ob-live-status" class="money" style="font-size:var(--text-sm);font-weight:750;color:${st.color};margin-top:2px;">${escapeHtml(st.text)}</div>
            </div>
            ${puffer ? `<button type="button" class="btn btn-secondary btn-sm" data-ob-rest-puffer style="${st.diff > 0.01 ? '' : 'display:none;'}">Rest → ${escapeHtml(puffer.name)}</button>` : ''}
          </div>

          ${groupsHtml}

          <button type="button" class="ob-add-btn" data-ob-add-cat>
            ${icon('plus', 16)} Eigene Kategorie hinzufügen
          </button>
          ${modifiedFromDefaults ? `
            <button type="button" class="btn btn-ghost btn-sm" data-ob-reset-defaults style="align-self:center;">
              ${icon('refresh', 13)} Standard-Vorschlag wiederherstellen
            </button>
          ` : ''}
        </div>
      `;
      footerHtml = `
        <div style="display:flex;gap:10px;">
          <button class="btn btn-secondary" data-ob-back>Zurück</button>
          <button class="btn btn-positive flex-1" data-ob-finish>${icon('check', 17)} cash-map starten</button>
        </div>
      `;
    }

    rootEl.innerHTML = `
      <div class="onboarding-wrap">
        <div style="display:flex;flex-direction:column;gap:16px;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <div class="onboarding-steps-dots">${dots}</div>
            <span style="font-size:var(--text-xs);font-weight:600;color:var(--text-tertiary);">cash-map</span>
          </div>
          ${bodyHtml}
        </div>
        <div class="onboarding-footer">${footerHtml}</div>
      </div>
    `;

    bindEvents();
  }

  function updateLiveStatus() {
    const st = statusInfo();
    const stEl = rootEl.querySelector('#ob-live-status');
    if (stEl) {
      stEl.style.color = st.color;
      stEl.textContent = st.text;
    }
    const restBtn = rootEl.querySelector('[data-ob-rest-puffer]');
    if (restBtn) restBtn.style.display = st.diff > 0.01 ? '' : 'none';
  }

  function goToStep(n) {
    step = n;
    render();
    rootEl.scrollTo({ top: 0 });
  }

  function bindEvents() {
    rootEl.querySelector('[data-ob-next]')?.addEventListener('click', () => {
      if (step === 2) {
        const salVal = parseGermanAmount(rootEl.querySelector('#ob-salary-input')?.value);
        if (!Number.isFinite(salVal) || salVal <= 0) {
          onToast('Bitte gib ein gültiges Nettogehalt ein.', 'warn');
          return;
        }
        salary = salVal;
        startMonth = rootEl.querySelector('#ob-start-month')?.value || getCurrentMonthKey();
      }
      goToStep(Math.min(3, step + 1));
    });

    rootEl.querySelector('[data-ob-back]')?.addEventListener('click', () => goToStep(Math.max(1, step - 1)));
    rootEl.querySelector('[data-ob-import]')?.addEventListener('click', () => onRequestImport());
    rootEl.querySelector('[data-ob-demo]')?.addEventListener('click', () => {
      store.loadDemoData();
      onToast('3-Monats-Demo geladen – probiere alles in Ruhe aus!', 'info');
    });

    rootEl.querySelector('#ob-start-month')?.addEventListener('change', (e) => {
      const hint = rootEl.querySelector('#ob-start-hint');
      if (hint && /^\d{4}-\d{2}$/.test(e.target.value)) {
        hint.textContent = `Ab ${formatMonthLong(e.target.value)} fließt jeden Monat dein Budget in die Töpfe. Monate davor werden ausgeblendet.`;
      }
    });

    rootEl.querySelectorAll('[data-ob-cat]').forEach((inp) => {
      inp.addEventListener('focus', () => setTimeout(() => inp.select(), 0));
      inp.addEventListener('input', () => {
        const id = inp.getAttribute('data-ob-cat');
        const cat = draftCategories.find((c) => c.id === id);
        if (!cat) return;
        const val = parseGermanAmount(inp.value);
        cat.budget = Number.isFinite(val) && val >= 0 ? val : 0;
        updateLiveStatus();
      });
      inp.addEventListener('change', () => {
        const cat = draftCategories.find((c) => c.id === inp.getAttribute('data-ob-cat'));
        if (cat) inp.value = Number(cat.budget || 0).toFixed(2).replace('.', ',');
      });
    });

    rootEl.querySelectorAll('[data-ob-toggle-rule]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-ob-toggle-rule');
        const cat = draftCategories.find((c) => c.id === id);
        const puffer = findPuffer();
        if (!cat || !puffer) return;
        const nextForward = !cat.surplusTargetId;
        cat.surplusTargetId = nextForward ? puffer.id : null;
        cat.rollover = true;
        btn.classList.toggle('is-forward', nextForward);
        btn.innerHTML = `${
          nextForward
            ? `${icon('cornerDownRight', 11, 'inline-icon')} <span class="truncate">→ ${escapeHtml(puffer.name)}</span>`
            : `${icon('piggy', 11, 'inline-icon')} <span class="truncate">Eigener Topf</span>`
        }<span class="ob-rule-swap" aria-hidden="true">⇄</span>`;
      });
    });

    rootEl.querySelectorAll('[data-ob-del-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        removeDraftCategory(btn.getAttribute('data-ob-del-cat'));
      });
    });

    rootEl.querySelectorAll('[data-ob-edit-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = draftCategories.find((c) => c.id === btn.getAttribute('data-ob-edit-cat'));
        if (!cat || !sheets) return;
        sheets.openCategoryEditSheet({
          category: cat,
          monthKey: startMonth,
          draftCategories,
          onSaveDraft: saveDraftCategory,
          onDeleteDraft: removeDraftCategory,
        });
      });
    });

    rootEl.querySelectorAll('[data-ob-add-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!sheets) return;
        sheets.openCategoryEditSheet({
          category: null,
          monthKey: startMonth,
          draftCategories,
          onSaveDraft: saveDraftCategory,
        });
      });
    });

    rootEl.querySelector('[data-ob-reset-defaults]')?.addEventListener('click', () => {
      draftCategories = toDraftList(createDefaultCategories(startMonth));
      modifiedFromDefaults = false;
      render();
      onToast('Standard-Vorschlag wiederhergestellt.', 'info', { duration: 2200 });
    });

    rootEl.querySelector('[data-ob-rest-puffer]')?.addEventListener('click', () => {
      const puffer = findPuffer();
      const d = roundCents(salary - sumBudgets());
      if (d > 0 && puffer) {
        puffer.budget = roundCents((puffer.budget || 0) + d);
        const inp = rootEl.querySelector(`[data-ob-cat="${puffer.id}"]`);
        if (inp) inp.value = puffer.budget.toFixed(2).replace('.', ',');
        updateLiveStatus();
      }
    });

    rootEl.querySelector('[data-ob-finish]')?.addEventListener('click', () => {
      if (draftCategories.length === 0) {
        onToast('Bitte lege mindestens eine Kategorie an.', 'warn');
        return;
      }
      store.completeOnboarding({ netSalary: salary, categories: draftCategories, startMonth });
      onToast('cash-map ist bereit! Viel Spaß beim Planen.', 'info');
    });
  }

  return { render };
}

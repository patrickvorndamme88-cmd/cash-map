// ==========================================================================
// cash-map — Tab 3: Cash-Map & Analytics (Sankey, Donut, Trends, Annual Plan)
// ==========================================================================

import { renderCashFlowSankey, renderSpendingDonut, renderSixMonthChart, renderWealthGrowthChart } from '../charts.js';
import { computeHistorySeries } from '../finance.js';
import { formatMoney, formatMonthLong, formatPercent, escapeHtml, roundCents } from '../format.js';
import { icon } from '../icons.js';

export function renderAnalyticsView(state, ui, snapshot) {
  const privacy = state.settings.privacyMode;
  const mode = ui.analyticsMode || 'plan';
  const trendMode = ui.trendMode || 'cashflow';
  const series = computeHistorySeries(state, snapshot.monthKey, 6);

  const potSorted = [...snapshot.categories].sort((a, b) => b.potBalance - a.potBalance);
  const maxAbsPot = Math.max(50, ...potSorted.map((c) => Math.abs(c.potBalance)));

  const potRankHtml = potSorted
    .map((stat) => {
      const pct = Math.min(100, (Math.abs(stat.potBalance) / maxAbsPot) * 100);
      const isNeg = stat.potBalance < 0;
      const barColor = isNeg ? 'var(--negative)' : stat.category.color;
      return `
        <div class="pot-rank-item" data-open-category="${stat.category.id}" style="cursor:pointer;">
          <div class="pot-rank-top">
            <span style="display:flex;align-items:center;gap:7px;font-weight:650;min-width:0;">
              <span style="color:${stat.category.color};display:inline-flex;">${icon(stat.category.icon, 15)}</span>
              <span class="truncate">${escapeHtml(stat.category.name)}</span>
            </span>
            <span class="money ${isNeg ? 'text-neg' : stat.potBalance > 0 ? 'text-pos' : 'text-muted'}" style="font-weight:750;flex-shrink:0;">
              ${escapeHtml(formatMoney(stat.potBalance, { privacy, signed: true }))}
            </span>
          </div>
          <div class="pot-rank-bar-bg">
            <div class="pot-rank-bar-fill" style="width:${pct.toFixed(1)}%;background:${barColor};"></div>
          </div>
        </div>
      `;
    })
    .join('');

  const pillarsHtml = snapshot.groups
    .map((g) => {
      const sharePct = snapshot.salary > 0 ? Math.round((g.budget / snapshot.salary) * 100) : 0;
      const fillPct = g.budget > 0 ? Math.min(100, (g.netSpent / g.budget) * 100) : 0;
      return `
        <div class="pillar-row">
          <div class="pillar-top">
            <span style="display:flex;align-items:center;gap:7px;font-weight:700;font-size:var(--text-xs);">
              <span class="legend-dot" style="background:${g.color};"></span>
              ${escapeHtml(g.label)}
              <span class="text-dim" style="font-weight:600;">${sharePct} %</span>
            </span>
            <span class="money" style="font-size:var(--text-xs);font-weight:700;">
              ${escapeHtml(formatMoney(g.netSpent, { privacy, compact: true }))} <span class="text-dim" style="font-weight:500;">/ ${escapeHtml(formatMoney(g.budget, { privacy, compact: true }))}</span>
            </span>
          </div>
          <div class="pot-rank-bar-bg" style="height:6px;">
            <div class="pot-rank-bar-fill" style="width:${fillPct.toFixed(1)}%;background:${g.color};"></div>
          </div>
        </div>
      `;
    })
    .join('');

  // Annual 12-month projection from current plan
  const annualSalary = roundCents(snapshot.salary * 12);
  const annualTiles = snapshot.groups
    .map((g) => `
      <div class="annual-tile">
        <div class="annual-tile-label"><span class="legend-dot" style="background:${g.color};"></span>${escapeHtml(g.short)} / Jahr</div>
        <div class="annual-tile-val money">${escapeHtml(formatMoney(roundCents(g.budget * 12), { privacy, compact: true }))}</div>
      </div>
    `)
    .join('');

  return `
    <div class="section-head">
      <h2 class="section-title">Cash-Map Analyse</h2>
      <span class="text-dim" style="font-size:var(--text-xs);font-weight:600;">${escapeHtml(formatMonthLong(snapshot.monthKey))}</span>
    </div>

    <!-- 2x2 KPI Highlights -->
    <section class="stats-grid-2">
      <div class="stat-card">
        <div class="stat-label">Spar- &amp; Investquote</div>
        <div class="stat-val money ${snapshot.savingsRate >= 20 ? 'text-pos' : snapshot.savingsRate < 0 ? 'text-neg' : ''}">
          ${privacy ? '•• %' : formatPercent(snapshot.savingsRate, 1)}
        </div>
        <div class="stat-sub">Vermögensplus: <span class="money">${escapeHtml(formatMoney(snapshot.wealthAdded, { privacy, signed: true, compact: true }))}</span></div>
      </div>

      <div class="stat-card">
        <div class="stat-label">Monats-Cashflow</div>
        <div class="stat-val money ${snapshot.monthlyCashflowDiff >= 0 ? 'text-pos' : 'text-neg'}">
          ${escapeHtml(formatMoney(snapshot.monthlyCashflowDiff, { privacy, signed: true, compact: true }))}
        </div>
        <div class="stat-sub">Einnahmen minus Ausgaben</div>
      </div>

      <div class="stat-card">
        <div class="stat-label">Kategoriekonten gesamt</div>
        <div class="stat-val money ${snapshot.totalPotBalance >= 0 ? 'text-pos' : 'text-neg'}">
          ${escapeHtml(formatMoney(snapshot.totalPotBalance, { privacy, compact: true }))}
        </div>
        <div class="stat-sub">${snapshot.negativePotTotal < 0 ? `inkl. ${escapeHtml(formatMoney(snapshot.negativePotTotal, { privacy, compact: true }))} Minus` : 'Alle Töpfe im grünen Bereich'}</div>
      </div>

      <div class="stat-card">
        <div class="stat-label">Investiert im Monat</div>
        <div class="stat-val money" style="color:var(--violet);">
          ${escapeHtml(formatMoney(snapshot.investedThisMonth, { privacy, compact: true }))}
        </div>
        <div class="stat-sub">Seit Start: <span class="money">${escapeHtml(formatMoney(snapshot.cumulativeInvested, { privacy, compact: true }))}</span></div>
      </div>
    </section>

    <!-- 4-Säulen-Überblick -->
    <section class="chart-card">
      <div class="chart-header">
        <div>
          <div class="chart-title">Deine 4 Geld-Säulen</div>
          <div class="chart-subtitle">Ausgegeben vs. Budget nach Verwendungszweck (% vom Gehalt)</div>
        </div>
      </div>
      <div class="pot-rank-list">
        ${pillarsHtml}
      </div>
    </section>

    <!-- Signature Interactive Sankey Cash-Flow Map -->
    <section class="chart-card">
      <div class="chart-header">
        <div>
          <div class="chart-title">Geldfluss-Karte</div>
          <div class="chart-subtitle">${mode === 'plan' ? 'Wie sich dein Nettogehalt verteilt · Tippe auf einen Topf für Details' : 'Wohin dein Geld geflossen ist · Tippe auf einen Topf für Details'}</div>
        </div>
      </div>
      <div class="segmented">
        <button class="segmented-btn ${mode === 'plan' ? 'is-active' : ''}" data-analytics-mode="plan">Gehalts-Plan</button>
        <button class="segmented-btn ${mode === 'actual' ? 'is-active' : ''}" data-analytics-mode="actual">Echter Fluss</button>
      </div>
      ${renderCashFlowSankey(snapshot, { mode, privacy })}
    </section>

    <!-- Spending Breakdown Donut -->
    <section class="chart-card">
      <div class="chart-header">
        <div>
          <div class="chart-title">Ausgaben-Verteilung</div>
          <div class="chart-subtitle">Anteile im ${escapeHtml(formatMonthLong(snapshot.monthKey))} · Tippe auf eine Zeile für Details</div>
        </div>
      </div>
      ${renderSpendingDonut(snapshot, { privacy })}
    </section>

    <!-- Multi-Month Trend (Cashflow vs. Wealth Growth) -->
    <section class="chart-card">
      <div class="chart-header">
        <div>
          <div class="chart-title">${series.length > 1 ? `Verlauf der letzten ${series.length} Monate` : 'Verlauf'}</div>
          <div class="chart-subtitle">${trendMode === 'cashflow' ? 'Einnahmen vs. Ausgaben · Tippe auf einen Monat zum Wechseln' : 'Wie deine Kategoriekonten & Investments zusammen wachsen'}</div>
        </div>
      </div>
      <div class="segmented">
        <button class="segmented-btn ${trendMode === 'cashflow' ? 'is-active' : ''}" data-trend-mode="cashflow">Cashflow</button>
        <button class="segmented-btn ${trendMode === 'wealth' ? 'is-active' : ''}" data-trend-mode="wealth">Topf-Wachstum</button>
      </div>
      ${trendMode === 'wealth' ? renderWealthGrowthChart(series, { privacy }) : renderSixMonthChart(series, { privacy })}
    </section>

    <!-- Category Pot Leaderboard -->
    <section class="chart-card">
      <div class="chart-header">
        <div>
          <div class="chart-title">Kategoriekonten-Ranking</div>
          <div class="chart-subtitle">Tippe auf einen Topf für den genauen Kontoverlauf</div>
        </div>
      </div>
      <div class="pot-rank-list">
        ${potRankHtml}
      </div>
    </section>

    <!-- Annual 12-Month Plan Projection -->
    <section class="chart-card">
      <div class="chart-header">
        <div>
          <div class="chart-title">Dein Jahr im Plan</div>
          <div class="chart-subtitle">Hochrechnung auf 12 Monate bei <strong class="money">${escapeHtml(formatMoney(annualSalary, { privacy, compact: true }))}</strong> Jahres-Netto</div>
        </div>
      </div>
      <div class="annual-grid">
        ${annualTiles}
      </div>
    </section>
  `;
}

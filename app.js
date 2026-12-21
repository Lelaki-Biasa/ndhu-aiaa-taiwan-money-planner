// ==========================================
// Taiwan AI Money Planner — Core Application
// ==========================================

const CURRENCY_RATES = {
  USD: { symbol: "$", ratePerTWD: 0.031, decimals: 2 },
  IDR: { symbol: "Rp", ratePerTWD: 495, decimals: 0 },
  VND: { symbol: "₫", ratePerTWD: 785, decimals: 0 },
  PHP: { symbol: "₱", ratePerTWD: 1.8, decimals: 0 },
  MYR: { symbol: "RM", ratePerTWD: 0.138, decimals: 2 },
  THB: { symbol: "฿", ratePerTWD: 1.07, decimals: 0 },
  JPY: { symbol: "¥", ratePerTWD: 4.75, decimals: 0 },
  KRW: { symbol: "₩", ratePerTWD: 43.5, decimals: 0 },
  EUR: { symbol: "€", ratePerTWD: 0.029, decimals: 2 },
};

// Typical monthly living cost benchmarks (TWD) in Taiwan cities
const CITY_BENCHMARKS = {
  Hualien: {
    student: { rent: 5500, total: 14500, note: "Lower rent near NDHU/Hualien, but TRA trains add up for Taipei trips." },
    worker: { rent: 9500, total: 24000, note: "Affordable housing; scooter or car is common for commuting." },
  },
  Taipei: {
    student: { rent: 11000, total: 23000, note: "Highest rent in Taiwan; TPASS (NT$1,200) saves a lot on MRT/bus." },
    worker: { rent: 17000, total: 36000, note: "High rent & dining costs; cooking or lunchboxes (便當) help keep costs down." },
  },
  "New Taipei": {
    student: { rent: 8500, total: 19500, note: "Cheaper rent than Taipei City with easy MRT + TPASS access." },
    worker: { rent: 13500, total: 30000, note: "Good balance of rent and commute using TPASS NT$1,200." },
  },
  Taichung: {
    student: { rent: 7000, total: 17000, note: "Moderate rent; first 10 km on buses with citizen/student card is free or discounted." },
    worker: { rent: 11500, total: 26500, note: "Reasonable housing and plentiful affordable night markets & eateries." },
  },
  Tainan: {
    student: { rent: 6500, total: 16000, note: "Great value food and lower rent; scooter/YouBike are very convenient." },
    worker: { rent: 10500, total: 25000, note: "Very livable cost of living with famous affordable local food." },
  },
  Kaohsiung: {
    student: { rent: 6500, total: 16500, note: "Affordable rent and convenient MRT + LRT + YouBike network." },
    worker: { rent: 11000, total: 26000, note: "Strong value for space; MeNGo TPASS NT$399/999 is great for commuters." },
  },
};

const PRESETS = {
  ndhu: {
    city: "Hualien",
    status: "student",
    income: 18000,
    homeCurrency: "USD",
    fixedCosts: [
      { name: "Rent / Dorm", amount: 5500 },
      { name: "Phone & Utilities", amount: 800 },
    ],
    savingsGoal: 3000,
    expenseText: "",
  },
  taipei: {
    city: "Taipei",
    status: "worker",
    income: 45000,
    homeCurrency: "PHP",
    fixedCosts: [
      { name: "Rent", amount: 15500 },
      { name: "Phone & Utilities", amount: 1500 },
      { name: "TPASS", amount: 1200 },
    ],
    savingsGoal: 10000,
    expenseText: "",
  },
  taichung: {
    city: "Taichung",
    status: "student",
    income: 22000,
    homeCurrency: "IDR",
    fixedCosts: [
      { name: "Rent / Dorm", amount: 7000 },
      { name: "Phone & Utilities", amount: 900 },
    ],
    savingsGoal: 4500,
    expenseText: "",
  },
};

const CATEGORY_RULES = [
  {
    category: "Convenience Store & Cafe",
    keywords: ["7-11", "711", "eleven", "familymart", "hi-life", "ok mart", "coffee", "cafe", "starbucks", "louisa", "cama", "boba", "milk tea", "tea"],
  },
  {
    category: "Food",
    keywords: ["bento", "lunch", "lunchbox", "dinner", "breakfast", "night market", "ubereats", "foodpanda", "restaurant", "noodle", "hotpot", "cafeteria", "meal", "eat", "eats", "eating"],
  },
  {
    category: "Groceries",
    keywords: ["px mart", "pxmart", "carrefour", "rt-mart", "costco", "grocery", "groceries", "supermarket", "fruit", "vegetable"],
  },
  {
    category: "Transport",
    keywords: ["tra", "thsr", "mrt", "bus", "train", "youbike", "tpass", "uber", "taxi", "scooter", "gas", "gasoline", "petrol", "easycard"],
  },
  {
    category: "Health & Pharmacy",
    keywords: ["nhi", "clinic", "hospital", "doctor", "pharmacy", "watsons", "cosmed", "medicine", "poya"],
  },
  {
    category: "Shopping & Daily",
    keywords: ["shopee", "momo", "uniqlo", "clothes", "shoes", "toiletries", "laundry", "dorm", "daiso", "ikea"],
  },
];

let latestAnalysis = null;

// ==========================================
// Calendar Expense Storage & State
// ==========================================
const CALENDAR_STORAGE_KEY = "taiwan_money_calendar_v2";
let calendarYear = new Date().getFullYear();
let calendarMonth = new Date().getMonth(); // 0-indexed
let selectedDateKey = getTodayKey();

function formatDateKey(year, monthIndex, day) {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

// Computed fresh on every call so an app left open past midnight stays correct.
function getTodayKey() {
  const now = new Date();
  return formatDateKey(now.getFullYear(), now.getMonth(), now.getDate());
}

// Draft of unsaved Breakfast / Lunch / Dinner inputs so a re-render
// (adding an expense, switching days, ...) never wipes what the user typed.
let mealDraft = null;

function getMealDraft() {
  if (!mealDraft || mealDraft.key !== selectedDateKey) {
    mealDraft = { key: selectedDateKey, values: {} };
  }
  return mealDraft;
}

function debounce(fn, delay) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

function loadCalendarLog() {
  try {
    const raw = localStorage.getItem(CALENDAR_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
  return {};
}

function saveCalendarLog(log) {
  try {
    localStorage.setItem(CALENDAR_STORAGE_KEY, JSON.stringify(log));
  } catch {
    // ignore storage errors
  }
}

let calendarLog = loadCalendarLog();

// ==========================================
// Helpers
// ==========================================
function formatTWD(amount) {
  return `NT$ ${Math.round(amount).toLocaleString("en-US")}`;
}

function formatHomeCurrency(twdAmount, currencyCode) {
  const cfg = CURRENCY_RATES[currencyCode] || CURRENCY_RATES.USD;
  const converted = twdAmount * cfg.ratePerTWD;
  return `${cfg.symbol}${converted.toLocaleString("en-US", {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  })} ${currencyCode}`;
}

function convertToTWD(amount, currencyCode) {
  if (!currencyCode || currencyCode === "TWD") return amount;
  const cfg = CURRENCY_RATES[currencyCode];
  if (!cfg || !cfg.ratePerTWD) return amount;
  return Math.round(amount / cfg.ratePerTWD);
}

function resolveItemCategory(item) {
  if (item.mealType && item.category === "Dining & Night Market") {
    return String(item.foodName || "").trim();
  }
  if (item.category === "Dining & Night Market") {
    return String(item.foodName || item.label || "").trim();
  }
  return item.category || "";
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ==========================================
// Natural-Language Expense Parser
// ==========================================
// Lower-case and collapse punctuation to spaces so "7-11", "hi-life" and
// "milk tea" can be matched as whole tokens instead of raw substrings
// (which made "team dinner" match the keyword "tea", etc.).
function normalizeTokens(text) {
  return ` ${String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
}

const NORMALIZED_CATEGORY_RULES = CATEGORY_RULES.map((rule) => ({
  category: rule.category,
  keywords: rule.keywords.map((kw) => normalizeTokens(kw).trim()),
}));

function classifyExpenseCategory(label) {
  const tokens = normalizeTokens(label);
  for (const rule of NORMALIZED_CATEGORY_RULES) {
    if (rule.keywords.some((kw) => tokens.includes(` ${kw} `))) {
      return rule.category;
    }
  }
  return "Other / Entertainment";
}

// Splits on new lines / semicolons / commas, but keeps commas that are part
// of a thousands separator ("rent 15,000" stays one chunk).
function splitExpenseChunks(rawText) {
  const chunks = [];
  for (const line of String(rawText).split(/[\n;]+/)) {
    let current = "";
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === ",") {
        const left = current.match(/(\d{1,3})$/);
        const right = line.slice(i + 1).match(/^(\d{3})(?!\d)/);
        // "15,000" -> keep as one number; "120,500" -> treat as two items
        const isThousands = left && right && Number(`${left[1]}${right[1]}`) < 100000;
        if (!isThousands) {
          chunks.push(current); // real item separator
          current = "";
          continue;
        }
      }
      current += ch;
    }
    chunks.push(current);
  }
  return chunks.map((c) => c.trim()).filter(Boolean);
}

const AMOUNT = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?`;
const CURRENCY = String.raw`(?:NT\$|TWD|US\$|RM|[€¥₩₱฿₫$])`;
const QUANTITY = String.raw`(?:x|×)\s*(\d+)`;

// "label ... 150", "bento 120 x2", "dinner: 350", "TRA train NT$440"
const EXPENSE_WITH_LABEL_RE = new RegExp(
  `^(.*?)\\s*(?:[-:–—]\\s*)?(?:${CURRENCY}\\s*)?(${AMOUNT})\\s*(?:${QUANTITY})?\\s*(?:NT\\$|TWD)?$`,
  "i"
);
// "NT$250 boba" or "1,500 rent" — currency / amount first, label after
const EXPENSE_WITH_TRAILING_LABEL_RE = new RegExp(
  `^${CURRENCY}?\\s*(${AMOUNT})\\s*(?:[-:–—]\\s*)?(.+)$`,
  "i"
);

function parseExpenseChunk(chunk) {
  let label = "";
  let rawAmount = "";
  let quantity = "";

  let match = chunk.match(EXPENSE_WITH_LABEL_RE);
  if (match) {
    label = match[1];
    rawAmount = match[2];
    quantity = match[3] || "";
  } else {
    match = chunk.match(EXPENSE_WITH_TRAILING_LABEL_RE);
    if (!match) return null;
    label = match[2];
    rawAmount = match[1];
  }

  const amount = Math.round(parseFloat(rawAmount.replace(/,/g, "")) * (Number(quantity) || 1));
  if (!Number.isFinite(amount) || amount <= 0) return null;

  label = label.replace(/[-:–—\s]+$/, "").trim() || "Misc Expense";
  return { label, amount, category: classifyExpenseCategory(label) };
}

function parseExpenseText(rawText) {
  if (!rawText || !rawText.trim()) return [];
  const items = [];
  for (const chunk of splitExpenseChunks(rawText)) {
    const item = parseExpenseChunk(chunk);
    if (item) items.push(item);
  }
  return items;
}

// ==========================================
// Core Budget & Local AI Engine
// ==========================================
function computeBudgetAnalysis(formData) {
  const fixedTotal = formData.fixedTotal;
  const parsedExpenses = parseExpenseText(formData.expenseText);
  const loggedTotal = parsedExpenses.reduce((sum, item) => sum + item.amount, 0);

  const remainingAfterFixedAndGoal = formData.income - fixedTotal - formData.savingsGoal;
  const safeDailySpend = Math.max(0, remainingAfterFixedAndGoal / 30);

  const benchmark = CITY_BENCHMARKS[formData.city]?.[formData.status] || CITY_BENCHMARKS.Hualien.student;
  const plannedLivingCost = fixedTotal + Math.max(0, formData.income - fixedTotal - formData.savingsGoal);
  const cityDiff = plannedLivingCost - benchmark.total;

  // Goal feasibility
  let goalStatus = "On Track";
  let goalClass = "ok";
  if (remainingAfterFixedAndGoal < 0) {
    goalStatus = "Deficit";
    goalClass = "danger";
  } else if (safeDailySpend < 250) {
    goalStatus = "Tight";
    goalClass = "warn";
  }

  // Generate local AI diagnosis & Taiwan tips
  const rentRatio = formData.income > 0 ? (formData.rent / formData.income) * 100 : 0;
  let summary = "";
  let summaryTone = "ok";

  if (remainingAfterFixedAndGoal < 0) {
    summaryTone = "status-danger";
    summary = `Warning: Fixed costs (${formatTWD(fixedTotal)}) + savings goal (${formatTWD(formData.savingsGoal)}) exceed your income by ${formatTWD(Math.abs(remainingAfterFixedAndGoal))}. Consider lowering your monthly savings target or cutting rent/variable costs.`;
  } else if (safeDailySpend < 280) {
    summaryTone = "status-warn";
    summary = `Your budget is tight: after fixed bills and your ${formatTWD(formData.savingsGoal)} goal, you have ${formatTWD(safeDailySpend)}/day for food and daily life. Focus on campus cafeterias and convenience store combos.`;
  } else {
    summaryTone = "ok";
    summary = `Healthy plan! After ${formatTWD(fixedTotal)} in fixed bills and saving ${formatTWD(formData.savingsGoal)} (${formatHomeCurrency(formData.savingsGoal, formData.homeCurrency)}), you have a comfortable ${formatTWD(safeDailySpend)}/day for food, social life, and extras.`;
  }

  const tips = buildTaiwanTips(formData, parsedExpenses, rentRatio, benchmark);

  return {
    formData,
    fixedTotal,
    parsedExpenses,
    loggedTotal,
    remainingAfterFixedAndGoal,
    safeDailySpend,
    benchmark,
    cityDiff,
    goalStatus,
    goalClass,
    summary,
    summaryTone,
    tips,
  };
}

function buildTaiwanTips(formData, parsedExpenses, rentRatio, benchmark) {
  const tips = [];

  if (rentRatio > 38) {
    tips.push(`Rent is ${rentRatio.toFixed(0)}% of your income (recommended ≤ 35%). Look for shared apartments (雅房/合租) or university dorms in ${formData.city}.`);
  } else {
    tips.push(`${formData.city} Benchmark: ${benchmark.note}`);
  }

  const hasDelivery = parsedExpenses.some((e) => /ubereats|foodpanda/i.test(e.label));
  if (hasDelivery) {
    tips.push("Delivery apps (UberEats/Foodpanda) add 25–40% in fees. Switching 3 deliveries/week to local bento (便當) or campus cafeteria saves ~NT$1,500/month.");
  }

  const hasCoffeeOrBoba = parsedExpenses.some((e) => e.category === "Convenience Store & Cafe");
  if (hasCoffeeOrBoba) {
    tips.push("Use 7-11 OPENPOINT / FamilyMart app buy-one-get-one or bulk coffee deals, and bring a reusable cup for the NT$5 drink discount across Taiwan.");
  }

  if (formData.city === "Taipei" || formData.city === "New Taipei") {
    tips.push("If you commute daily, get the NT$1,200 TPASS (基北北桃) for unlimited MRT, bus, YouBike (first 30 min), and local TRA rides.");
  } else if (formData.city === "Hualien") {
    tips.push("In Hualien, consider student TRA discounts or booking early-bird tickets for Taipei trips, and use PX Mart (全聯) after 7 PM for discounted fresh food.");
  } else {
    tips.push("Always scan Taiwan Uniform Invoices (發票) into the Cloud Invoice app (雲端發票)—foreigners with an ARC are eligible for lottery prizes!");
  }

  if (formData.savingsGoal > 0) {
    tips.push(`To send ${formatTWD(formData.savingsGoal)} (${formatHomeCurrency(formData.savingsGoal, formData.homeCurrency)}) home, compare legal remittance apps (e.g., Western Union, Wise, or bank wire) to avoid hidden FX markups.`);
  }

  return tips.slice(0, 4);
}

// ==========================================
// Rendering
// ==========================================
function renderAnalysis(analysis) {
  latestAnalysis = analysis;
  const { formData, fixedTotal, parsedExpenses, loggedTotal, remainingAfterFixedAndGoal, safeDailySpend, benchmark, cityDiff, goalStatus, summary, summaryTone, tips } = analysis;

  // KPIs
  document.getElementById("kpiDailySpend").textContent = formatTWD(safeDailySpend);
  document.getElementById("kpiDailyHome").textContent = `≈ ${formatHomeCurrency(safeDailySpend, formData.homeCurrency)} / day`;

  document.getElementById("kpiFlexBudget").textContent = formatTWD(remainingAfterFixedAndGoal);
  document.getElementById("kpiFlexSub").textContent =
    remainingAfterFixedAndGoal >= 0
      ? `≈ ${formatHomeCurrency(remainingAfterFixedAndGoal, formData.homeCurrency)} / mo`
      : "Over budget — adjust fixed or goal";

  document.getElementById("kpiGoalStatus").textContent = goalStatus;
  document.getElementById("kpiGoalSub").textContent = `Target: ${formatTWD(formData.savingsGoal)} (${formatHomeCurrency(formData.savingsGoal, formData.homeCurrency)})`;

  const diffSign = cityDiff > 0 ? "+" : "";
  document.getElementById("kpiCityCompare").textContent = `${diffSign}${formatTWD(cityDiff)}`;
  document.getElementById("kpiCitySub").textContent = `${formData.city} avg: ${formatTWD(benchmark.total)}/mo`;

  const incomeHint = document.getElementById("incomeConvertedHint");
  if (incomeHint) {
    if (formData.incomeCurrency && formData.incomeCurrency !== "TWD") {
      incomeHint.textContent = `Converted to ${formatTWD(formData.income)} for budgeting (approx. rate).`;
      incomeHint.classList.remove("hidden");
    } else {
      incomeHint.textContent = "";
      incomeHint.classList.add("hidden");
    }
  }

  document.getElementById("totalIncomeBadge").textContent =
    formData.incomeCurrency && formData.incomeCurrency !== "TWD"
      ? `Income: ${formatTWD(formData.income)} (${formData.rawIncome.toLocaleString("en-US")} ${formData.incomeCurrency})`
      : `Income: ${formatTWD(formData.income)}`;
  document.getElementById("loggedTotalBadge").textContent = `Logged: ${formatTWD(loggedTotal)}`;

  // Budget Breakdown Chart & Bars
  const flexAfterLogged = Math.max(0, remainingAfterFixedAndGoal - loggedTotal);
  const otherFixed = Math.max(0, fixedTotal - formData.rent);
  const segments = [
    { label: "Rent / Dorm", value: formData.rent, color: "#0f766e" },
    { label: "Other Fixed Bills", value: otherFixed, color: "#0284c7" },
    { label: "Logged Variable Expenses", value: loggedTotal, color: "#f59e0b" },
    { label: "Savings / Remittance Goal", value: formData.savingsGoal, color: "#16a34a" },
    { label: "Unallocated / Buffer", value: flexAfterLogged, color: "#94a3b8" },
  ];

  renderDonutChart(segments, formData.income, fixedTotal + loggedTotal);
  renderBreakdownBars(segments, formData.income);
  renderParsedExpensesTable(parsedExpenses);

  // AI Summary & Tips
  const summaryBox = document.getElementById("aiSummaryBox");
  summaryBox.className = `ai-summary ${summaryTone}`;
  summaryBox.textContent = summary;

  const tipsList = document.getElementById("taiwanTipsList");
  tipsList.innerHTML = tips.map((t) => `<li>${escapeHtml(t)}</li>`).join("");

  renderCalendarAndMonthlySummary();
}

// ==========================================
// Calendar & Monthly Summary Renderer
// ==========================================
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function renderCalendarAndMonthlySummary() {
  document.getElementById("calendarMonthLabel").textContent = `${MONTH_NAMES[calendarMonth]} ${calendarYear}`;

  const firstDayOfWeek = new Date(calendarYear, calendarMonth, 1).getDay();
  const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
  const todayKey = getTodayKey();

  const grid = document.getElementById("calendarGrid");
  let html = "";

  for (let i = 0; i < firstDayOfWeek; i++) {
    html += `<div class="cal-day cal-empty"></div>`;
  }

  let monthTotal = 0;
  let activeDays = 0;
  const categoryTotals = {};

  for (let day = 1; day <= daysInMonth; day++) {
    const key = formatDateKey(calendarYear, calendarMonth, day);
    const entries = calendarLog[key] || [];
    const daySum = entries.reduce((sum, item) => sum + item.amount, 0);

    if (daySum > 0) {
      monthTotal += daySum;
      activeDays += 1;
      for (const item of entries) {
        const cat = resolveItemCategory(item);
        if (cat) {
          categoryTotals[cat] = (categoryTotals[cat] || 0) + item.amount;
        }
      }
    }

    const isSelected = key === selectedDateKey;
    const isToday = key === todayKey;
    const classes = ["cal-day"];
    if (isToday) classes.push("cal-today");
    if (isSelected) classes.push("cal-selected");

    // WCAG 2.5.3 (axe label-content-name-mismatch): the cell's visible text
    // ("21 NT$215") must appear verbatim inside the accessible name, so the
    // label repeats that exact sequence after the full date.
    const amtText = daySum > 0 ? `NT$${daySum.toLocaleString("en-US")}` : "";
    const ariaLabel = `${MONTH_NAMES[calendarMonth]} ${day}, ${calendarYear}: ${day}${
      amtText ? ` ${amtText}` : ""
    }${daySum > 0 ? " spent" : ", no spending logged"}${isToday ? ", today" : ""}`;

    html += `
      <button type="button" class="${classes.join(" ")}" data-date="${key}"
        aria-label="${ariaLabel}" aria-pressed="${isSelected}"
        ${isToday ? 'aria-current="date"' : ""}>
        <span class="cal-num">${day}</span>
        ${daySum > 0 ? `<span class="cal-amt">${amtText}</span>` : ""}
      </button>
    `;
  }

  grid.innerHTML = html;
  grid.querySelectorAll("[data-date]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedDateKey = btn.dataset.date;
      renderCalendarAndMonthlySummary();
    });
  });

  renderSelectedDayPanel();
  renderMonthlySummaryStats(monthTotal, activeDays, categoryTotals);
}

function renderSelectedDayPanel() {
  document.getElementById("selectedDateLabel").textContent = selectedDateKey;
  const entries = calendarLog[selectedDateKey] || [];
  const dayTotal = entries.reduce((s, x) => s + x.amount, 0);
  document.getElementById("selectedDayTotal").textContent = formatTWD(dayTotal);

  // Sync fixed Breakfast / Lunch / Dinner inputs for this date.
  // Unsaved edits live in `mealDraft`, so a re-render never wipes them.
  const findMeal = (name) =>
    entries.find(
      (item) =>
        item.mealType === name ||
        item.label.toLowerCase() === name.toLowerCase() ||
        item.label.toLowerCase().startsWith(`${name.toLowerCase()}:`)
    );

  const draft = getMealDraft();
  const syncMealFields = (mealType, entry) => {
    const draftValue = draft.values[mealType];
    document.getElementById(`meal${mealType}Name`).value =
      draftValue !== undefined ? draftValue.name : entry?.foodName ?? "";
    document.getElementById(`meal${mealType}`).value =
      draftValue !== undefined ? draftValue.amount : entry?.amount ?? "";
  };

  syncMealFields("Breakfast", findMeal("Breakfast"));
  syncMealFields("Lunch", findMeal("Lunch"));
  syncMealFields("Dinner", findMeal("Dinner"));

  const listEl = document.getElementById("dayExpensesList");
  if (!entries.length) {
    listEl.innerHTML = `<p class="hint">No expenses logged for ${selectedDateKey}. Add one above!</p>`;
    return;
  }

  listEl.innerHTML = entries
    .map((item, idx) => {
      const cat = resolveItemCategory(item);
      const isMeal = Boolean(item.mealType || /^(Breakfast|Lunch|Dinner)(:|$)/i.test(item.label));
      const title = item.mealType || item.label;
      const subtitle = isMeal ? String(item.foodName || "").trim() : cat;
      const metaHtml = subtitle
        ? `<span class="day-expense-meta">${escapeHtml(subtitle)}</span>`
        : "";
      return `
      <div class="day-expense-item">
        <div class="day-expense-info">
          <span class="day-expense-title">${escapeHtml(title)}</span>
          ${metaHtml}
        </div>
        <div class="day-expense-right">
          <strong>${formatTWD(item.amount)}</strong>
          <button type="button" class="btn-del" data-del-idx="${idx}" aria-label="Delete item">&times;</button>
        </div>
      </div>
    `;
    })
    .join("");

  listEl.querySelectorAll("[data-del-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.delIdx);
      const updated = (calendarLog[selectedDateKey] || []).filter((_, i) => i !== idx);
      if (updated.length) {
        calendarLog[selectedDateKey] = updated;
      } else {
        delete calendarLog[selectedDateKey];
      }
      saveCalendarLog(calendarLog);
      renderCalendarAndMonthlySummary();
    });
  });
}

function renderMonthlySummaryStats(monthTotal, activeDays, categoryTotals) {
  const currency = latestAnalysis?.formData?.homeCurrency || "USD";
  const flexBudget = latestAnalysis?.remainingAfterFixedAndGoal ?? 0;
  const remainingFlex = flexBudget - monthTotal;

  document.getElementById("monthTotalSpent").textContent = formatTWD(monthTotal);
  document.getElementById("monthTotalHome").textContent = `≈ ${formatHomeCurrency(monthTotal, currency)}`;

  document.getElementById("monthRemainingFlex").textContent = formatTWD(remainingFlex);
  document.getElementById("monthBudgetStatus").textContent =
    remainingFlex >= 0 ? "Within monthly flex budget" : "Over monthly flex budget";

  const sortedCats = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);

  const avgDay = activeDays > 0 ? monthTotal / activeDays : 0;
  document.getElementById("monthAvgDay").textContent = formatTWD(avgDay);
  document.getElementById("monthDaysLogged").textContent = `${activeDays} ${activeDays === 1 ? "day" : "days"} logged`;

  const barsEl = document.getElementById("monthCategoryBars");
  if (!sortedCats.length) {
    barsEl.innerHTML = `<p class="hint">No expenses recorded in ${MONTH_NAMES[calendarMonth]} ${calendarYear} yet.</p>`;
    return;
  }

  const colors = ["#0f766e", "#0284c7", "#f59e0b", "#16a34a", "#8b5cf6", "#ec4899", "#64748b"];
  barsEl.innerHTML = sortedCats
    .map(([cat, amt], i) => {
      const pct = monthTotal > 0 ? Math.round((amt / monthTotal) * 100) : 0;
      const color = colors[i % colors.length];
      return `
        <div class="breakdown-item">
          <div class="breakdown-top">
            <span class="breakdown-name">
              <span class="swatch" style="background:${color}"></span>
              ${escapeHtml(cat)}
            </span>
            <span>${formatTWD(amt)} (${pct}%)</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%; background:${color}"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderDonutChart(segments, income, committedAmount) {
  const svg = document.getElementById("budgetChart");
  const total = segments.reduce((s, seg) => s + Math.max(0, seg.value), 0) || 1;
  const radius = 82;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  let circles = `<circle cx="110" cy="110" r="${radius}" fill="none" stroke="#e2e8f0" stroke-width="26"></circle>`;
  for (const seg of segments) {
    if (seg.value <= 0) continue;
    const portion = seg.value / total;
    const dash = portion * circumference;
    circles += `<circle cx="110" cy="110" r="${radius}" fill="none" stroke="${seg.color}" stroke-width="26" stroke-dasharray="${dash} ${circumference}" stroke-dashoffset="${-offset}"></circle>`;
    offset += dash;
  }

  svg.innerHTML = circles;
  const pct = income > 0 ? Math.min(999, Math.round((committedAmount / income) * 100)) : 0;
  document.getElementById("chartCenterValue").textContent = `${pct}%`;
}

function renderBreakdownBars(segments, income) {
  const denom = Math.max(income, segments.reduce((s, x) => s + x.value, 0), 1);
  const container = document.getElementById("breakdownList");

  container.innerHTML = segments
    .map((seg) => {
      const pct = Math.min(100, Math.round((seg.value / denom) * 100));
      return `
        <div class="breakdown-item">
          <div class="breakdown-top">
            <span class="breakdown-name">
              <span class="swatch" style="background:${seg.color}"></span>
              ${escapeHtml(seg.label)}
            </span>
            <span>${formatTWD(seg.value)} (${pct}%)</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%; background:${seg.color}"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

// Items from the Quick-Log panel that were already saved to the calendar,
// keyed by date + label + amount so re-running the analysis can't double-add.
const addedQuickLog = new Set();

function quickLogSignature(dateKey, item) {
  return `${dateKey}::${item.label}::${item.amount}`;
}

function renderParsedExpensesTable(expenses) {
  const container = document.getElementById("parsedExpensesContainer");
  if (!expenses.length) {
    container.innerHTML = `<p class="hint">No expenses detected yet. Try typing items like <em>"7-11 coffee 55, night market 150"</em>.</p>`;
    return;
  }

  const rows = expenses
    .map((item, idx) => {
      const alreadyAdded = addedQuickLog.has(quickLogSignature(selectedDateKey, item));
      return `
      <tr>
        <td>${escapeHtml(item.label)}</td>
        <td><span class="cat-tag">${escapeHtml(item.category)}</span></td>
        <td><strong>${formatTWD(item.amount)}</strong></td>
        <td>
          <button
            type="button"
            class="btn-chip"
            data-add-idx="${idx}"
            ${alreadyAdded ? "disabled" : ""}
            aria-label="${alreadyAdded ? "Already saved to" : "Save"} ${selectedDateKey}: ${escapeHtml(item.label)}"
          >${alreadyAdded ? "Added ✓" : "Add"}</button>
        </td>
      </tr>
    `;
    })
    .join("");

  container.innerHTML = `
    <p class="hint">Click <strong>Add</strong> to save an item into the calendar day shown above (${selectedDateKey}).</p>
    <table>
      <thead>
        <tr>
          <th>Item</th>
          <th>AI Category</th>
          <th>Amount</th>
          <th><span class="sr-only">Add to calendar</span>Calendar</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  container.querySelectorAll("[data-add-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = expenses[Number(btn.dataset.addIdx)];
      if (!item) return;
      const signature = quickLogSignature(selectedDateKey, item);
      if (addedQuickLog.has(signature)) return;

      calendarLog[selectedDateKey] = [
        ...(calendarLog[selectedDateKey] || []),
        { label: item.label, amount: item.amount, category: item.category },
      ];
      addedQuickLog.add(signature);
      saveCalendarLog(calendarLog);
      renderCalendarAndMonthlySummary();
      renderParsedExpensesTable(expenses);
    });
  });
}

// ==========================================
// Optional Gemini API Integration
// ==========================================
function getGeminiKey() {
  return sessionStorage.getItem("taiwan_money_gemini_key") || "";
}

function updateModeUI() {
  const hasKey = Boolean(getGeminiKey());
  const badge = document.getElementById("aiModeBadge");
  const modeText = document.getElementById("aiModeText");
  const advisorBadge = document.getElementById("advisorSourceBadge");

  if (hasKey) {
    badge.className = "mode-badge mode-gemini";
    modeText.textContent = "Gemini Live AI";
    advisorBadge.textContent = "Gemini Live AI";
  } else {
    badge.className = "mode-badge mode-local";
    modeText.textContent = "Smart Local AI";
    advisorBadge.textContent = "Smart Local AI";
  }
}

let geminiAbortController = null;
let geminiRequestId = 0;
const GEMINI_TIMEOUT_MS = 15000;

async function callGeminiAPI(promptText) {
  const apiKey = getGeminiKey();
  if (!apiKey) return null;

  // A newer call cancels the in-flight one so responses can't race.
  if (geminiAbortController) geminiAbortController.abort();
  const controller = new AbortController();
  geminiAbortController = controller;
  const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
      {
        method: "POST",
        // Key goes in a header, never in the URL (URLs end up in logs).
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }] }],
          generationConfig: { temperature: 0.5, maxOutputTokens: 350 },
        }),
        signal: controller.signal,
      }
    );

    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || null;
  } finally {
    clearTimeout(timeoutId);
    if (geminiAbortController === controller) geminiAbortController = null;
  }
}

async function enhanceWithGeminiIfEnabled(analysis) {
  if (!getGeminiKey()) return;

  const requestId = ++geminiRequestId;
  const summaryBox = document.getElementById("aiSummaryBox");
  const prevText = summaryBox.textContent;
  summaryBox.textContent = "Asking Gemini AI for personalized Taiwan advice...";

  const prompt = `You are a practical financial advisor for foreigners living in Taiwan.
User profile: ${analysis.formData.status} in ${analysis.formData.city}, income NT$${analysis.formData.income}/month, fixed costs NT$${analysis.fixedTotal}, savings goal NT$${analysis.formData.savingsGoal} (${analysis.formData.homeCurrency}), safe daily spend NT$${Math.round(analysis.safeDailySpend)}/day.
Recent expenses: ${analysis.formData.expenseText}
Give a concise 2-sentence assessment followed by 3 short bullet points with Taiwan-specific tips. Plain text only.`;

  try {
    const reply = await callGeminiAPI(prompt);
    if (requestId !== geminiRequestId) return; // superseded by a newer request
    if (reply) {
      const lines = reply
        .split("\n")
        .map((l) => l.replace(/^[-*•]\s*/, "").trim())
        .filter(Boolean);
      summaryBox.textContent = lines[0] || prevText;
      if (lines.length > 1) {
        document.getElementById("taiwanTipsList").innerHTML = lines
          .slice(1, 5)
          .map((t) => `<li>${escapeHtml(t)}</li>`)
          .join("");
      }
    } else {
      summaryBox.textContent = prevText;
    }
  } catch {
    // Seamless fallback to Smart Local AI so live demo never breaks
    if (requestId !== geminiRequestId) return;
    summaryBox.textContent = prevText;
  }
}

// ==========================================
// Interactive Q&A Engine
// ==========================================
function answerLocally(question, analysis) {
  const q = question.toLowerCase();
  const { formData, remainingAfterFixedAndGoal, safeDailySpend, benchmark } = analysis;

  // Check if user asks about affordability of a specific NT$ amount
  const numMatch = q.match(/(\d[\d,]*)/);
  if (numMatch && (q.includes("afford") || q.includes("trip") || q.includes("buy") || q.includes("cost"))) {
    const cost = parseInt(numMatch[1].replace(/,/g, ""), 10);
    const flexLeft = Math.max(0, remainingAfterFixedAndGoal - analysis.loggedTotal);
    const daysWorth = safeDailySpend > 0 ? (cost / safeDailySpend).toFixed(1) : "∞";
    if (cost <= flexLeft * 0.4) {
      return `Yes! ${formatTWD(cost)} fits comfortably in your remaining monthly buffer (${formatTWD(flexLeft)}). It equals about ${daysWorth} days of your daily spending budget.`;
    }
    return `${formatTWD(cost)} is ${daysWorth} days of your safe daily spend (${formatTWD(safeDailySpend)}/day). You can afford it if you pause non-essential spending for a few days or trim your ${formatTWD(formData.savingsGoal)} savings goal slightly this month.`;
  }

  if (q.includes("rent")) {
    const pct = formData.income > 0 ? Math.round((formData.rent / formData.income) * 100) : 0;
    const diff = formData.rent - benchmark.rent;
    const status = diff <= 0 ? `${formatTWD(Math.abs(diff))} below` : `${formatTWD(diff)} above`;
    return `Your rent (${formatTWD(formData.rent)}) is ${pct}% of your income and ${status} the typical ${formData.city} ${formData.status} average (${formatTWD(benchmark.rent)}).`;
  }

  if (q.includes("save") || q.includes("more")) {
    const asked = question.match(/(\d[\d,]*)/);
    const target = asked ? parseInt(asked[1].replace(/,/g, ""), 10) : 0;
    if (target > 0) {
      const perDay = Math.max(1, Math.round(target / 30));
      return `To save ${formatTWD(target)} more per month in ${formData.city}: (1) Skip one delivery order or cafe drink most days (≈${formatTWD(perDay)}/day), (2) Swap two restaurant meals a week for PX Mart groceries or campus cafeteria prices, and (3) Use TPASS/EasyCard commuter passes if you ride transit daily.`;
    }
    return `To save more per month in ${formData.city}: (1) Cut delivery/cafe drinks by ~NT$70/day (saves ~NT$2,100), (2) Use PX Mart evening discounts or student cafeterias, and (3) Use TPASS/EasyCard commuter passes if you ride transit daily.`;
  }

  return `Based on your ${formData.city} budget: your income is ${formatTWD(formData.income)}, fixed bills are ${formatTWD(analysis.fixedTotal)}, and your safe daily spend is ${formatTWD(safeDailySpend)}/day (${formatHomeCurrency(safeDailySpend, formData.homeCurrency)}). Try asking about a specific purchase (e.g., "Can I afford NT$2500?") or your rent!`;
}

let qaRequestId = 0;

async function handleQA(question) {
  if (!latestAnalysis) return;
  const requestId = ++qaRequestId;
  const answerEl = document.getElementById("qaAnswer");
  answerEl.classList.remove("hidden");
  answerEl.textContent = "Thinking...";

  if (getGeminiKey()) {
    try {
      const prompt = `Context: User is a ${latestAnalysis.formData.status} in ${latestAnalysis.formData.city}, Taiwan. Income NT$${latestAnalysis.formData.income}, fixed NT$${latestAnalysis.fixedTotal}, savings goal NT$${latestAnalysis.formData.savingsGoal}, safe daily spend NT$${Math.round(latestAnalysis.safeDailySpend)}.
Question: "${question}"
Give a helpful, concise 2-3 sentence answer in plain text.`;
      const reply = await callGeminiAPI(prompt);
      if (requestId !== qaRequestId) return; // a newer question owns the answer box
      if (reply) {
        answerEl.textContent = reply;
        return;
      }
    } catch {
      if (requestId !== qaRequestId) return;
      // Fallback to local Q&A
    }
  }

  answerEl.textContent = answerLocally(question, latestAnalysis);
}

function buildMonthlyPrintReport() {
  const monthName = MONTH_NAMES[calendarMonth];
  const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
  const formData = latestAnalysis?.formData || readFormData();
  const fixedTotal = formData.fixedTotal || 0;

  const dailyRows = [];
  const categoryTotals = {};
  let monthTrackedTotal = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const key = formatDateKey(calendarYear, calendarMonth, day);
    const entries = calendarLog[key] || [];
    for (const item of entries) {
      monthTrackedTotal += item.amount;
      const cat = resolveItemCategory(item);
      if (cat) {
        categoryTotals[cat] = (categoryTotals[cat] || 0) + item.amount;
      }
      dailyRows.push({
        date: key,
        label: item.label,
        category: cat,
        amount: item.amount,
      });
    }
  }

  const grandTotalSpent = fixedTotal + monthTrackedTotal;
  const netRemaining = formData.income - grandTotalSpent - formData.savingsGoal;

  const fixedTableRows = formData.fixedCosts.length
    ? formData.fixedCosts
        .map(
          (f) => `
        <tr>
          <td>${escapeHtml(f.name || "Fixed Cost")}</td>
          <td class="num">${formatTWD(f.amount)}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="2">No fixed monthly costs</td></tr>`;

  const catEntries = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);
  const catTableRows = catEntries.length
    ? catEntries
        .map(([cat, amt]) => {
          const pct = monthTrackedTotal > 0 ? Math.round((amt / monthTrackedTotal) * 100) : 0;
          return `
          <tr>
            <td>${escapeHtml(cat)}</td>
            <td class="num">${pct}%</td>
            <td class="num">${formatTWD(amt)}</td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="3">No daily expenses recorded this month</td></tr>`;

  const itemizedRows = dailyRows.length
    ? dailyRows
        .map(
          (r) => `
        <tr>
          <td>${r.date}</td>
          <td>${escapeHtml(r.label)}</td>
          <td>${escapeHtml(r.category)}</td>
          <td class="num">${formatTWD(r.amount)}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="4">No daily expenses recorded for ${monthName} ${calendarYear}.</td></tr>`;

  document.getElementById("printReport").innerHTML = `
    <div class="pdf-header">
      <div>
        <h1>${monthName} ${calendarYear} — Monthly Expense Summary</h1>
        <div>Taiwan AI Money Planner (${escapeHtml(formData.city)} &bull; ${escapeHtml(formData.status)})</div>
      </div>
      <div class="pdf-meta">
        Generated: ${new Date().toLocaleDateString("en-US")}<br/>
        Home Currency: ${escapeHtml(formData.homeCurrency)}
      </div>
    </div>

    <div class="pdf-summary-grid">
      <div class="pdf-stat">
        <span>Monthly Income</span>
        <strong>${formatTWD(formData.income)}</strong>
      </div>
      <div class="pdf-stat">
        <span>Fixed + Tracked Spent</span>
        <strong>${formatTWD(grandTotalSpent)}</strong>
      </div>
      <div class="pdf-stat">
        <span>Savings Goal</span>
        <strong>${formatTWD(formData.savingsGoal)}</strong>
      </div>
      <div class="pdf-stat">
        <span>Remaining Balance</span>
        <strong>${formatTWD(netRemaining)}</strong>
      </div>
    </div>

    <div class="pdf-section-title">1. Fixed Monthly Costs (Total: ${formatTWD(fixedTotal)})</div>
    <table class="pdf-table">
      <thead>
        <tr><th>Item</th><th class="num">Amount (TWD)</th></tr>
      </thead>
      <tbody>${fixedTableRows}</tbody>
    </table>

    <div class="pdf-section-title">2. Daily Spending by Category (Total: ${formatTWD(monthTrackedTotal)} &approx; ${formatHomeCurrency(monthTrackedTotal, formData.homeCurrency)})</div>
    <table class="pdf-table">
      <thead>
        <tr><th>Category</th><th class="num">Share</th><th class="num">Amount (TWD)</th></tr>
      </thead>
      <tbody>${catTableRows}</tbody>
    </table>

    <div class="pdf-section-title">3. Full Itemized Expenses (${dailyRows.length} items)</div>
    <table class="pdf-table">
      <thead>
        <tr><th>Date</th><th>What You Spent On</th><th>Category</th><th class="num">Amount (TWD)</th></tr>
      </thead>
      <tbody>${itemizedRows}</tbody>
    </table>
  `;
}

// ==========================================
// Form & Event Wiring
// ==========================================
const FIXED_COSTS_STORAGE_KEY = "taiwan_money_fixed_v1";

function loadFixedCosts() {
  try {
    const raw = localStorage.getItem(FIXED_COSTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [
    { name: "Rent / Dorm", amount: 5500 },
    { name: "Phone & Utilities", amount: 800 },
  ];
}

function saveFixedCosts(items) {
  try {
    localStorage.setItem(FIXED_COSTS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

let fixedCosts = loadFixedCosts();

function renderFixedCosts() {
  const container = document.getElementById("fixedCostsList");
  if (!fixedCosts.length) {
    container.innerHTML = `<p class="hint">No fixed monthly costs added. Click "+ Add Item" if needed.</p>`;
    return;
  }

  container.innerHTML = fixedCosts
    .map(
      (item, idx) => `
      <div class="fixed-cost-row">
        <input
          type="text"
          class="fixed-name-input"
          data-idx="${idx}"
          value="${escapeHtml(item.name)}"
          placeholder="Cost name (e.g. Rent)"
        />
        <input
          type="number"
          class="fixed-amt-input"
          data-idx="${idx}"
          min="0"
          step="1"
          value="${item.amount}"
          placeholder="NTD"
        />
        <button type="button" class="btn-del fixed-del-btn" data-idx="${idx}" aria-label="Remove fixed cost">&times;</button>
      </div>
    `
    )
    .join("");

  container.querySelectorAll(".fixed-name-input").forEach((input) => {
    input.addEventListener("input", () => {
      fixedCosts[Number(input.dataset.idx)].name = input.value;
      saveFixedCosts(fixedCosts);
      autoRunAnalysis();
    });
  });

  container.querySelectorAll(".fixed-amt-input").forEach((input) => {
    input.addEventListener("input", () => {
      fixedCosts[Number(input.dataset.idx)].amount = Math.max(0, Number(input.value) || 0);
      saveFixedCosts(fixedCosts);
      autoRunAnalysis();
    });
  });

  container.querySelectorAll(".fixed-del-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      fixedCosts = fixedCosts.filter((_, i) => i !== Number(btn.dataset.idx));
      saveFixedCosts(fixedCosts);
      renderFixedCosts();
      autoRunAnalysis();
    });
  });
}

function readFormData() {
  const rawIncome = Math.max(0, Number(document.getElementById("income").value) || 0);
  const incomeCurrency = document.getElementById("incomeCurrency").value;
  const rawSavings = Math.max(0, Number(document.getElementById("savingsGoal").value) || 0);
  const savingsCurrency = document.getElementById("savingsCurrency").value;
  const fixedTotal = fixedCosts.reduce((sum, item) => sum + Math.max(0, Number(item.amount) || 0), 0);
  const rent = fixedCosts
    .filter((item) => /rent|dorm|房租|住宿/i.test(item.name))
    .reduce((sum, item) => sum + Math.max(0, Number(item.amount) || 0), 0);

  return {
    city: document.getElementById("city").value,
    status: document.getElementById("status").value,
    income: convertToTWD(rawIncome, incomeCurrency),
    incomeCurrency,
    rawIncome,
    homeCurrency: document.getElementById("homeCurrency").value,
    fixedCosts: fixedCosts.map((c) => ({ ...c })),
    fixedTotal,
    rent,
    savingsGoal: convertToTWD(rawSavings, savingsCurrency),
    savingsCurrency,
    expenseText: document.getElementById("expenseText").value,
  };
}

function applyPreset(key) {
  const p = PRESETS[key];
  if (!p) return;
  document.getElementById("city").value = p.city;
  document.getElementById("status").value = p.status;
  document.getElementById("income").value = p.income;
  document.getElementById("incomeCurrency").value = p.incomeCurrency || "TWD";
  document.getElementById("homeCurrency").value = p.homeCurrency;
  fixedCosts = p.fixedCosts.map((c) => ({ ...c }));
  saveFixedCosts(fixedCosts);
  renderFixedCosts();
  document.getElementById("savingsGoal").value = p.savingsGoal;
  document.getElementById("savingsCurrency").value = "TWD";
  document.getElementById("expenseText").value = p.expenseText;
  runAnalysis({ enhance: true });
}

// Recomputes the dashboard without touching the Gemini API (used while typing).
const autoRunAnalysis = debounce(() => runAnalysis(), 400);

async function runAnalysis({ enhance = false } = {}) {
  const analysis = computeBudgetAnalysis(readFormData());
  renderAnalysis(analysis);
  if (enhance) await enhanceWithGeminiIfEnabled(analysis);
}

document.addEventListener("DOMContentLoaded", () => {
  renderFixedCosts();
  updateModeUI();
  runAnalysis({ enhance: true });

  document.getElementById("addFixedCostBtn").addEventListener("click", () => {
    fixedCosts.push({ name: "", amount: 0 });
    saveFixedCosts(fixedCosts);
    renderFixedCosts();
    autoRunAnalysis();
  });

  document.getElementById("plannerForm").addEventListener("submit", (e) => {
    e.preventDefault();
    runAnalysis({ enhance: true });
  });

  // Live recompute: KPIs / chart / summary update as the user types,
  // instead of only after pressing "Generate AI Money Plan".
  ["income", "expenseText", "savingsGoal"].forEach((id) => {
    document.getElementById(id).addEventListener("input", autoRunAnalysis);
  });
  ["city", "status", "homeCurrency"].forEach((id) => {
    document.getElementById(id).addEventListener("change", autoRunAnalysis);
  });

  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => applyPreset(btn.dataset.preset));
  });

  document.getElementById("qaForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("qaInput");
    if (input.value.trim()) handleQA(input.value.trim());
  });

  document.querySelectorAll(".qa-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("qaInput").value = btn.dataset.q;
      handleQA(btn.dataset.q);
    });
  });

  // Calendar navigation (keeps the selected day-of-month when possible)
  const goToMonth = (delta) => {
    const currentDay = Number(selectedDateKey.slice(8, 10)) || 1;
    let month = calendarMonth + delta;
    let year = calendarYear;
    if (month < 0) {
      month = 11;
      year -= 1;
    } else if (month > 11) {
      month = 0;
      year += 1;
    }
    calendarMonth = month;
    calendarYear = year;
    const daysInTarget = new Date(year, month + 1, 0).getDate();
    selectedDateKey = formatDateKey(year, month, Math.min(currentDay, daysInTarget));
    renderCalendarAndMonthlySummary();
  };

  document.getElementById("prevMonthBtn").addEventListener("click", () => goToMonth(-1));
  document.getElementById("nextMonthBtn").addEventListener("click", () => goToMonth(1));

  document.getElementById("incomeCurrency").addEventListener("change", autoRunAnalysis);
  document.getElementById("savingsCurrency").addEventListener("change", autoRunAnalysis);

  // Keep the meal draft in sync while the user types
  ["Breakfast", "Lunch", "Dinner"].forEach((mealType) => {
    const sync = () => {
      const draft = getMealDraft();
      draft.values[mealType] = {
        name: document.getElementById(`meal${mealType}Name`).value,
        amount: document.getElementById(`meal${mealType}`).value,
      };
    };
    document.getElementById(`meal${mealType}Name`).addEventListener("input", sync);
    document.getElementById(`meal${mealType}`).addEventListener("input", sync);
  });

  document.getElementById("dayMealsForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const mealsConfig = [
      {
        mealType: "Breakfast",
        foodName: document.getElementById("mealBreakfastName").value.trim(),
        amount: Math.round(Number(document.getElementById("mealBreakfast").value) || 0),
      },
      {
        mealType: "Lunch",
        foodName: document.getElementById("mealLunchName").value.trim(),
        amount: Math.round(Number(document.getElementById("mealLunch").value) || 0),
      },
      {
        mealType: "Dinner",
        foodName: document.getElementById("mealDinnerName").value.trim(),
        amount: Math.round(Number(document.getElementById("mealDinner").value) || 0),
      },
    ];

    const mealTypeNames = mealsConfig.map((m) => m.mealType);
    const existing = (calendarLog[selectedDateKey] || []).filter(
      (item) => !mealTypeNames.includes(item.mealType) && !mealTypeNames.includes(item.label)
    );

    const mealEntries = mealsConfig
      .filter((m) => m.amount > 0)
      .map((m) => ({
        mealType: m.mealType,
        foodName: m.foodName,
        label: m.mealType,
        amount: m.amount,
        category: m.foodName || "",
      }));

    const combined = [...mealEntries, ...existing];
    if (combined.length) {
      calendarLog[selectedDateKey] = combined;
    } else {
      delete calendarLog[selectedDateKey];
    }
    saveCalendarLog(calendarLog);
    mealDraft = null; // saved — drop the draft so values come from the log again
    renderCalendarAndMonthlySummary();
  });

  document.getElementById("dayExpenseForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const nameInput = document.getElementById("dayExpenseName");
    const amountInput = document.getElementById("dayExpenseAmount");
    const label = nameInput.value.trim();
    const amount = Math.round(Number(amountInput.value) || 0);
    if (!label || amount <= 0) return;

    const entry = {
      label,
      amount,
      category: classifyExpenseCategory(label),
    };
    calendarLog[selectedDateKey] = [...(calendarLog[selectedDateKey] || []), entry];
    saveCalendarLog(calendarLog);
    nameInput.value = "";
    amountInput.value = "";
    renderCalendarAndMonthlySummary();
  });

  document.getElementById("printMonthPdfBtn").addEventListener("click", () => {
    buildMonthlyPrintReport();
    window.print();
  });

  // Modal controls
  const modal = document.getElementById("apiModal");
  const keyInput = document.getElementById("geminiKeyInput");
  let modalReturnFocus = null;

  const openModal = () => {
    modalReturnFocus = document.activeElement;
    keyInput.value = getGeminiKey();
    modal.classList.remove("hidden");
    keyInput.focus();
    keyInput.select();
  };

  const closeModal = () => {
    if (modal.classList.contains("hidden")) return;
    modal.classList.add("hidden");
    if (modalReturnFocus && typeof modalReturnFocus.focus === "function") {
      modalReturnFocus.focus();
    }
  };

  document.getElementById("openApiModalBtn").addEventListener("click", openModal);
  document.getElementById("closeModalBtn").addEventListener("click", closeModal);
  document.getElementById("closeModalBackdrop").addEventListener("click", closeModal);

  document.addEventListener("keydown", (e) => {
    if (modal.classList.contains("hidden")) return;
    if (e.key === "Escape") {
      closeModal();
      return;
    }
    if (e.key === "Tab") {
      // Simple focus trap: keep Tab cycling inside the dialog
      const focusable = [...modal.querySelectorAll("button, input, select, textarea, a[href]")].filter(
        (el) => !el.disabled && el.offsetParent !== null
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  document.getElementById("saveApiBtn").addEventListener("click", () => {
    const val = document.getElementById("geminiKeyInput").value.trim();
    if (val) {
      sessionStorage.setItem("taiwan_money_gemini_key", val);
    } else {
      sessionStorage.removeItem("taiwan_money_gemini_key");
    }
    updateModeUI();
    closeModal();
    runAnalysis({ enhance: true });
  });

  document.getElementById("clearApiBtn").addEventListener("click", () => {
    sessionStorage.removeItem("taiwan_money_gemini_key");
    document.getElementById("geminiKeyInput").value = "";
    updateModeUI();
    closeModal();
    runAnalysis({ enhance: true });
  });
});

/**
 * script.js - Main script for the Iron Man Planner.
 *
 * Contains the popup system, toasts, greeting and weather, day popup, task
 * form, calorie sidebar, streaks, save/load and the options menu.
 * Data helpers (tasks, dates, streak maths) live in testedFunctions.js.
 */

/* ========================================================================= */
/* Popup system                                                              */
/* ========================================================================= */

let lastFocusedElement = null;
let popupCloseHook = null; // runs once when the popup closes (used by confirm + theme builder)

/**
 * Opens the shared popup with the given HTML.
 * Adds the close button, moves keyboard focus into the popup and sets its label.
 * Parameter: {string} html - Content of the popup body.
 * Parameter: {{label?: string, size?: "small"|"wide"}} options
 */
function showPopup(html, options) {
  const settings = options || {};
  const popup = document.getElementById("popup");
  const wasOpen = popup.style.display === "block";

  if (!wasOpen) lastFocusedElement = document.activeElement;

  document.getElementById("popup-content").innerHTML = `
    <button type="button" id="popup-close-btn" class="close-btn" aria-label="Close">&times;</button>
    ${html}
  `;

  popup.classList.toggle("popup-small", settings.size === "small");
  popup.classList.toggle("popup-wide", settings.size === "wide");
  popup.setAttribute("aria-label", settings.label || "Dialog");
  popup.style.display = "block";
  document.getElementById("overlay-bg").style.display = "block";
  document.body.classList.add("popup-open");

  document.getElementById("popup-close-btn").addEventListener("click", closePopup);

  const firstField = popup.querySelector("input:not([type=hidden]):not([type=radio]), textarea, select");
  (firstField || document.getElementById("popup-close-btn")).focus({ preventScroll: true });
}

/**
 * Closes the currently open popup and hides the overlay.
 */
function closePopup() {
  const hook = popupCloseHook;
  popupCloseHook = null;
  if (hook) hook();

  document.getElementById("popup").style.display = "none";
  document.getElementById("overlay-bg").style.display = "none";
  document.body.classList.remove("popup-open");

  if (lastFocusedElement && document.contains(lastFocusedElement)) {
    lastFocusedElement.focus({ preventScroll: true });
  }
  lastFocusedElement = null;
}

function isPopupOpen() {
  return document.getElementById("popup").style.display === "block";
}

/**
 * Asks the person to confirm an action. Resolves true (confirmed) or false
 * (cancelled, or the popup was dismissed some other way).
 */
function confirmAction(options) {
  const { title, message, confirmLabel = "Confirm", danger = false } = options;
  return new Promise((resolve) => {
    let decided = false;
    const finish = (answer) => {
      if (decided) return;
      decided = true;
      resolve(answer);
    };

    showPopup(
      `
      <div class="confirm-dialog">
        <h2 class="popup-title">${escapeHtml(title)}</h2>
        <p>${escapeHtml(message)}</p>
        <div class="form-actions">
          <button type="button" id="confirm-cancel" class="btn btn-ghost">Cancel</button>
          <button type="button" id="confirm-ok" class="btn ${danger ? "btn-danger" : "btn-primary"}">${escapeHtml(confirmLabel)}</button>
        </div>
      </div>`,
      { label: title, size: "small" }
    );

    popupCloseHook = () => finish(false);
    document.getElementById("confirm-cancel").addEventListener("click", closePopup);
    document.getElementById("confirm-ok").addEventListener("click", () => {
      finish(true);
      popupCloseHook = null;
      closePopup();
    });
  });
}

/* Escape closes things; Tab stays inside the popup while it is open. */
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (isPopupOpen()) closePopup();
    closeOptionsMenu();
    return;
  }

  if (event.key === "Tab" && isPopupOpen()) {
    const focusable = Array.from(
      document
        .getElementById("popup")
        .querySelectorAll("button, [href], input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex='-1'])")
    ).filter((el) => !el.disabled && el.offsetParent !== null);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});

/* ========================================================================= */
/* Toasts                                                                    */
/* ========================================================================= */

/**
 * Displays a short notification at the bottom of the screen.
 * Parameter: {string} message - The message to display.
 */
function showToast(message) {
  let region = document.getElementById("toast-region");
  if (!region) {
    region = document.createElement("div");
    region.id = "toast-region";
    region.className = "toast-region";
    region.setAttribute("aria-live", "polite");
    document.body.appendChild(region);
  }

  // Never stack more than three; drop the oldest
  while (region.children.length >= 3) region.firstElementChild.remove();

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  region.appendChild(toast);

  // Next frame so the transition runs
  requestAnimationFrame(() => toast.classList.add("show"));

  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

/* ========================================================================= */
/* Greeting and weather                                                      */
/* ========================================================================= */

// Flagstaff, AZ. Change these to move the weather somewhere else.
const WEATHER_LATITUDE = 35.105;
const WEATHER_LONGITUDE = -111.3712;

// Open-Meteo "WMO" weather codes
const WEATHER_DESCRIPTIONS = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Freezing fog",
  51: "Light drizzle",
  53: "Drizzle",
  55: "Heavy drizzle",
  56: "Freezing drizzle",
  57: "Freezing drizzle",
  61: "Light rain",
  63: "Rain",
  65: "Heavy rain",
  66: "Freezing rain",
  67: "Freezing rain",
  71: "Light snow",
  73: "Snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Light showers",
  81: "Showers",
  82: "Heavy showers",
  85: "Snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with hail",
  99: "Thunderstorm with hail",
};

let latestWeather = null; // { temperature, description } or false if the fetch failed

function getGreeting(hour) {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 18) return "Good afternoon";
  if (hour >= 18 && hour < 22) return "Good evening";
  return "Good night";
}

/** Draws the greeting box from the clock and the last weather result. */
function renderGreeting() {
  const container = document.getElementById("weather-info");
  if (!container) return;

  const now = new Date();
  const time = fixTime(`${now.getHours()}:${now.getMinutes()}`);
  const dateLabel = now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  let weatherLine = "Loading weather...";
  if (latestWeather) {
    weatherLine = `${Math.round(latestWeather.temperature)}°F, ${latestWeather.description}`;
  } else if (latestWeather === false) {
    weatherLine = "Weather unavailable right now";
  }

  container.innerHTML = `
    <p class="greeting">${getGreeting(now.getHours())}</p>
    <p class="greeting-date">${escapeHtml(dateLabel)} &middot; ${escapeHtml(time)}</p>
    <p class="weather-line">${escapeHtml(weatherLine)}</p>
  `;
}

/**
 * Fetches the current weather and redraws the greeting.
 * Shows a short message if the fetch fails.
 */
async function updateGreetingAndWeather() {
  renderGreeting();
  try {
    const response = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${WEATHER_LATITUDE}&longitude=${WEATHER_LONGITUDE}&current_weather=true&temperature_unit=fahrenheit`
    );
    if (!response.ok) throw new Error(`Weather request failed: ${response.status}`);
    const data = await response.json();
    latestWeather = {
      temperature: data.current_weather.temperature,
      description: WEATHER_DESCRIPTIONS[data.current_weather.weathercode] || "Unknown conditions",
    };
  } catch (error) {
    latestWeather = false;
  }
  renderGreeting();
}

/* ========================================================================= */
/* Day popup                                                                 */
/* ========================================================================= */

/**
 * Opens a popup for a specific day: rating, calories, logged meals and tasks.
 * Parameter: {number} day - The day of the month to display.
 */
function openPopup(day) {
  const dateString = generateDateString(day);
  const date = new Date(onScreenDate.getFullYear(), onScreenDate.getMonth(), day);
  const title = date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const status = localStorage.getItem(`${dateString}-stat`);
  const canRate = isRatableDay(date);
  const goal = parseInt(localStorage.getItem("dailyCalorieGoal"), 10) || 0;
  const calories = getCaloriesForDate(dateString);

  const meals = typeof getLoggedMealsForDate === "function" ? getLoggedMealsForDate(dateString) : [];
  const mealsHtml = meals.length
    ? `<h3>Meals logged</h3>
       <ul class="meal-list">${meals
         .map((m) => `<li><span>${escapeHtml(m.name)}</span><span>${escapeHtml(m.calories)} kcal</span></li>`)
         .join("")}</ul>`
    : "";

  const ratingButton = (value, label) => `
    <button type="button" id="status-${value}" class="status-btn ${value}${status === value ? " selected" : ""}"
      aria-pressed="${status === value}" ${canRate ? "" : "disabled"}>${label}</button>`;

  showPopup(
    `
    <div class="day-popup">
      <h2 class="popup-title" id="popup-title">${escapeHtml(title)}</h2>
      <div class="day-grid">
        <div class="day-side">
          <h3>How did the day go?</h3>
          <div class="rating-group" role="group" aria-label="Rate this day">
            ${ratingButton("good", "Good")}
            ${ratingButton("decent", "Decent")}
            ${ratingButton("bad", "Bad")}
          </div>
          <p class="hint">${canRate ? "Only good days keep your streak going." : "You can rate today and yesterday."}</p>

          <h3>Calories</h3>
          <p class="calorie-readout"><span id="calories-${dateString}">${calories}</span> kcal${
            goal ? ` <span class="muted">of ${goal}</span>` : ""
          }</p>
          <div class="stepper">
            <button type="button" id="calories-minus-${day}" class="btn btn-secondary btn-sm" aria-label="Subtract 100 calories">&minus;100</button>
            <button type="button" id="calories-plus-${day}" class="btn btn-secondary btn-sm" aria-label="Add 100 calories">+100</button>
          </div>
          ${mealsHtml}
        </div>
        <div class="day-main">
          <div class="section-head">
            <h3>Tasks</h3>
            <button type="button" id="day-add-task" class="btn btn-secondary btn-sm">Add task</button>
          </div>
          <div class="task-Area" id="task-Area"></div>
        </div>
      </div>
    </div>`,
    { label: title, size: "wide" }
  );

  ["good", "decent", "bad"].forEach((value) => {
    document.getElementById(`status-${value}`).addEventListener("click", () => setDayStatus(day, value));
  });
  document.getElementById(`calories-plus-${day}`).addEventListener("click", () => updateCalories(day, 100));
  document.getElementById(`calories-minus-${day}`).addEventListener("click", () => updateCalories(day, -100));
  document
    .getElementById("day-add-task")
    .addEventListener("click", () => addTaskPopup(undefined, undefined, undefined, undefined, undefined, undefined, dateString));

  populateTaskArea(day);
}

/** Days that can be rated: today and yesterday. */
function isRatableDay(date) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);
  return target.getTime() === today.getTime() || target.getTime() === yesterday.getTime();
}

/**
 * Sets the status (good/decent/bad) for a day, restricting to today or yesterday.
 * Parameter: {number} day - The day of the month.
 * Parameter: {string} status - The status to set ("good", "decent", "bad").
 */
function setDayStatus(day, status) {
  const dateString = generateDateString(day);
  const inputDate = new Date(onScreenDate.getFullYear(), onScreenDate.getMonth(), day);

  if (isRatableDay(inputDate)) {
    localStorage.setItem(`${dateString}-stat`, status);
    closePopup();
    generateCalendar(onScreenDate);
    updateStreak();
    showToast(`Day marked ${status}`);
  } else {
    showToast("You can only rate today and yesterday");
  }
}

/**
 * Populates the task area in the day popup with that day's tasks.
 * Parameter: {number} numb - The day of the month.
 */
function populateTaskArea(numb) {
  const dateString = generateDateString(numb);
  const area = document.getElementById("task-Area");
  const tasks = getTasksForDate(dateString);

  if (tasks.length === 0) {
    area.innerHTML = `<p class="empty-note">Nothing planned. Add a task to start the day with a plan.</p>`;
    return;
  }

  tasks.forEach((task) => {
    const row = document.createElement("article");
    row.className = "task-Long";
    row.innerHTML = `
      <p class="task-row-time times">${escapeHtml(task.time)}</p>
      <div class="task-row-body">
        <p class="task-row-title">${escapeHtml(task.title)}</p>
        ${task.addy ? `<p class="task-row-meta">${escapeHtml(task.addy)}</p>` : ""}
        ${task.desc ? `<p class="task-row-desc">${escapeHtml(task.desc)}</p>` : ""}
      </div>
      <div class="task-row-actions">
        <button type="button" class="btn btn-ghost btn-sm edit-Task" id="edit-${dateString}-task${task.index}">Edit</button>
        <button type="button" class="btn btn-ghost btn-sm remove-Task" id="remove-${dateString}-task${task.index}">Remove</button>
      </div>
    `;
    area.appendChild(row);

    document
      .getElementById(`edit-${dateString}-task${task.index}`)
      .addEventListener("click", () => editTaskSetUp(dateString, task.index));
    document.getElementById(`remove-${dateString}-task${task.index}`).addEventListener("click", () => {
      removeTask(dateString, task.index);
      showToast("Task removed");
      openPopup(numb);
    });
  });
}

/* ========================================================================= */
/* Add / edit task                                                           */
/* ========================================================================= */

/**
 * Sets up the task edit popup with existing task data.
 * Parameter: {string} when - The date string of the task.
 * Parameter: {number} which - The task number to edit.
 */
function editTaskSetUp(when, which) {
  const title = localStorage.getItem(`${when}-task${which}`);
  const desc = localStorage.getItem(`${when}-desc${which}`);
  const fakeTime = localStorage.getItem(`${when}-time${which}`);
  const addy = localStorage.getItem(`${when}-addy${which}`);

  addTaskPopup(title, desc, when, timeTo24Hour(fakeTime), addy, which);
}

/**
 * Opens a popup for adding or editing a task.
 * Parameter: {string} title - The task title.
 * Parameter: {string} desc - The task description.
 * Parameter: {string} date - The task date (only when editing).
 * Parameter: {string} time - The task time as 24-hour "HH:MM".
 * Parameter: {string} addy - The task address.
 * Parameter: {number} task - The task slot being edited (0 for new).
 * Parameter: {string} presetDate - Date to pre-fill for a new task.
 */
function addTaskPopup(title, desc, date, time, addy, task, presetDate) {
  const givenTitle = title || "";
  const givenDesc = desc || "";
  const givenTime = time || "";
  const givenAddy = addy || "";
  const givenTask = task || 0;
  const editing = Boolean(givenTask);
  const dateValue = date || presetDate || formatLocalDate(new Date());

  showPopup(
    `
    <h2 class="popup-title">${editing ? "Edit task" : "New task"}</h2>
    <form id="task-form" class="stack-form">
      <div class="field">
        <label for="title">Title</label>
        <input type="text" id="title" name="title" maxlength="40" class="input" required value="${escapeHtml(givenTitle)}">
      </div>
      <div class="field">
        <label for="desc">Description <span class="muted">(optional)</span></label>
        <textarea id="desc" name="desc" rows="4" maxlength="200" class="input">${escapeHtml(givenDesc)}</textarea>
      </div>
      <div class="field-row">
        <div class="field">
          <label for="date">Date</label>
          <input type="date" id="date" name="date" value="${escapeHtml(dateValue)}" class="input" required>
        </div>
        <div class="field">
          <label for="time">Time</label>
          <input type="time" id="time" name="time" value="${escapeHtml(givenTime)}" class="input" required>
        </div>
      </div>
      <div class="field">
        <label for="location">Where <span class="muted">(optional)</span></label>
        <input type="text" id="location" name="location" value="${escapeHtml(givenAddy)}" class="input">
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-ghost" id="task-cancel">Cancel</button>
        <input type="submit" value="${editing ? "Save changes" : "Add task"}" id="pushTask" class="btn btn-primary">
      </div>
    </form>`,
    { label: editing ? "Edit task" : "New task" }
  );

  document.getElementById("task-cancel").addEventListener("click", closePopup);
  document.getElementById("task-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const newDate = document.getElementById("date").value;
    if (addTask(givenTask, date)) {
      closePopup();
      showMonthOf(newDate);
      updateOnScreen(0);
      populateUpcomingEvents();
      showToast(editing ? "Task updated" : "Task added");
    } else {
      showToast("Add a title, date and time first");
    }
  });
}

/* ========================================================================= */
/* Streaks                                                                   */
/* ========================================================================= */

/**
 * Recalculates and shows the streak of consecutive "good" days.
 */
function updateStreak() {
  const streak = calculateStreak();
  localStorage.setItem("streak", streak);
  document.getElementById("streak-count").textContent = streak;
  setHighestStreak(streak);
  renderStreakChain();
}

/**
 * Updates the highest streak if the current streak exceeds it.
 * Parameter: {number} streakCount - The current streak count.
 */
function setHighestStreak(streakCount) {
  const currentHigh = parseInt(localStorage.getItem("streak-High"), 10);
  if (isNaN(currentHigh) || streakCount > currentHigh) {
    localStorage.setItem("streak-High", streakCount);
  }
  document.getElementById("peak-streak").textContent = localStorage.getItem("streak-High");
}

/**
 * Draws the last 14 days as a chain of links, colored by how each day was rated.
 */
function renderStreakChain() {
  const chain = document.getElementById("streak-chain");
  if (!chain) return;
  chain.innerHTML = "";

  const today = new Date();
  for (let offset = 13; offset >= 0; offset--) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const status = localStorage.getItem(`${formatLocalDate(day)}-stat`);
    const link = document.createElement("span");
    link.className = `chain-link${status ? ` ${status}` : ""}${offset === 0 ? " today" : ""}`;
    link.title = `${day.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}: ${
      status || "not rated"
    }`;
    chain.appendChild(link);
  }
}

/* ========================================================================= */
/* Data clean-up                                                             */
/* ========================================================================= */

/**
 * Deletes every saved item after the person confirms.
 * (Kept under the old name `clearCookies` as an alias.)
 */
async function resetAllData() {
  const confirmed = await confirmAction({
    title: "Reset all data?",
    message:
      "This deletes every task, meal, workout, routine, rating and setting stored in this browser. Save to a file first if you want a backup.",
    confirmLabel: "Delete everything",
    danger: true,
  });
  if (!confirmed) return;

  localStorage.clear();
  renderAll();
  showToast("All data has been cleared");
}
const clearCookies = resetAllData;

/**
 * Removes dated items (tasks, ratings, calories, meals) older than 6 months after confirmation.
 * This used to run silently on every page load, which deleted history people may want to keep.
 */
async function clearOldLocalStorage() {
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  sixMonthsAgo.setHours(0, 0, 0, 0);

  const itemsToRemove = [];
  const datePattern = /\d{4}-\d{2}-\d{2}/;

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    const dateMatch = key.match(datePattern);
    if (dateMatch) {
      const [year, month, day] = dateMatch[0].split("-").map(Number);
      const itemDate = new Date(year, month - 1, day);
      if (!isNaN(itemDate.getTime()) && itemDate < sixMonthsAgo) {
        itemsToRemove.push(key);
      }
    }
  }

  if (itemsToRemove.length === 0) {
    showToast("Nothing older than 6 months to clear");
    return;
  }

  const confirmed = await confirmAction({
    title: "Clear old data?",
    message: `This permanently deletes ${itemsToRemove.length} saved items dated more than 6 months ago.`,
    confirmLabel: "Clear old data",
    danger: true,
  });
  if (!confirmed) return;

  itemsToRemove.forEach((key) => localStorage.removeItem(key));
  renderAll();
  showToast(`Cleared ${itemsToRemove.length} old items`);
}

/** Redraws every part of the page. Used after loading or clearing data. */
function renderAll() {
  setTheme();
  updateOnScreen(0);
  populateUpcomingEvents();
  updateCalorieDisplay();
  updateStreak();
}

/* ========================================================================= */
/* Calories                                                                  */
/* ========================================================================= */

/**
 * Updates the calorie count for a specific day and reflects it in the UI.
 * Parameter: {number} day - The day of the month.
 * Parameter: {number} change - The amount to add or subtract.
 */
function updateCalories(day, change) {
  const dateString = generateDateString(day);
  const total = addCaloriesToDate(dateString, change);

  const readout = document.getElementById(`calories-${dateString}`);
  if (readout) readout.textContent = total;

  if (dateString === formatLocalDate(new Date())) {
    updateCalorieDisplay();
  }
}

/**
 * Opens a popup to set the daily calorie goal
 */
function openSetCalorieGoalPopup() {
  const currentGoal = localStorage.getItem("dailyCalorieGoal") || "0";

  showPopup(
    `
    <h2 class="popup-title">Daily calorie goal</h2>
    <form id="calorie-goal-form" class="stack-form">
      <div class="field">
        <label for="calorie-goal">Calories per day</label>
        <input type="number" id="calorie-goal" name="calorie-goal" min="0" max="20000" value="${escapeHtml(currentGoal)}" class="input" required>
      </div>
      <p class="hint">Not sure what to aim for? A calorie calculator can estimate it from your age, height, weight and activity.</p>
      <div class="form-actions">
        <a class="btn btn-ghost" href="https://www.calculator.net/calorie-calculator.html" target="_blank" rel="noopener noreferrer">Open calculator</a>
        <button type="submit" class="btn btn-primary">Save goal</button>
      </div>
    </form>`,
    { label: "Daily calorie goal", size: "small" }
  );

  document.getElementById("calorie-goal-form").addEventListener("submit", handleCalorieGoalSubmit);
}

/**
 * Handles the submission of the calorie goal form
 * @param {Event} event - The form submission event
 */
function handleCalorieGoalSubmit(event) {
  event.preventDefault();

  const calorieGoal = parseInt(document.getElementById("calorie-goal").value, 10);
  if (isNaN(calorieGoal) || calorieGoal < 0) {
    showToast("Enter a calorie goal of 0 or more");
    return;
  }
  localStorage.setItem("dailyCalorieGoal", calorieGoal);

  closePopup();
  updateCalorieDisplay();
  showToast(`Daily Calorie Goal set to ${calorieGoal} calories`);
}

/**
 * Updates the nutrition card in the sidebar with today's calories, goal and macros.
 */
function updateCalorieDisplay() {
  const todayString = formatLocalDate(new Date());
  const currentCalories = getCaloriesForDate(todayString);
  const dailyGoal = parseInt(localStorage.getItem("dailyCalorieGoal") || "0", 10) || 0;
  const remainingCalories = Math.max(dailyGoal - currentCalories, 0);

  document.getElementById("today-calories").textContent = currentCalories;
  document.getElementById("calories-remaining").textContent = remainingCalories;
  document.getElementById("daily-goal").textContent = dailyGoal;

  const bar = document.getElementById("calorie-bar");
  if (bar) {
    const percent = dailyGoal > 0 ? Math.min((currentCalories / dailyGoal) * 100, 100) : 0;
    bar.style.width = `${percent}%`;
    bar.parentElement.classList.toggle("over", dailyGoal > 0 && currentCalories > dailyGoal);
    bar.parentElement.setAttribute("aria-valuenow", Math.round(percent));
  }

  const note = document.getElementById("calorie-note");
  if (note) {
    if (dailyGoal === 0) note.textContent = "Set a goal to track your day.";
    else if (currentCalories > dailyGoal) note.textContent = `${currentCalories - dailyGoal} over your goal.`;
    else note.textContent = "";
  }

  const macros = document.getElementById("macro-summary");
  if (macros && typeof getLoggedMealsForDate === "function") {
    const totals = getLoggedMealsForDate(todayString).reduce(
      (sum, meal) => ({
        protein: sum.protein + (parseInt(meal.protein, 10) || 0),
        carbs: sum.carbs + (parseInt(meal.carbs, 10) || 0),
        fats: sum.fats + (parseInt(meal.fats, 10) || 0),
      }),
      { protein: 0, carbs: 0, fats: 0 }
    );
    macros.innerHTML = `
      <span><strong>${totals.protein}g</strong> protein</span>
      <span><strong>${totals.carbs}g</strong> carbs</span>
      <span><strong>${totals.fats}g</strong> fat</span>`;
  }
}

/* ========================================================================= */
/* Save and load                                                             */
/* ========================================================================= */

const SAVE_APP_ID = "iron-man-planner";
const SAVE_VERSION = 2;

/**
 * Writes all local storage to a JSON file and downloads it.
 */
function downloadSave() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    data[key] = localStorage.getItem(key);
  }

  const save = { app: SAVE_APP_ID, version: SAVE_VERSION, exportedAt: new Date().toISOString(), data };
  const blob = new Blob([JSON.stringify(save, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `iron-man-planner-save-${formatLocalDate(new Date())}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  showToast("Save file downloaded");
}

/**
 * Turns the text of a save file into a { key: value } object.
 * Reads the current JSON format and the older "key|value\/key|value" format.
 * Throws if the file is not a save.
 */
function parseSaveFile(text) {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) {
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed.data !== "object" || parsed.data === null) {
      throw new Error("Not a planner save file");
    }
    const data = {};
    Object.keys(parsed.data).forEach((key) => {
      data[key] = String(parsed.data[key] === null ? "" : parsed.data[key]);
    });
    return data;
  }

  // Legacy format (v1.0). Split on the FIRST "|" only, values may contain it.
  const data = {};
  trimmed.split("\\/").forEach((row) => {
    const bar = row.indexOf("|");
    if (bar > 0) data[row.slice(0, bar)] = row.slice(bar + 1);
  });
  if (Object.keys(data).length === 0) throw new Error("Not a planner save file");
  return data;
}

/**
 * Adds a loaded save to what is already stored instead of replacing it.
 *  - lists (workouts, routines, meal templates) gain the entries whose names are new
 *  - tasks are added to their day unless the same task is already there
 *  - logged meals are added; their calories are included in the day's calorie total
 *  - everything else only fills in values that are missing
 */
function mergeSaveData(data) {
  const taskKeyPattern = /^(\d{4}-\d{2}-\d{2})-(task|desc|time|addy)\d+$|^\d{4}-\d{2}-\d{2}-(taskStart|taskAmount)$/;
  const arrayKeys = ["workouts", "routines", "createdMeals"];
  const calorieKeys = new Set();

  // 1. Lists
  arrayKeys.forEach((key) => {
    if (!(key in data)) return;
    let incoming = [];
    try {
      incoming = JSON.parse(data[key]);
    } catch (e) {
      return;
    }
    if (!Array.isArray(incoming)) return;
    let current = [];
    try {
      current = JSON.parse(localStorage.getItem(key) || "[]");
    } catch (e) {
      current = [];
    }
    const names = new Set(current.map((item) => item.name));
    incoming.forEach((item) => {
      if (item && !names.has(item.name)) current.push(item);
    });
    localStorage.setItem(key, JSON.stringify(current));
  });

  // 2. Tasks, grouped by day
  const days = new Set();
  Object.keys(data).forEach((key) => {
    const match = /^(\d{4}-\d{2}-\d{2})-taskAmount$/.exec(key);
    if (match) days.add(match[1]);
  });
  days.forEach((day) => {
    const start = parseInt(data[`${day}-taskStart`], 10) || 1;
    const amount = parseInt(data[`${day}-taskAmount`], 10) || 0;
    const existing = getTasksForDate(day);
    for (let k = start; k <= amount; k++) {
      const title = data[`${day}-task${k}`];
      if (title === undefined) continue;
      const task = {
        title,
        desc: data[`${day}-desc${k}`] || "",
        time: data[`${day}-time${k}`] || "",
        addy: data[`${day}-addy${k}`] || "",
      };
      const duplicate = existing.some((t) => t.title === task.title && t.time === task.time && t.desc === task.desc);
      if (!duplicate) {
        appendTaskToDate(day, task);
        existing.push(task);
      }
    }
  });

  // 3. Logged meals first, so their calories are counted once
  Object.keys(data).forEach((key) => {
    if (!key.startsWith("loggedMeal-") || localStorage.getItem(key) !== null) return;
    localStorage.setItem(key, data[key]);
    try {
      const meal = JSON.parse(data[key]);
      addCaloriesToDate(meal.date, parseInt(meal.calories, 10) || 0);
      calorieKeys.add(`calories-${meal.date}`);
    } catch (e) {
      /* ignore a damaged meal */
    }
  });

  // 4. Everything else
  Object.keys(data).forEach((key) => {
    if (arrayKeys.includes(key) || taskKeyPattern.test(key) || key.startsWith("loggedMeal-")) return;

    if (key === "streak-High") {
      const best = Math.max(parseInt(data[key], 10) || 0, parseInt(localStorage.getItem(key), 10) || 0);
      localStorage.setItem(key, best);
      return;
    }
    if (calorieKeys.has(key)) return;
    if (localStorage.getItem(key) === null) localStorage.setItem(key, data[key]);
  });
}

/**
 * Opens a popup to upload a save file.
 * Offers the option to merge with or replace the current data.
 */
function uploadSavePopup() {
  showPopup(
    `
    <div id="upload-popup">
      <h2 class="popup-title">Load a save file</h2>
      <button type="button" id="drop-box" class="drop-box">
        <strong>Drop a save file here</strong>
        <span>or click to choose one</span>
      </button>
      <input type="file" hidden id="file-input" accept=".json,.txt,application/json,text/plain">
      <p id="file-name" class="hint" aria-live="polite"></p>

      <fieldset class="choice-group">
        <legend>When loading</legend>
        <label class="choice"><input type="radio" id="append-save" name="save-type" value="append" checked>
          <span><strong>Merge with what I have</strong><br><span class="muted">Adds new tasks, meals, workouts and routines. Nothing is deleted.</span></span></label>
        <label class="choice"><input type="radio" id="write-over" name="save-type" value="overwrite">
          <span><strong>Replace what I have</strong><br><span class="muted">Deletes the current data first.</span></span></label>
      </fieldset>

      <div class="form-actions">
        <button type="button" class="btn btn-ghost" id="upload-cancel">Cancel</button>
        <button type="button" class="btn btn-primary" id="submit-file">Load file</button>
      </div>
    </div>`,
    { label: "Load a save file", size: "small" }
  );

  const dropBox = document.getElementById("drop-box");
  const fileInput = document.getElementById("file-input");
  let files = null;

  const chooseFiles = (list) => {
    files = list && list.length ? list : null;
    document.getElementById("file-name").textContent = files ? `Selected: ${files[0].name}` : "";
    dropBox.classList.toggle("has-file", Boolean(files));
  };

  ["dragenter", "dragover", "dragleave", "drop"].forEach((eventName) => {
    dropBox.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
  });
  ["dragenter", "dragover"].forEach((name) => dropBox.addEventListener(name, () => dropBox.classList.add("dragging")));
  ["dragleave", "drop"].forEach((name) => dropBox.addEventListener(name, () => dropBox.classList.remove("dragging")));

  dropBox.addEventListener("drop", (e) => chooseFiles(e.dataTransfer.files));
  dropBox.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", (e) => chooseFiles(e.target.files));

  document.getElementById("upload-cancel").addEventListener("click", closePopup);
  document.getElementById("submit-file").addEventListener("click", () => loadSave(files));
}

/**
 * Reads the chosen file and loads it into local storage.
 */
function loadSave(files) {
  if (!files || files.length === 0) {
    showToast("Choose a save file first");
    return;
  }

  const type = document.querySelector('input[name="save-type"]:checked').value;
  const reader = new FileReader();

  reader.onerror = () => showToast("That file could not be read");
  reader.onload = async (event) => {
    let data;
    try {
      data = parseSaveFile(String(event.target.result));
    } catch (error) {
      showToast("That file isn't an Iron Man Planner save");
      return;
    }

    if (type === "overwrite") {
      const confirmed = await confirmAction({
        title: "Replace your data?",
        message: "Your current tasks, meals, workouts and settings will be deleted and replaced by the file.",
        confirmLabel: "Replace",
        danger: true,
      });
      if (!confirmed) return;
      localStorage.clear();
      Object.keys(data).forEach((key) => localStorage.setItem(key, data[key]));
    } else {
      mergeSaveData(data);
      closePopup();
    }

    renderAll();
    showToast(type === "overwrite" ? "Save file loaded" : "Save file merged");
  };

  reader.readAsText(files[0]);
}

/* ========================================================================= */
/* Options menu and button wiring                                            */
/* ========================================================================= */

function closeOptionsMenu() {
  const menu = document.querySelector(".option");
  if (menu && menu.classList.contains("open")) {
    menu.classList.remove("open");
    document.getElementById("optionMenu").setAttribute("aria-expanded", "false");
  }
}

function toggleOptionsMenu() {
  const menu = document.querySelector(".option");
  const open = menu.classList.toggle("open");
  document.getElementById("optionMenu").setAttribute("aria-expanded", String(open));
}

/**
 * Attaches event listeners to every button on the page.
 */
function makeButtons() {
  const on = (id, handler) => document.getElementById(id).addEventListener("click", handler);

  on("back", () => updateOnScreen(-1));
  on("next", () => updateOnScreen(1));
  on("today-btn", () => goToToday());
  on("add-task", () => addTaskPopup());

  on("create-Meal", () => openCreateMealPopup());
  on("log-Meal", () => openLogMealPopup());
  on("view-Meals", () => openViewMealsPopup());
  on("set-calorie-goal", () => openSetCalorieGoalPopup());
  on("workouts-btn", () => workoutPopup());
  on("routines-btn", () => routinePopup());

  on("optionMenu", (event) => {
    event.stopPropagation();
    toggleOptionsMenu();
  });
  on("customize-theme-btn", () => {
    closeOptionsMenu();
    openCustomThemePopup();
  });
  on("saveButton", () => {
    closeOptionsMenu();
    downloadSave();
  });
  on("loadButton", () => {
    closeOptionsMenu();
    uploadSavePopup();
  });
  on("clear-old-btn", () => {
    closeOptionsMenu();
    clearOldLocalStorage();
  });
  on("reset-btn", () => {
    closeOptionsMenu();
    resetAllData();
  });
  on("overlay-bg", () => closePopup());

  // Clicking anywhere else closes the options menu
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".option")) closeOptionsMenu();
  });
}

/**
 * Initializes the application on DOM load.
 */
document.addEventListener("DOMContentLoaded", () => {
  makeButtons();
  updateOnScreen(0);
  updateGreetingAndWeather();
  updateStreak();
  updateTheme();
  setTheme();
  populateUpcomingEvents();
  updateCalorieDisplay();

  const year = document.getElementById("footer-year");
  if (year) year.textContent = new Date().getFullYear();

  // Keep the clock in the greeting current
  setInterval(renderGreeting, 60 * 1000);
});

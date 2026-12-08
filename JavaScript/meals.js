/**
 * meals.js - Manages meal-related functionality for the planner.
 * This module handles the creation, logging, and viewing of meals.
 *
 * Storage:
 *  - `createdMeals`: JSON array of meal templates
 *  - `loggedMeal-${date}-${timestamp}`: one JSON object per logged meal
 *  - Logging a meal also adds its calories to `calories-${date}`.
 */

const CREATED_MEALS_STORAGE_KEY = 'createdMeals';

/**
 * Safely retrieves the array of created meal templates from localStorage.
 * @returns {Array}
 */
function getCreatedMeals() {
    const mealsJSON = localStorage.getItem(CREATED_MEALS_STORAGE_KEY);
    try {

        return mealsJSON ? JSON.parse(mealsJSON) : [];
    } catch (e) {
        console.error("Error parsing created meals from localStorage", e);
        return [];
    }
}

/**
 * Safely saves an array of created meal templates to localStorage.
 * @param {Array} mealsArray
 */
function saveCreatedMeals(mealsArray) {
    try {
        localStorage.setItem(CREATED_MEALS_STORAGE_KEY, JSON.stringify(mealsArray));
    } catch (e) {
        console.error("Error saving created meals to localStorage", e);
    }
}

/**
 * Returns every logged meal with the localStorage key it is stored under.
 * @returns {Array<{key: string, name: string, date: string, calories: string}>}
 */
function getAllLoggedMeals() {
    const meals = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("loggedMeal-")) {
            try {
                meals.push({ key, ...JSON.parse(localStorage.getItem(key)) });
            } catch (e) {
                console.error("Error parsing logged meal:", key, e);
            }
        }
    }
    return meals;
}

/**
 * Returns the meals logged on one YYYY-MM-DD date.
 */
function getLoggedMealsForDate(dateString) {
    return getAllLoggedMeals().filter((meal) => meal.date === dateString);
}

/** One labelled number input for the meal forms. */
function mealNumberField(id, label, optional) {
    return `
      <div class="field">
        <label for="${id}">${label}${optional ? ' <span class="muted">(optional)</span>' : ""}</label>
        <input type="number" id="${id}" name="${id}" min="0" class="input" ${optional ? "" : "required"}>
      </div>`;
}

/**
 * Opens a popup for creating a new meal with a form to input meal details.
 */
function openCreateMealPopup() {
  showPopup(
    `
    <h2 class="popup-title">Create meal</h2>
    <p class="hint">Save meals you eat often. They show up as one-tap buttons in Log meal.</p>
    <form id="create-meal-form" class="stack-form">
      <div class="field">
        <label for="create-meal-name">Meal name</label>
        <input type="text" id="create-meal-name" name="create-meal-name" class="input" required>
      </div>
      <div class="field-row">
        ${mealNumberField("create-meal-calories", "Calories per serving", false)}
        <div class="field">
          <label for="create-meal-serving-size">Serving size</label>
          <input type="text" id="create-meal-serving-size" name="create-meal-serving-size" class="input" placeholder="1 plate" required>
        </div>
      </div>
      <div class="field-row three">
        ${mealNumberField("create-meal-protein", "Protein (g)", true)}
        ${mealNumberField("create-meal-carbs", "Carbs (g)", true)}
        ${mealNumberField("create-meal-fats", "Fat (g)", true)}
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-ghost" id="create-meal-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Create meal</button>
      </div>
    </form>`,
    { label: "Create meal" }
  );

  document.getElementById("create-meal-cancel").addEventListener("click", closePopup);
  document.getElementById("create-meal-form").addEventListener("submit", handleCreateMealSubmit);
}

/**
 * Opens a popup for logging a meal, pre-filling the date with today's date.
 * Created meals appear as buttons that fill in the form.
 */
function openLogMealPopup() {
  showPopup(
    `
    <h2 class="popup-title">Log meal</h2>
    <div class="template-area">
      <p class="field-label">Your meals</p>
      <div id="log-meal-template-buttons" class="chip-row"></div>
    </div>
    <form id="log-meal-form" class="stack-form">
      <div class="field-row">
        <div class="field">
          <label for="meal-name">Meal name</label>
          <input type="text" id="meal-name" name="meal-name" class="input" required>
        </div>
        <div class="field">
          <label for="meal-date">Date</label>
          <input type="date" id="meal-date" name="meal-date" value="${formatLocalDate(new Date())}" class="input" required>
        </div>
      </div>
      <div class="field-row">
        ${mealNumberField("meal-calories", "Calories", false)}
        <div class="field">
          <label for="serving-size">Serving size <span class="muted">(optional)</span></label>
          <input type="text" id="serving-size" name="serving-size" class="input">
        </div>
      </div>
      <div class="field-row three">
        ${mealNumberField("log-meal-protein", "Protein (g)", true)}
        ${mealNumberField("log-meal-carbs", "Carbs (g)", true)}
        ${mealNumberField("log-meal-fats", "Fat (g)", true)}
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-ghost" id="log-meal-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Log meal</button>
      </div>
    </form>`,
    { label: "Log meal" }
  );

  document.getElementById("log-meal-cancel").addEventListener("click", closePopup);
  document.getElementById("log-meal-form").addEventListener("submit", handleLogMealSubmit);
  displayMealTemplatesForLogging();
}

/**
 * Opens a popup to view logged and created meals from localStorage.
 * Logged meals are grouped by day (newest first) with a calorie total per day.
 */
function openViewMealsPopup() {
  const logged = getAllLoggedMeals().sort((a, b) => b.key.localeCompare(a.key));
  const created = getCreatedMeals();

  const macroLine = (meal) =>
    [
      meal.protein ? `${escapeHtml(meal.protein)}g protein` : "",
      meal.carbs ? `${escapeHtml(meal.carbs)}g carbs` : "",
      meal.fats ? `${escapeHtml(meal.fats)}g fat` : "",
    ]
      .filter(Boolean)
      .join(" &middot; ");

  let loggedHtml = "";
  if (logged.length === 0) {
    loggedHtml = `<p class="empty-note">No meals logged yet. Use Log meal to add your first one.</p>`;
  } else {
    const byDate = {};
    logged.forEach((meal) => {
      (byDate[meal.date] = byDate[meal.date] || []).push(meal);
    });
    Object.keys(byDate)
      .sort()
      .reverse()
      .forEach((date) => {
        const [y, m, d] = date.split("-").map(Number);
        const label = isNaN(y) ? date : new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
        const total = byDate[date].reduce((sum, meal) => sum + (parseInt(meal.calories, 10) || 0), 0);
        loggedHtml += `
          <section class="meal-day">
            <h4><span>${escapeHtml(label)}</span><span class="muted">${total} kcal</span></h4>
            ${byDate[date]
              .map(
                (meal) => `
              <div class="meal-entry">
                <div>
                  <p class="meal-name">${escapeHtml(meal.name)}</p>
                  <p class="meal-meta">${escapeHtml(meal.calories)} kcal${meal.servingSize ? ` &middot; ${escapeHtml(meal.servingSize)}` : ""}${macroLine(meal) ? ` &middot; ${macroLine(meal)}` : ""}</p>
                </div>
                <button type="button" class="btn btn-ghost btn-sm" data-remove-logged="${escapeHtml(meal.key)}">Remove</button>
              </div>`
              )
              .join("")}
          </section>`;
      });
  }

  let createdHtml = "";
  if (created.length === 0) {
    createdHtml = `<p class="empty-note">No saved meals yet. Use Create meal for the ones you eat often.</p>`;
  } else {
    createdHtml = created
      .map(
        (meal, index) => `
        <div class="meal-entry">
          <div>
            <p class="meal-name">${escapeHtml(meal.name)}</p>
            <p class="meal-meta">${escapeHtml(meal.calories)} kcal per serving${meal.servingSize ? ` &middot; ${escapeHtml(meal.servingSize)}` : ""}${macroLine(meal) ? ` &middot; ${macroLine(meal)}` : ""}</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-remove-created="${index}">Remove</button>
        </div>`
      )
      .join("");
  }

  showPopup(
    `
    <h2 class="popup-title">Meals</h2>
    <div class="meals-grid">
      <div>
        <h3>Logged</h3>
        ${loggedHtml}
      </div>
      <div>
        <h3>Saved meals</h3>
        ${createdHtml}
      </div>
    </div>`,
    { label: "Meals", size: "wide" }
  );

  document.querySelectorAll("[data-remove-logged]").forEach((button) => {
    button.addEventListener("click", () => removeLoggedMeal(button.dataset.removeLogged));
  });
  document.querySelectorAll("[data-remove-created]").forEach((button) => {
    button.addEventListener("click", () => {
      const meals = getCreatedMeals();
      meals.splice(Number(button.dataset.removeCreated), 1);
      saveCreatedMeals(meals);
      openViewMealsPopup();
    });
  });
}

/**
 * Deletes a logged meal and takes its calories off that day's total.
 */
function removeLoggedMeal(key) {
  let meal;
  try {
    meal = JSON.parse(localStorage.getItem(key));
  } catch (e) {
    meal = null;
  }
  localStorage.removeItem(key);
  if (meal && meal.date) {
    addCaloriesToDate(meal.date, -(parseInt(meal.calories, 10) || 0));
  }
  updateCalorieDisplay();
  openViewMealsPopup();
}

/**
 * Handles the submission of the log meal form.
 * Stores the meal in localStorage, adds its calories to the day and closes the popup.
 * Parameter: {Event} event - The form submission event.
 */
function handleLogMealSubmit(event) {
  event.preventDefault();

  const mealName = document.getElementById("meal-name").value.trim();
  const mealDate = document.getElementById("meal-date").value;
  const mealCalories = document.getElementById("meal-calories").value;
  const mealProtein = document.getElementById("log-meal-protein").value;
  const mealCarbs = document.getElementById("log-meal-carbs").value;
  const mealFats = document.getElementById("log-meal-fats").value;
  const servingSize = document.getElementById("serving-size").value.trim();

  const loggedMeal = {
    name: mealName,
    date: mealDate,
    calories: mealCalories,
    protein: mealProtein,
    carbs: mealCarbs,
    fats: mealFats,
    servingSize: servingSize,
  };

  // Store with a unique key using timestamp
  const timestamp = new Date().getTime();
  localStorage.setItem(`loggedMeal-${mealDate}-${timestamp}`, JSON.stringify(loggedMeal));

  // v1.0 never did this, so logged meals didn't change the calorie counter
  addCaloriesToDate(mealDate, parseInt(mealCalories, 10) || 0);
  updateCalorieDisplay();

  closePopup();
  showToast(`Logged ${mealName} (${parseInt(mealCalories, 10) || 0} kcal)`);
}

/**
 * Handles the submission of the create meal form.
 * Adds the new meal template to the list in localStorage and closes the popup.
 * Parameter: {Event} event - The form submission event.
 */
function handleCreateMealSubmit(event) {
  event.preventDefault();

  const mealName = document.getElementById("create-meal-name").value.trim();
  const calories = parseInt(document.getElementById("create-meal-calories").value) || 0;
  const protein = parseInt(document.getElementById("create-meal-protein").value) || 0;
  const carbs = parseInt(document.getElementById("create-meal-carbs").value) || 0;
  const fats = parseInt(document.getElementById("create-meal-fats").value) || 0;
  const servingSize = document.getElementById("create-meal-serving-size").value.trim();

  if (!mealName) {
    showToast("Enter a meal name");
    return;
  }
  if (!servingSize) {
    showToast("Enter a serving size");
    return;
  }

  const newMealTemplate = {
    id: Date.now().toString(),
    name: mealName,
    calories: calories,
    protein: protein,
    carbs: carbs,
    fats: fats,
    servingSize: servingSize,
  };

  const existingMeals = getCreatedMeals();
  existingMeals.push(newMealTemplate);
  saveCreatedMeals(existingMeals);

  closePopup();
  showToast(`Meal "${mealName}" saved`);
}

/**
 * Shows created meal templates as buttons in the "Log meal" popup.
 * Clicking a button fills in the form.
 */
function displayMealTemplatesForLogging() {
  const templates = getCreatedMeals();
  const container = document.getElementById('log-meal-template-buttons');

  if (!container) {
    console.error("Template button container not found in Log Meal popup.");
    return;
  }

  container.innerHTML = '';

  if (templates.length === 0) {
    container.innerHTML = '<p class="hint">Meals you create show up here. Use Create meal to add one.</p>';
    return;
  }

  templates.forEach(template => {
    const button = document.createElement('button');
    button.textContent = template.name;
    button.type = 'button';
    button.classList.add('chip', 'meal-template-btn');

    button.addEventListener('click', () => {
      document.getElementById('meal-name').value = template.name;
      document.getElementById('meal-calories').value = template.calories;
      document.getElementById('log-meal-protein').value = template.protein;
      document.getElementById('log-meal-carbs').value = template.carbs;
      document.getElementById('log-meal-fats').value = template.fats;
      document.getElementById('serving-size').value = template.servingSize;
    });

    container.appendChild(button);
  });
}


// ======= MEALS TEST =======

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CREATED_MEALS_STORAGE_KEY: typeof CREATED_MEALS_STORAGE_KEY !== 'undefined' ? CREATED_MEALS_STORAGE_KEY : 'createdMeals', // Provide default if somehow undefined

    // functions we want to test
    getCreatedMeals: typeof getCreatedMeals !== 'undefined' ? getCreatedMeals : () => {},
    saveCreatedMeals: typeof saveCreatedMeals !== 'undefined' ? saveCreatedMeals : () => {},
    getAllLoggedMeals,
    getLoggedMealsForDate,
  };
}
// ===== END OF MEALS TEST =====

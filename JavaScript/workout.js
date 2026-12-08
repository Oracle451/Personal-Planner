/**
 * workouts.js
 *
 * This module manages workout and routine-related functionality for the application. It provides
 * functions to create, edit, remove, and display workouts and routines stored in localStorage using JSON.
 */

/** "Squat, Bench press ,Row" -> ["Squat", "Bench press", "Row"] */
function splitNames(text) {
  return String(text || "")
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "");
}

/** Category chips for a card. Categories are stored as a space-separated string. */
function categoryChips(categories) {
  const list = String(categories || "")
    .split(/\s+/)
    .filter(Boolean);
  if (list.length === 0) return "";
  return `<p class="chip-row">${list.map((c) => `<span class="chip chip-static">${escapeHtml(c)}</span>`).join("")}</p>`;
}

function workoutPopup(name, desc, category, type) {

  transitionWorkouts(); // delete this like when not needed

  // Default values for optional parameters
  const givenName = name || "";
  const givenDesc = desc || "";
  const givenCategory = category || "";
  const editing = name !== undefined && desc !== undefined;

  // Inject HTML for the workout popup
  showPopup(
    `
    <div id="workout-popup" class="split-popup">
      <div id="workout-title">
        <h2 class="popup-title">Workouts</h2>
      </div>
      <div id="workout-editor" class="workout-tab pane">
        <h3>${editing ? "Edit workout" : "Add a workout"}</h3>
        <form id="workout-form" class="stack-form">
          <div class="field">
            <label for="workout-name">Name</label>
            <input type="text" id="workout-name" name="workout-name" class="input" maxlength="31"
              placeholder="Back squat" required value="${escapeHtml(givenName)}">
          </div>
          <div class="field">
            <label for="workout-desc">Description</label>
            <textarea id="workout-desc" name="workout-desc" class="input" rows="5" maxlength="255"
              placeholder="4 sets of 6 reps, rest 2 minutes" required>${escapeHtml(givenDesc)}</textarea>
          </div>
          <div class="field">
            <label for="workout-category">Categories <span class="muted">(optional)</span></label>
            <input type="text" id="workout-category" name="workout-category" class="input" maxlength="255"
              placeholder="legs strength" value="${escapeHtml(givenCategory)}">
            <p class="hint">Separate categories with spaces.</p>
          </div>
          <div class="form-actions">
            <input type="submit" value="${editing ? "Save workout" : "Add workout"}" id="workout-submit" class="btn btn-primary">
          </div>
        </form>
      </div>
      <div id="workout-lib" class="workout-tab workout-lib pane">
        <h3>Workout library</h3>
      </div>
    </div>`,
    { label: "Workouts", size: "wide" }
  );

  // Handle form submission
  const form = document.getElementById("workout-form");
  form.onsubmit = function (event) {
    event.preventDefault();
    if (!form.checkValidity()) return;

    const enteredName = document.getElementById("workout-name").value.trim();
    if (enteredName.includes(",")) {
      showToast("Workout names can't contain commas");
      return;
    }

    if (editing) {
      editWorkout(type); // Edit existing workout
    } else if (isNameUnique("workout", enteredName)) {
      addWorkout(); // Add new workout
    } else {
      showToast("Name must be unique");
    }
  };

  // Populate the workout library
  showWorkoutLibrary();
}

function isNameUnique(type, name, position) {
  const data = JSON.parse(localStorage.getItem(type + "s") || "[]");
  return !data.some((item, index) => item.name === name && index + 1 !== position);
}

function addWorkout() {
  const name = document.getElementById("workout-name").value.trim();
  const desc = document.getElementById("workout-desc").value;
  const categories = document.getElementById("workout-category").value.trim();

  // Get existing workouts or initialize empty array
  let workouts = JSON.parse(localStorage.getItem("workouts") || "[]");

  // Add new workout
  workouts.push({
    name,
    desc,
    categories
  });

  // Save to localStorage
  localStorage.setItem("workouts", JSON.stringify(workouts));

  // Refresh popup
  workoutPopup();
  showToast(`Added ${name}`);
}

/**
 * Lists the saved workouts.
 * Parameter: {string} where - "routine" when shown inside the routine popup
 *                             (cards get an "Add to routine" button instead of edit/remove).
 */
function showWorkoutLibrary(where) {
  const workouts = JSON.parse(localStorage.getItem("workouts") || "[]");
  const library = document.getElementById("workout-lib");

  if (workouts.length > 0) {
    workouts.forEach((workout, index) => {
      const workoutDiv = document.createElement("article");
      workoutDiv.className = "item-card workout-card";

      workoutDiv.innerHTML = `
        <h4 class="item-title">${escapeHtml(workout.name)}</h4>
        <p class="item-desc">${escapeHtml(workout.desc)}</p>
        ${categoryChips(workout.categories)}
        <div class="item-actions">
          ${
            where === "routine"
              ? `<button type="button" class="btn btn-secondary btn-sm" id="use-workout-${index + 1}">Add to routine</button>`
              : `<button type="button" class="btn btn-ghost btn-sm edit-Task" id="edit-workout-${index + 1}">Edit</button>
                 <button type="button" class="btn btn-ghost btn-sm remove-Task" id="remove-workout-${index + 1}">Remove</button>`
          }
        </div>
      `;
      library.appendChild(workoutDiv);

      if (where === "routine") {
        document.getElementById(`use-workout-${index + 1}`).addEventListener("click", () => addWorkoutToRoutineField(workout.name));
      } else {
        document.getElementById(`edit-workout-${index + 1}`).addEventListener("click", () => editWorkoutsSetup(index + 1));
        document.getElementById(`remove-workout-${index + 1}`).addEventListener("click", () => removeWorkout(index + 1));
      }
    });
  } else {
    library.insertAdjacentHTML(
      "beforeend",
      `<p class="empty-note">No workouts yet. Add your first one to build a library.</p>`
    );
  }
}

/** Appends a workout name to the "Workouts included" box of the routine form. */
function addWorkoutToRoutineField(name) {
  const field = document.getElementById("routine-workouts");
  const names = splitNames(field.value);
  if (!names.includes(name)) names.push(name);
  field.value = names.join(", ");
  field.focus();
}

function editWorkoutsSetup(type) {
  const workouts = JSON.parse(localStorage.getItem("workouts") || "[]");
  const workout = workouts[type - 1];

  workoutPopup(workout.name, workout.desc, workout.categories, type);
}

function editWorkout(type) {
  const name = document.getElementById("workout-name").value.trim();
  const desc = document.getElementById("workout-desc").value;
  const category = document.getElementById("workout-category").value.trim();

  if (isNameUnique("workout", name, type)) {
    let workouts = JSON.parse(localStorage.getItem("workouts") || "[]");
    const oldName = workouts[type - 1].name;

    // Update the specific workout
    workouts[type - 1] = {
      name,
      desc,
      categories: category
    };

    localStorage.setItem("workouts", JSON.stringify(workouts));
    renameWorkoutInRoutines(oldName, name);
    workoutPopup();
    showToast("Workout updated");
  } else {
    showToast("Name must be unique");
  }
}

/** Keeps routines pointing at a workout after it is renamed. */
function renameWorkoutInRoutines(oldName, newName) {
  if (oldName === newName) return;
  const routines = JSON.parse(localStorage.getItem("routines") || "[]");
  let changed = false;

  routines.forEach((routine) => {
    const names = splitNames(routine.workouts);
    const position = names.indexOf(oldName);
    if (position !== -1) {
      names[position] = newName;
      routine.workouts = names.join(", ");
      changed = true;
    }
  });

  if (changed) localStorage.setItem("routines", JSON.stringify(routines));
}

function removeWorkout(type) {
  let workouts = JSON.parse(localStorage.getItem("workouts") || "[]");

  // Remove the workout at the specified index
  workouts.splice(type - 1, 1);

  localStorage.setItem("workouts", JSON.stringify(workouts));
  workoutPopup();
  showToast("Workout removed");
}

function routinePopup(name, desc, workouts, type) {

  transitionWorkouts(); // delete this line when not needed

  // Default values for optional parameters
  const givenName = name || "";
  const givenDesc = desc || "";
  const givenWorkouts = workouts || "";
  const editing = name !== undefined && desc !== undefined && workouts !== undefined;

  // Inject HTML for the routine popup
  showPopup(
    `
    <div id="routine-popup" class="split-popup">
      <div id="routine-title">
        <h2 class="popup-title">Routines</h2>
      </div>
      <div id="routine-editor" class="routine-tab pane">
        <h3>${editing ? "Edit routine" : "Add a routine"}</h3>
        <form id="routine-form" class="stack-form">
          <div class="field">
            <label for="routine-name">Name</label>
            <input type="text" id="routine-name" name="routine-name" class="input" maxlength="63"
              placeholder="Push day" required value="${escapeHtml(givenName)}">
          </div>
          <div class="field">
            <label for="routine-desc">Description</label>
            <textarea id="routine-desc" name="routine-desc" class="input" rows="4" maxlength="255"
              placeholder="Chest, shoulders and triceps" required>${escapeHtml(givenDesc)}</textarea>
          </div>
          <div class="field">
            <label for="routine-workouts">Workouts included</label>
            <textarea id="routine-workouts" name="routine-workouts" class="input" rows="3" maxlength="255"
              placeholder="Bench press, Overhead press" required>${escapeHtml(givenWorkouts)}</textarea>
            <p class="hint">Type workout names separated by commas, or use Add to routine in the library.</p>
          </div>
          <div class="form-actions">
            <input type="submit" value="${editing ? "Save routine" : "Add routine"}" id="routine-submit" class="btn btn-primary">
          </div>
        </form>
      </div>
      <div id="routine-showcase">
        <div id="routine-lib" class="routine-lib routine-tab pane">
          <h3>Routine library</h3>
        </div>
        <div id="workout-lib" class="routine-workout-lib routine-tab pane">
          <h3>Workout library</h3>
        </div>
      </div>
    </div>`,
    { label: "Routines", size: "wide" }
  );

  // Handle form submission
  const form = document.getElementById("routine-form");
  form.onsubmit = function (event) {
    event.preventDefault();
    if (!form.checkValidity()) return;

    if (editing) {
      editRoutine(type);
    } else if (!isNameUnique("routine", document.getElementById("routine-name").value.trim())) {
      showToast("Name must be unique");
    } else if (!doWorkoutsExist()) {
      // doWorkoutsExist() explains which workout is missing
    } else {
      addRoutine(); // Add new routine
    }
  };

  // Show both libraries in the routine popup
  showRoutineLibrary();
  showWorkoutLibrary("routine");
}

function doWorkoutsExist() {
  const workoutNames = splitNames(document.getElementById("routine-workouts").value);
  const storedWorkouts = JSON.parse(localStorage.getItem("workouts") || "[]");

  for (let name of workoutNames) {
    if (!storedWorkouts.some(workout => workout.name === name)) {
      showToast(`Workout "${name}" doesn't exist`);
      return false;
    }
  }
  return true;
}

function addRoutine() {
  const name = document.getElementById("routine-name").value.trim();
  const desc = document.getElementById("routine-desc").value;
  const workouts = splitNames(document.getElementById("routine-workouts").value).join(", ");

  let routines = JSON.parse(localStorage.getItem("routines") || "[]");

  routines.push({
    name,
    desc,
    workouts
  });

  localStorage.setItem("routines", JSON.stringify(routines));
  routinePopup();
  showToast(`Added ${name}`);
}

function showRoutineLibrary() {
  const routines = JSON.parse(localStorage.getItem("routines") || "[]");
  const library = document.getElementById("routine-lib");

  if (routines.length > 0) {
    routines.forEach((routine, index) => {
      const routineDiv = document.createElement("article");
      routineDiv.className = "item-card routine-card";

      routineDiv.innerHTML = `
        <h4 class="item-title">${escapeHtml(routine.name)}</h4>
        <p class="item-desc">${escapeHtml(routine.desc)}</p>
        ${routine.workouts ? `<p class="item-meta">${escapeHtml(routine.workouts)}</p>` : ""}
        <div class="item-actions">
          <button type="button" class="btn btn-ghost btn-sm edit-Task" id="edit-routine-${index + 1}">Edit</button>
          <button type="button" class="btn btn-ghost btn-sm remove-Task" id="remove-routine-${index + 1}">Remove</button>
        </div>
      `;
      library.appendChild(routineDiv);

      document.getElementById(`edit-routine-${index + 1}`).addEventListener("click", () => editRoutineSetup(index + 1));
      document.getElementById(`remove-routine-${index + 1}`).addEventListener("click", () => removeRoutine(index + 1));
    });
  } else {
    library.insertAdjacentHTML(
      "beforeend",
      `<p class="empty-note">No routines yet. Combine workouts into a routine you can repeat.</p>`
    );
  }
}

function editRoutineSetup(type) {
  const routines = JSON.parse(localStorage.getItem("routines") || "[]");
  const routine = routines[type - 1];

  routinePopup(routine.name, routine.desc, routine.workouts, type);
}

function editRoutine(type) {
  const name = document.getElementById("routine-name").value.trim();
  const desc = document.getElementById("routine-desc").value;
  const workouts = splitNames(document.getElementById("routine-workouts").value).join(", ");

  if (isNameUnique("routine", name, type)) {
    if (doWorkoutsExist()) {
      let routines = JSON.parse(localStorage.getItem("routines") || "[]");

      routines[type - 1] = {
        name,
        desc,
        workouts
      };

      localStorage.setItem("routines", JSON.stringify(routines));
      routinePopup();
      showToast("Routine updated");
    }
  } else {
    showToast("Name must be unique");
  }
}

function removeRoutine(type) {
  let routines = JSON.parse(localStorage.getItem("routines") || "[]");

  routines.splice(type - 1, 1);

  localStorage.setItem("routines", JSON.stringify(routines));
  routinePopup();
  showToast("Routine removed");
}

// Export functions for testing or module use
if (typeof module !== "undefined" && typeof module.exports !== "undefined") {
  module.exports = {
    workoutPopup,
    addWorkout,
    showWorkoutLibrary,
    editWorkoutsSetup,
    editWorkout,
    removeWorkout,
    routinePopup,
    addRoutine,
    showRoutineLibrary,
    editRoutineSetup,
    editRoutine,
    removeRoutine,
    splitNames,
    renameWorkoutInRoutines
  };
}

// removes old workout saving and turns it into new workout saving
// delete when no longer useful
function transitionWorkouts() {
  if (localStorage.getItem("workout-amount") !== null) {
    for (let i = 1; i <= localStorage.getItem("workout-amount"); i++) {
      // get all old workouts
      let name = localStorage.getItem(`workout-name-${i}`);
      let desc = localStorage.getItem(`workout-desc-${i}`);
      let categories = localStorage.getItem(`workout-categories-${i}`);

      // delete all old workouts
      localStorage.removeItem(`workout-name-${i}`);
      localStorage.removeItem(`workout-desc-${i}`);
      localStorage.removeItem(`workout-categories-${i}`);

      // Get workouts or initialize empty array
      let workouts = JSON.parse(localStorage.getItem("workouts") || "[]");

      // Add new workout
      workouts.push({
        name,
        desc,
        categories
      });

      // Save to localStorage
      localStorage.setItem("workouts", JSON.stringify(workouts));
    }
    localStorage.removeItem("workout-amount");
  }

  if (localStorage.getItem("routine-amount") !== null) {
    for (let i = 1; i <= localStorage.getItem("routine-amount"); i++) {
      // get all old routines
      let name = localStorage.getItem(`routine-name-${i}`);
      let desc = localStorage.getItem(`routine-desc-${i}`);
      let workouts = localStorage.getItem(`routine-workouts-${i}`);

      // delete all old routines
      localStorage.removeItem(`routine-name-${i}`);
      localStorage.removeItem(`routine-desc-${i}`);
      localStorage.removeItem(`routine-workouts-${i}`);

      // Get workouts or initialize empty array
      let routines = JSON.parse(localStorage.getItem("routines") || "[]");

      // Add new workout
      routines.push({
        name,
        desc,
        workouts
      });

      // Save to localStorage
      localStorage.setItem("routines", JSON.stringify(routines));
    }
    localStorage.removeItem("routine-amount");
  }
}
